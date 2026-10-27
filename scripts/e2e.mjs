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
let server, browser, testBrowser;
let logs = "";
async function start() {
  server = spawn(process.execPath, ["dist/server.mjs"], {
    env: { ...process.env, PLANENS_DATA_DIR: dir, PLANENS_PORT: String(port) },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout.on("data", (d) => (logs += d));
  server.stderr.on("data", (d) => (logs += d));
  for (let i = 0; i < 80; i++) {
    try {
      if ((await fetch(base + "/api/health")).ok) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 100));
  }
  throw Error(logs);
}
async function stop() {
  if (server?.exitCode === null)
    await new Promise((resolve) => {
      server.once("exit", resolve);
      server.kill("SIGTERM");
    });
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
  assert.equal(
    (
      await fetch(base + "/api/publish", {
        method: "POST",
        headers: {
          Origin: "https://example.com",
          "Content-Type": "application/json",
        },
        body: "{}",
      })
    ).status,
    403,
  );
  assert.equal(
    await new Promise((resolve) =>
      http.get(
        base + "/api/health",
        { headers: { Host: "attacker.example" } },
        (r) => {
          r.resume();
          resolve(r.statusCode);
        },
      ),
    ),
    403,
  );
  const entries = (await call("/api/entries")).data;
  assert.equal(entries.length, 7);
  assert.ok(entries.every((e) => !e.published));
  assert.equal(entries.filter((e) => e.draft.group === "tips").length, 1);
  const lunch = entries.find((e) => e.draft.name === "Måndagslunch");
  await call("/api/entries", "PUT", {
    menu: {
      ...lunch.draft,
      dishes: [
        ...lunch.draft.dishes,
        {
          id: crypto.randomUUID(),
          name: "Vegetarisk lasagne",
          info: "Tomatsås, grillade grönsaker och ost",
        },
      ],
      days: [0, 1, 2, 3, 4, 5, 6],
      startTime: "00:00",
      endTime: "23:59",
    },
    version: lunch.version,
  });
  const weekly = entries.find((e) => e.draft.group === "weekly");
  await call("/api/entries", "PUT", {
    menu: {
      ...weekly.draft,
      days: [0, 1, 2, 3, 4, 5, 6],
      startTime: "00:00",
      endTime: "23:59",
    },
    version: weekly.version,
  });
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
    viewport: { width: 1600, height: 1000 },
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base);
  await page
    .getByRole("heading", { name: "Lunchmenyer", exact: true })
    .waitFor();
  await page
    .getByRole("button", { name: "Redigera Måndagslunch", exact: true })
    .click();
  await page
    .getByLabel("Rättens namn", { exact: true })
    .first()
    .fill("Testad fiskrätt");
  await page.getByLabel("Gemensamt pris (kr)", { exact: true }).fill("149");
  assert.equal(await page.getByLabel("Rubrik på skärmen").count(), 0);
  assert.equal(await page.getByLabel("Typ av visning").count(), 0);
  assert.equal(await page.locator('input[type="file"]').count(), 0);
  assert.equal(
    await page
      .getByRole("heading", { name: "01. När ska det visas?", exact: true })
      .count(),
    1,
  );
  await page.getByRole("button", { name: "Spara utkast", exact: true }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Utkastet är sparat" })
    .waitFor();
  assert.equal((await call("/api/screen")).data.playlist.length, 0);
  await page.getByRole("button", { name: "Publicera", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Publicerat." }).waitFor();
  await page
    .getByRole("button", { name: "← Lunchmenyer", exact: true })
    .click();
  await page.getByRole("button", { name: "Tipsmeny", exact: true }).click();
  await page
    .getByRole("button", { name: "Redigera Tipsmeny", exact: true })
    .click();
  assert.equal(
    await page.getByRole("heading", { name: "01. När ska det visas?" }).count(),
    0,
  );
  await page.getByLabel("Gemensamt pris (kr)").fill("159");
  await page.getByRole("button", { name: "Publicera", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Publicerat." }).waitFor();
  await page.getByRole("button", { name: "← Tipsmeny", exact: true }).click();
  await page.getByRole("button", { name: "Veckans tips", exact: true }).click();
  await page
    .getByRole("button", { name: "Redigera Veckans tips", exact: true })
    .click();
  await page.getByLabel("Gemensamt pris (kr)").fill("189");
  await page.getByRole("button", { name: "Publicera", exact: true }).click();
  await page.getByRole("status").filter({ hasText: "Publicerat." }).waitFor();
  const screen = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  });
  screen.on("pageerror", (e) => errors.push(e.message));
  await screen.goto(base + "/screen");
  await screen
    .getByRole("heading", { name: "Dagens lunch 149:-", exact: true })
    .waitFor();
  await screen
    .getByRole("heading", { name: "Tipsmeny 159:-", exact: true })
    .waitFor();
  await screen
    .getByRole("heading", { name: "Veckans tips 189:-", exact: true })
    .waitFor();
  assert.equal(await screen.getByText("149 kr", { exact: true }).count(), 0);
  assert.equal(await screen.getByText("PLANENS", { exact: true }).count(), 0);
  const lunchField = screen.getByRole("region", {
    name: "Dagens lunch",
    exact: true,
  });
  assert.equal(await lunchField.locator(".menu-dish").count(), 5);
  assert.equal(await lunchField.locator(".page-marker").count(), 0);
  assert.equal(
    await lunchField.evaluate((el) => {
      const box = el.querySelector(".field-dishes").getBoundingClientRect();
      return [...el.querySelectorAll(".menu-dish")].every(
        (d) => d.getBoundingClientRect().bottom <= box.bottom + 1,
      );
    }),
    true,
  );
  await mkdir("test-results", { recursive: true });
  await screen.screenshot({ path: "test-results/screen.png" });
  // Global colour saved separately; screen sees it without reload.
  await page.getByRole("button", { name: "Gräddvit", exact: true }).click();
  await page
    .getByRole("button", { name: "Spara bakgrundsfärg", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Bakgrundsfärgen är sparad" })
    .waitFor();
  await screen.waitForFunction(() =>
    document.querySelector(".menu-board")?.classList.contains("board-light"),
  );
  assert.equal((await call("/api/settings")).data.backgroundColor, "#F6F1E4");
  await page.getByRole("button", { name: "Mörkgrå", exact: true }).click();
  await page
    .getByRole("button", { name: "Spara bakgrundsfärg", exact: true })
    .click();
  await page
    .getByRole("status")
    .filter({ hasText: "Bakgrundsfärgen är sparad" })
    .waitFor();
  // A new shared price stays a draft until published.
  await page.getByLabel("Gemensamt pris (kr)").fill("199");
  await page.getByRole("button", { name: "Spara utkast", exact: true }).click();
  await page
    .getByRole("status")
    .filter({ hasText: "Utkastet är sparat" })
    .waitFor();
  await screen.reload();
  await screen
    .getByRole("heading", { name: "Veckans tips 189:-", exact: true })
    .waitFor();
  await page
    .getByRole("button", { name: "← Veckans tips", exact: true })
    .click();
  await page.getByRole("button", { name: "Lunchmenyer", exact: true }).click();
  await page
    .getByRole("button", { name: "Redigera Måndagslunch", exact: true })
    .click();
  await page.screenshot({ path: "test-results/editor.png" });
  // The limit uses actual screen glyph widths, independent of the input's size.
  const nameInput = page.getByLabel("Rättens namn", { exact: true }).first();
  const infoInput = page.getByLabel("Info", { exact: true }).first();
  await nameInput.fill("");
  await nameInput.pressSequentially("W".repeat(100));
  const wideCount = (await nameInput.inputValue()).length;
  assert.ok(wideCount > 10 && wideCount < 100);
  await nameInput.press("End");
  await nameInput.press("W");
  assert.equal((await nameInput.inputValue()).length, wideCount);
  await nameInput.fill("");
  await nameInput.pressSequentially("i".repeat(200));
  assert.ok((await nameInput.inputValue()).length > wideCount * 2);
  // Overlong paste accepts just the fitting part; no overflow or hidden tail.
  await infoInput.fill("");
  await infoInput.evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text/plain", "W".repeat(500));
    el.dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: data,
      }),
    );
  });
  const pasted = await infoInput.inputValue();
  assert.ok(pasted.length > 20 && pasted.length < 500);
  assert.equal(await infoInput.evaluate((el) => el.tagName), "INPUT");
  // A selected word is replaced without discarding the text after it.
  await nameInput.fill("Fisk med potatis");
  await nameInput.evaluate((el) => {
    el.setSelectionRange(0, 4);
    const data = new DataTransfer();
    data.setData("text/plain", "Pasta");
    el.dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: data,
      }),
    );
  });
  assert.equal(await nameInput.inputValue(), "Pasta med potatis");
  await infoInput.fill("");
  await infoInput.evaluate((el) => {
    const data = new DataTransfer();
    data.setData("text/plain", "Potatis\nSås");
    el.dispatchEvent(
      new ClipboardEvent("paste", {
        bubbles: true,
        cancelable: true,
        clipboardData: data,
      }),
    );
  });
  assert.equal(await infoInput.inputValue(), "Potatis Sås");
  await page.setViewportSize({ width: 1100, height: 900 });
  await nameInput.fill("");
  await nameInput.pressSequentially("W".repeat(100));
  assert.equal((await nameInput.inputValue()).length, wideCount);
  assert.equal(
    await page
      .locator(".preview-panel .field-lunch .dish-name")
      .first()
      .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    true,
  );
  await page.setViewportSize({ width: 1600, height: 1000 });
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "← Lunchmenyer", exact: true })
    .click();
  // Each menu group uses its own screen column and font sizes.
  for (const [group, tab] of [
    ["tips", "Tipsmeny"],
    ["weekly", "Veckans tips"],
  ]) {
    await page.getByRole("button", { name: tab, exact: true }).click();
    await page
      .getByRole("button", { name: "Redigera " + tab, exact: true })
      .click();
    const groupName = page.getByLabel("Rättens namn", { exact: true }).first();
    const groupInfo = page.getByLabel("Info", { exact: true }).first();
    await groupName.fill("");
    await groupName.pressSequentially("W".repeat(200));
    const count = (await groupName.inputValue()).length;
    assert.equal(
      group === "tips" ? count < wideCount : count > wideCount,
      true,
    );
    await groupInfo.fill("");
    await groupInfo.evaluate((el) => {
      const data = new DataTransfer();
      data.setData("text/plain", "W".repeat(500));
      el.dispatchEvent(
        new ClipboardEvent("paste", {
          bubbles: true,
          cancelable: true,
          clipboardData: data,
        }),
      );
    });
    for (const selector of [".dish-name", ".dish-info"])
      assert.equal(
        await page
          .locator(`.preview-panel .field-${group} ${selector}`)
          .first()
          .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
        true,
      );
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "← " + tab, exact: true }).click();
  }
  await page.getByRole("button", { name: "Lunchmenyer", exact: true }).click();
  await page.getByRole("button", { name: "Veckoschema", exact: true }).click();
  await page
    .getByRole("heading", { name: "Publicerat veckoschema", exact: true })
    .waitFor();
  // Conflict and settings/backup persistence.
  const latest = (await call("/api/entries")).data.find(
    (e) => e.id === lunch.id,
  );
  assert.equal(
    (
      await call("/api/entries", "PUT", {
        menu: latest.draft,
        version: latest.version - 1,
      })
    ).status,
    409,
  );
  assert.equal(
    (
      await call("/api/settings", "PUT", {
        backgroundColor: "url(bad)",
        information: "Bad",
      })
    ).status,
    400,
  );
  const backup = (await call("/api/backup")).data;
  assert.equal(backup.schema, 2);
  assert.equal(backup.settings.backgroundColor, "#292D30");
  await call("/api/settings", "PUT", {
    ...backup.settings,
    backgroundColor: "#FFFFFF",
  });
  assert.equal((await call("/api/restore", "POST", backup)).status, 200);
  await stop();
  await start();
  assert.equal((await call("/api/settings")).data.backgroundColor, "#292D30");
  const persisted = (await call("/api/entries")).data.find(
    (e) => e.draft.group === "weekly",
  );
  assert.equal(persisted.draft.price, "199");
  assert.equal(persisted.published.price, "189");
  await page.goto(base);
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("heading", { name: "Lunchmenyer", exact: true })
    .waitFor();
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await page.screenshot({ path: "test-results/mobile.png" });
  // Confirmation cancellation is a no-op. Acceptance removes the published lunch only.
  await page.setViewportSize({ width: 1600, height: 1000 });
  const beforeDelete = (await call("/api/entries")).data;
  page.once("dialog", (d) => {
    assert.match(d.message(), /Är du säker/);
    assert.match(d.message(), /Måndagslunch/);
    assert.match(d.message(), /publicerade/);
    return d.dismiss();
  });
  await page
    .getByRole("button", { name: "Radera Måndagslunch", exact: true })
    .click();
  assert.equal((await call("/api/entries")).data.length, beforeDelete.length);
  assert.equal(
    await page
      .getByRole("button", { name: "Radera Måndagslunch", exact: true })
      .count(),
    1,
  );
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Radera Måndagslunch", exact: true })
    .click();
  await page.getByRole("status").filter({ hasText: "är raderad" }).waitFor();
  assert.equal(
    await page
      .getByRole("button", { name: "Redigera Måndagslunch", exact: true })
      .count(),
    0,
  );
  await screen
    .getByRole("heading", { name: "Dagens lunch 149:-", exact: true })
    .waitFor({ state: "hidden" });
  await screen
    .getByRole("heading", { name: "Tipsmeny 159:-", exact: true })
    .waitFor();
  const afterDelete = (await call("/api/entries")).data;
  assert.equal(afterDelete.length, beforeDelete.length - 1);
  assert.ok(!afterDelete.some((e) => e.id === lunch.id));
  const visible = (await call("/api/screen")).data.playlist;
  assert.ok(!visible.some((i) => i.menu.id === lunch.id));
  assert.ok(visible.some((i) => i.menu.group === "tips"));
  assert.ok(visible.some((i) => i.menu.group === "weekly"));
  await stop();
  await start();
  assert.ok(!(await call("/api/entries")).data.some((e) => e.id === lunch.id));
  assert.deepEqual(errors, []);
  console.log(
    "E2E OK: five lunch dishes, measured single-line limits in all groups, wide/narrow letters, paste, selection replacement, resize, publish, restart, backup and confirmed/cancelled lunch deletion.",
  );
} catch (error) {
  if (browser) {
    for (const context of browser.contexts())
      for (const page of context.pages()) {
        await page.screenshot({
          path:
            "test-results/failure-" + context.pages().indexOf(page) + ".png",
        });
        console.log(await page.locator("label").allTextContents());
      }
  }
  throw error;
} finally {
  await browser?.close();
  await stop();
  await rm(dir, { recursive: true, force: true });
  if (testBrowser) await rm(testBrowser.dir, { recursive: true, force: true });
}
