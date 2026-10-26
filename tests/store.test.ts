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
    const next = store.save({ ...p.draft, title: "Ändrat utkast" }, p.version);
    assert.notEqual(next.draft.title, next.published?.title);
    assert.throws(() => store.save(next.draft, p.version), /annat fönster/);
    store.close();
    const reopened = new Store(dir);
    assert.equal(
      reopened.list().find((x) => x.id === e.id)?.draft.title,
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
    const m = { ...newMenu(), media: name };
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
    store.save({ ...e.draft, title: "Ändrat" }, e.version);
    store.restore(backup);
    assert.equal(store.list().find((x) => x.id === m.id)?.draft.title, m.title);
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
