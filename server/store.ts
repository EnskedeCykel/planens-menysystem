import { DatabaseSync } from "node:sqlite";
import {
  mkdirSync,
  readdirSync,
  unlinkSync,
  readFileSync,
  writeFileSync,
  existsSync,
  statSync,
  renameSync,
} from "node:fs";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  menuSchema,
  newMenu,
  publicationErrors,
  type Menu,
  type Entry,
  settingsSchema,
  DEFAULT_SETTINGS,
  type Settings,
} from "../shared/model.ts";
export class AppError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export class Store {
  db: DatabaseSync;
  mediaDir: string;
  backupDir: string;
  constructor(public dir: string) {
    mkdirSync(dir, { recursive: true });
    this.mediaDir = path.join(dir, "media");
    this.backupDir = path.join(dir, "backups");
    mkdirSync(this.mediaDir, { recursive: true });
    mkdirSync(this.backupDir, { recursive: true });
    this.db = new DatabaseSync(path.join(dir, "planens-v2.sqlite"));
    this.db.exec(
      "PRAGMA journal_mode=DELETE; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS entries (id TEXT PRIMARY KEY, draft TEXT NOT NULL, published TEXT, version INTEGER NOT NULL, updated_at TEXT NOT NULL); CREATE TABLE IF NOT EXISTS metadata (key TEXT PRIMARY KEY, value TEXT NOT NULL);",
    );
    if (
      !this.db.prepare("SELECT key FROM metadata WHERE key='initialized'").get()
    )
      this.seed();
  }
  private seed() {
    const dishes = [
      {
        id: randomUUID(),
        name: "Carbonada a la criolla",
        info: "Argentinsk köttgryta, grönsaker, minimajs och guacamole",
      },
      {
        id: randomUUID(),
        name: "Ångad kycklingbröstfilé",
        info: "Currysås, ris, grillad paprika, banan, ananas och rostad mandel",
      },
      {
        id: randomUUID(),
        name: "Pasta Bolognese",
        info: "Köttfärssås och parmesan",
      },
      {
        id: randomUUID(),
        name: "Panerad fisk",
        info: "Remouladsås och kokt potatis",
      },
    ];
    const menus: Menu[] = Array.from({ length: 5 }, (_, i) => ({
      ...newMenu("lunch"),
      name: [
        "Måndagslunch",
        "Tisdagslunch",
        "Onsdagslunch",
        "Torsdagslunch",
        "Fredagslunch",
      ][i],
      days: [i],
      order: 10 + i,
      dishes: structuredClone(dishes),
    }));
    menus.push({
      ...newMenu("tips"),
      dishes: [
        "Lasagne",
        "Halloumisallad",
        "150 g hamburgertallrik",
        "Kebab-/kycklingtallrik",
        "Halloumiburgare",
      ].map((name) => ({ id: randomUUID(), name, info: "" })),
    });
    menus.push({
      ...newMenu("weekly"),
      dishes: [
        {
          id: randomUUID(),
          name: "Grillbiff",
          info: "Pommes och bearnaisesås",
        },
      ],
    });
    const insert = this.db.prepare(
      "INSERT INTO entries VALUES (?, ?, NULL, 1, ?)",
    );
    for (const m of menus)
      insert.run(m.id, JSON.stringify(m), new Date().toISOString());
    this.db.prepare("INSERT INTO metadata VALUES ('initialized','1')").run();
  }
  settings(): Settings {
    const row = this.db
      .prepare("SELECT value FROM metadata WHERE key='settings'")
      .get();
    return row
      ? settingsSchema.parse(JSON.parse(String(row.value)))
      : { ...DEFAULT_SETTINGS };
  }
  saveSettings(value: unknown): Settings {
    const parsed = settingsSchema.safeParse(value);
    if (!parsed.success)
      throw new AppError(400, "Kontrollera bakgrundsfärg och informationsrad.");
    this.backup();
    this.db
      .prepare(
        "INSERT INTO metadata VALUES ('settings',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
      )
      .run(JSON.stringify(parsed.data));
    return parsed.data;
  }
  list(): Entry[] {
    return this.db
      .prepare("SELECT * FROM entries ORDER BY updated_at DESC")
      .all()
      .map((r: any) => ({
        id: r.id,
        draft: JSON.parse(r.draft),
        published: r.published ? JSON.parse(r.published) : null,
        version: r.version,
        updatedAt: r.updated_at,
      }));
  }
  backup() {
    const name = `${Date.now()}-${randomUUID()}.sqlite`;
    this.db.exec(
      `VACUUM INTO '${path.join(this.backupDir, name).replaceAll("'", "''")}'`,
    );
    const files = readdirSync(this.backupDir)
      .filter((f) => f.endsWith(".sqlite"))
      .sort();
    for (const f of files.slice(0, -30))
      unlinkSync(path.join(this.backupDir, f));
  }
  save(value: unknown, version: number): Entry {
    const parsed = menuSchema.safeParse(value);
    if (!parsed.success)
      throw new AppError(400, parsed.error.issues[0].message);
    const m = parsed.data;
    const old = this.list().find((e) => e.id === m.id);
    if (old ? old.version !== version : version !== 0)
      throw new AppError(
        409,
        "Menyn har ändrats i ett annat fönster. Ladda om innan du fortsätter.",
      );
    if (
      m.group === "tips" &&
      this.list().some((e) => e.id !== m.id && e.draft.group === "tips")
    )
      throw new AppError(
        400,
        "Det finns redan en Tipsmeny. Redigera den befintliga menyn.",
      );
    if (old && old.draft.group !== m.group)
      throw new AppError(400, "En meny kan inte byta menyfält.");
    this.backup();
    this.db
      .prepare(
        "INSERT INTO entries VALUES (?, ?, NULL, 1, ?) ON CONFLICT(id) DO UPDATE SET draft=excluded.draft, version=entries.version+1, updated_at=excluded.updated_at",
      )
      .run(m.id, JSON.stringify(m), new Date().toISOString());
    return this.list().find((e) => e.id === m.id)!;
  }
  publish(id: string, version: number): Entry {
    const e = this.list().find((e) => e.id === id);
    if (!e) throw new AppError(404, "Menyn finns inte.");
    if (e.version !== version)
      throw new AppError(
        409,
        "Menyn har ändrats i ett annat fönster. Ladda om innan du fortsätter.",
      );
    const errors = publicationErrors(e.draft);
    if (errors.length) throw new AppError(400, errors.join("\n"));
    this.backup();
    this.db
      .prepare(
        "UPDATE entries SET published=draft, version=version+1, updated_at=? WHERE id=?",
      )
      .run(new Date().toISOString(), id);
    return this.list().find((e) => e.id === id)!;
  }
  removeLunch(id: string, version: number) {
    const entry = this.list().find((e) => e.id === id);
    if (!entry) throw new AppError(404, "Menyn finns inte.");
    if (entry.version !== version)
      throw new AppError(
        409,
        "Menyn har ändrats i ett annat fönster. Ladda om innan du raderar.",
      );
    if (entry.draft.group !== "lunch")
      throw new AppError(400, "Endast lunchmenyer kan raderas här.");
    this.backup();
    this.db.prepare("DELETE FROM entries WHERE id=?").run(id);
  }
  exportBackup() {
    const files = readdirSync(this.mediaDir).filter((f) =>
      /^[a-f0-9-]{36}\.(png|jpg|webp|mp4)$/.test(f),
    );
    if (
      files.reduce(
        (s, f) => s + statSync(path.join(this.mediaDir, f)).size,
        0,
      ) >
      150 * 1024 * 1024
    )
      throw new AppError(
        400,
        "Mediearkivet är för stort för export i testversionen (150 MB). Kopiera hela datamappen i stället.",
      );
    return {
      format: "planens-backup",
      schema: 2,
      settings: this.settings(),
      createdAt: new Date().toISOString(),
      entries: this.list(),
      media: files.map((name) => ({
        name,
        data: readFileSync(path.join(this.mediaDir, name)).toString("base64"),
      })),
    };
  }
  restore(input: unknown) {
    const schema = z.object({
      format: z.literal("planens-backup"),
      schema: z.literal(2),
      settings: settingsSchema,
      createdAt: z.string(),
      entries: z
        .array(
          z.object({
            id: z.uuid(),
            draft: menuSchema,
            published: menuSchema.nullable(),
            version: z.number().int().positive(),
            updatedAt: z.iso.datetime(),
          }),
        )
        .max(1000),
      media: z
        .array(
          z.object({
            name: z.string().regex(/^[a-f0-9-]{36}\.(png|jpg|webp|mp4)$/),
            data: z.string().regex(/^[A-Za-z0-9+/]*={0,2}$/),
          }),
        )
        .max(1000),
    });
    const parsed = schema.safeParse(input);
    if (!parsed.success)
      throw new AppError(
        400,
        "Filen är inte en giltig Planens-säkerhetskopia.",
      );
    const b = parsed.data;
    const names = new Set(b.media.map((m) => m.name));
    if (
      new Set(b.entries.map((e) => e.id)).size !== b.entries.length ||
      names.size !== b.media.length
    )
      throw new AppError(400, "Säkerhetskopian innehåller dubbla identiteter.");
    if (
      b.media.reduce((s, m) => s + Buffer.byteLength(m.data, "base64"), 0) >
      150 * 1024 * 1024
    )
      throw new AppError(400, "Säkerhetskopian är för stor.");
    if (b.entries.filter((e) => e.draft.group === "tips").length !== 1)
      throw new AppError(400, "Säkerhetskopian måste innehålla en Tipsmeny.");
    for (const e of b.entries) {
      if (e.published && e.published.group !== e.draft.group)
        throw new AppError(400, "Menyfältet i säkerhetskopian stämmer inte.");
      if (e.id !== e.draft.id || (e.published && e.id !== e.published.id))
        throw new AppError(400, "Felaktig menyidentitet i säkerhetskopian.");
      if (e.published && publicationErrors(e.published).length)
        throw new AppError(
          400,
          "Publicerad meny i säkerhetskopian är ogiltig.",
        );
    }
    for (const m of b.media) {
      const file = path.join(this.mediaDir, m.name);
      const bytes = Buffer.from(m.data, "base64");
      if (existsSync(file) && !readFileSync(file).equals(bytes))
        throw new AppError(
          400,
          "En mediefil har samma namn men annat innehåll. Återställningen avbröts.",
        );
    }
    this.backup();
    // Immutable media: existing files are never overwritten or removed, including on restore.
    for (const m of b.media) {
      const file = path.join(this.mediaDir, m.name);
      if (!existsSync(file)) {
        const tmp = file + ".tmp";
        writeFileSync(tmp, Buffer.from(m.data, "base64"));
        renameSync(tmp, file);
      }
    }
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db.exec("DELETE FROM entries");
      const q = this.db.prepare("INSERT INTO entries VALUES (?,?,?,?,?)");
      for (const e of b.entries)
        q.run(
          e.id,
          JSON.stringify(e.draft),
          e.published ? JSON.stringify(e.published) : null,
          Math.max(Date.now(), e.version + 1),
          new Date().toISOString(),
        );
      this.db
        .prepare(
          "INSERT INTO metadata VALUES ('settings',?) ON CONFLICT(key) DO UPDATE SET value=excluded.value",
        )
        .run(JSON.stringify(b.settings));
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }
  close() {
    this.db.close();
  }
}
