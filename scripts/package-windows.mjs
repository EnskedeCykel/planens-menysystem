import { mkdir, cp, writeFile, readFile, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
const version = process.versions.node;
const root = "release/windows";
await rm(root, { recursive: true, force: true });
await mkdir(root + "/runtime", { recursive: true });
const base = `https://nodejs.org/dist/v${version}/`;
console.log("Hämtar och verifierar Node.js för Windows…");
const [exeResponse, sumsResponse] = await Promise.all([
  fetch(base + "win-x64/node.exe"),
  fetch(base + "SHASUMS256.txt"),
]);
if (!exeResponse.ok || !sumsResponse.ok)
  throw new Error("Kunde inte hämta Node.js.");
const exe = Buffer.from(await exeResponse.arrayBuffer());
const sums = await sumsResponse.text();
const expected = sums
  .split("\n")
  .find((line) => line.trim().endsWith("win-x64/node.exe"))
  ?.split(/\s+/)[0];
if (!expected || createHash("sha256").update(exe).digest("hex") !== expected)
  throw new Error("Kontrollsumman för Node.js stämmer inte.");
await writeFile(root + "/runtime/node.exe", exe);
await cp("dist", root + "/app", { recursive: true });
await cp("windows/Start-Planens.ps1", root + "/Start-Planens.ps1");
await cp("windows/Stop-Planens.ps1", root + "/Stop-Planens.ps1");
await writeFile(
  root + "/LAS-MIG.txt",
  "Planens Menysystem 0.2\r\nStarta med genvägen Hantera menyer.\r\nData: %LOCALAPPDATA%\\Planens Menysystem\\Data\r\nAvinstallation raderar inte menyer, bilder eller säkerhetskopior.\r\n",
);
const thirdParty = await Promise.all(
  ["react", "react-dom", "zod"].map(
    async (name) =>
      `## ${name}\n\n${await readFile(`node_modules/${name}/LICENSE`, "utf8")}`,
  ),
);
await writeFile(root + "/THIRD-PARTY-LICENSES.txt", thirdParty.join("\n\n"));
const licenseResponse = await fetch(
  `https://raw.githubusercontent.com/nodejs/node/v${version}/LICENSE`,
);
if (!licenseResponse.ok) throw new Error("Kunde inte hämta Node-licensen.");
await writeFile(root + "/NODE-LICENSE.txt", await licenseResponse.text());
console.log("Windowsfiler färdiga i " + root);
