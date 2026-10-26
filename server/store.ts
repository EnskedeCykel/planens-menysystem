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
    this.db = new DatabaseSync(path.join(dir, "planens.sqlite"));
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
        name: "Stekt strömming",
        info: "Potatismos, skirat smör och rårörda lingon",
        price: "145",
      },
      {
        id: randomUUID(),
        name: "Krämig svamprisotto",
        info: "Parmesan, ruccola och rostade pumpafrön",
        price: "139",
      },
      {
        id: randomUUID(),
        name: "Veckans kött",
        info: "Rostad potatis, säsongens grönsaker och rödvinssås",
        price: "155",
      },
    ];
    const menus = Array.from({ length: 5 }, (_, i) => ({
      ...newMenu(),
      id: randomUUID(),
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
      ...newMenu(),
      id: randomUUID(),
      name: "Kvällsmeny",
      order: 20,
      title: "En kväll på Planens",
      days: [0, 1, 2, 3, 4, 5, 6],
      startTime: "15:00",
      endTime: "23:00",
      dishes: [
        {
          id: randomUUID(),
          name: "Planens hamburgare",
          info: "Cheddar, karamelliserad lök, dressing och pommes frites",
          price: "195",
        },
        {
          id: randomUUID(),
          name: "Dagens fisk",
          info: "Säsongens tillbehör och kökets sås",
          price: "245",
        },
      ],
    });
    menus.push({
      ...newMenu(),
      id: randomUUID(),
      name: "Standardvisning",
      order: 99,
      title: "Välkommen till Planens",
      mode: "always",
      dishes: [
        {
          id: randomUUID(),
          name: "Mat lagad med omtanke",
          info: "Fråga oss gärna om dagens meny och erbjudanden.",
          price: "0",
        },
      ],
    });
    // Example data starts unpublished, so demonstration prices never go live by accident.
    const insert = this.db.prepare(
      "INSERT INTO entries VALUES (?, ?, NULL, 1, ?)",
    );
    for (const m of menus)
      insert.run(m.id, JSON.stringify(m), new Date().toISOString());
    this.db.prepare("INSERT INTO metadata VALUES ('initialized','1')").run();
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
  private mediaExists(menu: Menu) {
    if (menu.media && !existsSync(path.join(this.mediaDir, menu.media)))
      throw new AppError(
        400,
        "Den valda mediefilen saknas. Ladda upp den igen.",
      );
  }
  save(value: unknown, version: number): Entry {
    const parsed = menuSchema.safeParse(value);
    if (!parsed.success)
      throw new AppError(400, parsed.error.issues[0].message);
    const m = parsed.data;
    this.mediaExists(m);
    const old = this.list().find((e) => e.id === m.id);
    if (old ? old.version !== version : version !== 0)
      throw new AppError(
        409,
        "Menyn har ändrats i ett annat fönster. Ladda om innan du fortsätter.",
      );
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
    this.mediaExists(e.draft);
    this.backup();
    this.db
      .prepare(
        "UPDATE entries SET published=draft, version=version+1, updated_at=? WHERE id=?",
      )
      .run(new Date().toISOString(), id);
    return this.list().find((e) => e.id === id)!;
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
      schema: 1,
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
      schema: z.literal(1),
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
    for (const e of b.entries) {
      if (e.id !== e.draft.id || (e.published && e.id !== e.published.id))
        throw new AppError(400, "Felaktig menyidentitet i säkerhetskopian.");
      if (e.published && publicationErrors(e.published).length)
        throw new AppError(
          400,
          "Publicerad meny i säkerhetskopian är ogiltig.",
        );
      for (const m of [e.draft, e.published])
        if (m?.media && !names.has(m.media))
          throw new AppError(400, "Säkerhetskopian saknar en mediefil.");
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
