// A self-contained test browser avoids an extra CDN download in CI.
// This is a development dependency; it is never included in the Windows app.
import { mkdtemp, readFile, writeFile, chmod, mkdir } from "node:fs/promises";
import { brotliDecompressSync } from "node:zlib";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
export async function prepareBrowser() {
  if (process.platform !== "linux")
    throw new Error("Installera Playwright Chromium för detta operativsystem.");
  const dir = await mkdtemp(join(tmpdir(), "planens-browser-"));
  const bin = fileURLToPath(
    new URL("../node_modules/@sparticuz/chromium/bin/", import.meta.url),
  );
  await writeFile(
    join(dir, "chromium"),
    brotliDecompressSync(await readFile(join(bin, "chromium.br"))),
  );
  await chmod(join(dir, "chromium"), 0o755);
  for (const name of ["fonts", "swiftshader"]) {
    const archive = join(dir, name + ".tar");
    await writeFile(
      archive,
      brotliDecompressSync(await readFile(join(bin, name + ".tar.br"))),
    );
    execFileSync("tar", ["--no-same-owner", "-xf", archive, "-C", dir]);
  }
  process.env.FONTCONFIG_PATH = join(dir, "fonts");
  return { dir, executablePath: join(dir, "chromium") };
}
