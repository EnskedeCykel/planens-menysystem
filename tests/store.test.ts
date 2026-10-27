import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  rmSync,
  readdirSync,
  writeFileSync,
  readFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import { Store } from "../server/store.ts";
import { newMenu } from "../shared/model.ts";
function temp() {
  const dir = mkdtempSync(path.join(os.tmpdir(), "planens-test-"));
  return { dir, store: new Store(dir) };
}
test("utkast/publicering är separata, beständiga och skyddar mot gamla versioner", () => {
  const { dir, store } = temp();
  try {
    const e = store.list()[0];
    assert.equal(e.published, null);
    const p = store.publish(e.id, e.version);
    const next = store.save({ ...p.draft, name: "Ändrat utkast" }, p.version);
    assert.notEqual(next.draft.name, next.published?.name);
    assert.throws(() => store.save(next.draft, p.version), /annat fönster/);
    store.close();
    const reopened = new Store(dir);
    assert.equal(
      reopened.list().find((x) => x.id === e.id)?.draft.name,
      "Ändrat utkast",
    );
    reopened.close();
    assert.ok(readdirSync(path.join(dir, "backups")).length >= 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("export och restore inkluderar media och avvisar korrupt backup före ändring", () => {
  const { dir, store } = temp();
  try {
    const name = crypto.randomUUID() + ".png";
    const bytes = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    writeFileSync(path.join(dir, "media", name), bytes);
    const m = newMenu();
    store.save(m, 0);
    const backup = store.exportBackup();
    const old = store.list();
    assert.throws(() =>
      store.restore({
        ...backup,
        entries: [{ ...backup.entries[0], id: "fel" }],
      }),
    );
    assert.deepEqual(store.list(), old);
    const e = old[0];
    store.save({ ...e.draft, name: "Ändrat" }, e.version);
    store.restore(backup);
    assert.equal(store.list().find((x) => x.id === m.id)?.draft.name, m.name);
    assert.deepEqual(readFileSync(path.join(dir, "media", name)), bytes);
    assert.ok(store.list().every((e) => e.version > old[0].version));
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
test("återställning skriver inte över originalmedia", () => {
  const { dir, store } = temp();
  try {
    const name = crypto.randomUUID() + ".png";
    writeFileSync(path.join(dir, "media", name), "original");
    const b = store.exportBackup();
    b.media[0].data = Buffer.from("annan fil").toString("base64");
    assert.throws(() => store.restore(b), /annat innehåll/);
    assert.equal(
      readFileSync(path.join(dir, "media", name), "utf8"),
      "original",
    );
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("gemensam färg och informationsrad följer export, återställning och omstart", () => {
  const { dir, store } = temp();
  try {
    store.saveSettings({
      backgroundColor: "#FFFFFF",
      information: "Lunch 09–15",
    });
    const backup = store.exportBackup();
    store.saveSettings({ backgroundColor: "#791C35", information: "Ändrat" });
    store.restore(backup);
    assert.deepEqual(store.settings(), backup.settings);
    assert.throws(() =>
      store.saveSettings({ backgroundColor: "url(bad)", information: "" }),
    );
    assert.deepEqual(store.settings(), backup.settings);
    store.close();
    const reopened = new Store(dir);
    assert.deepEqual(reopened.settings(), backup.settings);
    reopened.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test("en enda Tipsmeny och fast menygrupp", () => {
  const { dir, store } = temp();
  try {
    assert.throws(() => store.save(newMenu("tips"), 0), /redan en Tipsmeny/);
    const lunch = store.list().find((e) => e.draft.group === "lunch")!;
    assert.throws(
      () => store.save({ ...lunch.draft, group: "weekly" }, lunch.version),
      /inte byta menyfält/,
    );
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});

test("radering tar bort lunchutkast/publicering, tar backup och skyddar mot inaktuella fönster", () => {
  const { dir, store } = temp();
  try {
    const lunch = store.list().find((e) => e.draft.group === "lunch")!;
    const published = store.publish(lunch.id, lunch.version);
    const before = store.exportBackup();
    const backupCount = readdirSync(path.join(dir, "backups")).length;
    assert.throws(
      () => store.removeLunch(published.id, lunch.version),
      /annat fönster/,
    );
    assert.ok(store.list().some((e) => e.id === lunch.id));
    store.removeLunch(published.id, published.version);
    assert.ok(!store.list().some((e) => e.id === lunch.id));
    assert.equal(store.list().length, before.entries.length - 1);
    assert.equal(
      readdirSync(path.join(dir, "backups")).length,
      backupCount + 1,
    );
    assert.throws(
      () => store.save(published.draft, published.version),
      /annat fönster/,
    );
    const other = store.list().find((e) => e.draft.group === "tips")!;
    assert.throws(
      () => store.removeLunch(other.id, other.version),
      /Endast lunchmenyer/,
    );
    store.restore(before);
    assert.ok(store.list().find((e) => e.id === lunch.id)?.published);
  } finally {
    store.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
