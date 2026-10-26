import { chromium } from "playwright";
import http from "node:http";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { mkdtemp, rm, mkdir } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import assert from "node:assert/strict";
const dir = await mkdtemp(path.join(os.tmpdir(), "planens-e2e-"));
const port = 43209;
const base = `http://127.0.0.1:${port}`;
let server;
let logs = "";
let browser;
let testBrowser;
async function start() {
  server = spawn(process.execPath, ["dist/server.mjs"], {
    env: { ...process.env, PLANENS_DATA_DIR: dir, PLANENS_PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (d) => (logs += d));
  server.stderr.on("data", (d) => (logs += d));
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(base + "/api/health");
      if (r.ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("Server start failed: " + logs);
}
async function stop() {
  if (server?.exitCode === null) {
    await new Promise((resolve) => {
      server.once("exit", resolve);
      server.kill("SIGTERM");
    });
  }
}
async function call(url, method = "GET", body) {
  const r = await fetch(base + url, {
    method,
    headers: { Origin: base, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, data: await r.json() };
}
try {
  await start();
  const csrf = await fetch(base + "/api/publish", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: "https://example.com",
    },
    body: "{}",
  });
  assert.equal(csrf.status, 403);
  const hostStatus = await new Promise((resolve) => {
    http.get(
      base + "/api/health",
      { headers: { Host: "attacker.example" } },
      (res) => {
        res.resume();
        resolve(res.statusCode);
      },
    );
  });
  assert.equal(hostStatus, 403);
  const entries = (await call("/api/entries")).data;
  assert.equal(entries.length, 7);
  assert.ok(entries.every((e) => !e.published));
  let executablePath = process.env.PLANENS_BROWSER;
  if (
    !executablePath &&
    (process.env.PLANENS_TEST_CHROMIUM === "bundled" ||
      !existsSync(chromium.executablePath()))
  ) {
    const { prepareBrowser } = await import("./test-browser.mjs");
    testBrowser = await prepareBrowser();
    executablePath = testBrowser.executablePath;
  }
  browser = await chromium.launch({
    headless: true,
    args: ["--no-sandbox"],
    ...(executablePath ? { executablePath } : {}),
  });
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base);
  await page.getByRole("heading", { name: "Dina menyer" }).waitFor();
  await page
    .getByRole("button", { name: "Redigera Måndagslunch", exact: true })
    .click();
  await page.getByLabel("Rubrik på skärmen").fill("Måndagens testlunch");
  await page
    .getByLabel("Rättens namn", { exact: true })
    .first()
    .fill("Testad fiskrätt");
  await page.getByLabel("Pris (kr)", { exact: true }).first().fill("149,50");
  await page.getByLabel("Visning", { exact: true }).selectOption("always");
  await page.getByRole("button", { name: "Spara utkast", exact: true }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Utkastet är sparat" })
    .waitFor();
  assert.equal((await call("/api/screen")).data.playlist.length, 0);
  await page.getByRole("button", { name: "Publicera", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Publicerat." }).waitFor();
  const screen = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  });
  await screen.goto(base + "/screen");
  await screen.getByRole("heading", { name: "Måndagens testlunch" }).waitFor();
  await screen.getByText("149,50 kr").waitFor();
  await mkdir("test-results", { recursive: true });
  await screen.screenshot({ path: "test-results/screen.png" });
  await page.getByRole("button", { name: "Alla menyer", exact: false }).click();
  await page.screenshot({ path: "test-results/admin.png" });
  await page.getByRole("button", { name: "Veckoschema", exact: true }).click();
  await page.getByRole("heading", { name: "Publicerat veckoschema" }).waitFor();
  await page.getByRole("button", { name: "Menyer", exact: true }).click();
  await page
    .getByRole("button", { name: "Redigera Måndagslunch", exact: true })
    .click();
  await page.getByLabel("Rubrik på skärmen").fill("Det här är bara ett utkast");
  await page.getByRole("button", { name: "Spara utkast", exact: true }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Utkastet är sparat" })
    .waitFor();
  await screen.reload();
  await screen.getByRole("heading", { name: "Måndagens testlunch" }).waitFor();
  const latest = (await call("/api/entries")).data.find(
    (e) => e.draft.name === "Måndagslunch",
  );
  const conflict = await call("/api/entries", "PUT", {
    menu: latest.draft,
    version: latest.version - 1,
  });
  assert.equal(conflict.status, 409);
  const png = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aWZkAAAAASUVORK5CYII=",
    "base64",
  );
  const uploadResponse = await fetch(base + "/api/media", {
    method: "POST",
    headers: { Origin: base, "Content-Type": "image/png" },
    body: png,
  });
  assert.equal(uploadResponse.status, 200);
  const upload = await uploadResponse.json();
  assert.equal((await fetch(base + "/media/" + upload.name)).status, 200);
  const invalid = await fetch(base + "/api/media", {
    method: "POST",
    headers: { Origin: base, "Content-Type": "image/png" },
    body: Buffer.from("<script>bad</script>"),
  });
  assert.equal(invalid.status, 400);
  const backup = (await call("/api/backup")).data;
  assert.equal(backup.media.length, 1);
  const restore = await call("/api/restore", "POST", backup);
  assert.equal(restore.status, 200);
  await stop();
  await start();
  const persisted = (await call("/api/entries")).data.find(
    (e) => e.id === latest.id,
  );
  assert.equal(persisted.draft.title, "Det här är bara ett utkast");
  assert.equal(persisted.published.title, "Måndagens testlunch");
  await page.goto(base);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("heading", { name: "Dina menyer" }).waitFor();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  assert.deepEqual(errors, []);
  console.log(
    "E2E OK: UI → draft → publish → screen; draft isolation; optimistic lock; upload validation; backup/restore; restart persistence; CSRF/Host; mobile overflow.",
  );
} catch (error) {
  if (browser) {
    await mkdir("test-results", { recursive: true });
    for (const context of browser.contexts())
      for (const [i, p] of context.pages().entries())
        await p
          .screenshot({ path: `test-results/failure-${i}.png` })
          .catch(() => {});
  }
  throw error;
} finally {
  await browser?.close();
  if (testBrowser) await rm(testBrowser.dir, { recursive: true, force: true });
  await stop();
  await rm(dir, { recursive: true, force: true });
}
