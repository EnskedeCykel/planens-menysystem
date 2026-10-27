import http, { type IncomingMessage, type ServerResponse } from "node:http";
import { createReadStream, existsSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { Store, AppError } from "./store.ts";
import { playlist } from "../shared/model.ts";
const defaultDir =
  process.platform === "win32"
    ? path.join(
        process.env.LOCALAPPDATA || os.homedir(),
        "Planens Menysystem",
        "Data",
      )
    : path.join(os.homedir(), ".planens-menysystem");
const dir = process.env.PLANENS_DATA_DIR || defaultDir;
const port = Number(process.env.PLANENS_PORT || 43187);
const web =
  process.env.PLANENS_WEB_DIR ||
  fileURLToPath(new URL("./web/", import.meta.url));
const store = new Store(dir);
const mime: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".mp4": "video/mp4",
  ".svg": "image/svg+xml",
};
function json(res: ServerResponse, value: unknown, status = 200) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  res.end(JSON.stringify(value));
}
async function body(req: IncomingMessage, limit = 1024 * 1024) {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw new AppError(413, "Filen är för stor.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
async function jsonBody(req: IncomingMessage, limit?: number) {
  try {
    return JSON.parse((await body(req, limit)).toString("utf8"));
  } catch (e) {
    if (e instanceof AppError) throw e;
    throw new AppError(400, "Ogiltig data.");
  }
}
function serveFile(req: IncomingMessage, res: ServerResponse, file: string) {
  const size = statSync(file).size;
  const headers = {
    "Content-Type": mime[path.extname(file)] || "application/octet-stream",
    "Accept-Ranges": "bytes",
    "Cache-Control": file.includes(path.sep + "media" + path.sep)
      ? "public, max-age=31536000, immutable"
      : "no-cache",
  };
  if (req.headers.range) {
    const match = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range);
    if (!match) {
      res.writeHead(416, { "Content-Range": `bytes */${size}` });
      return res.end();
    }
    const start = Number(match[1]),
      end = match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
    if (start >= size || end < start) {
      res.writeHead(416, { "Content-Range": `bytes */${size}` });
      return res.end();
    }
    res.writeHead(206, {
      ...headers,
      "Content-Range": `bytes ${start}-${end}/${size}`,
      "Content-Length": end - start + 1,
    });
    if (req.method === "HEAD") return res.end();
    createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { ...headers, "Content-Length": size });
    if (req.method === "HEAD") return res.end();
    createReadStream(file).pipe(res);
  }
}
const server = http.createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src 'self' blob:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; object-src 'none'",
  );
  try {
    const host = req.headers.host;
    if (!host || !["127.0.0.1:" + port, "localhost:" + port].includes(host))
      throw new AppError(403, "Endast lokal åtkomst är tillåten.");
    const url = new URL(req.url || "/", "http://" + host);
    if (!["GET", "HEAD"].includes(req.method || "GET")) {
      const origin = req.headers.origin;
      if (
        origin !== "http://" + host &&
        !(process.env.PLANENS_DEV === "1" && origin === "http://127.0.0.1:5173")
      )
        throw new AppError(
          403,
          "Begäran måste komma från programmets eget fönster.",
        );
    }
    if (url.pathname === "/api/health")
      return json(res, { app: "planens-menysystem", version: "0.2.2" });
    if (url.pathname === "/api/settings" && req.method === "GET")
      return json(res, store.settings());
    if (url.pathname === "/api/settings" && req.method === "PUT")
      return json(res, store.saveSettings(await jsonBody(req)));
    if (url.pathname === "/api/entries" && req.method === "GET")
      return json(res, store.list());
    if (url.pathname === "/api/entries" && req.method === "PUT") {
      const data = await jsonBody(req);
      if (!Number.isSafeInteger(data.version) || data.version < 0)
        throw new AppError(400, "Ogiltig version.");
      return json(res, store.save(data.menu, data.version));
    }
    if (url.pathname === "/api/entries" && req.method === "DELETE") {
      const data = await jsonBody(req);
      if (
        typeof data.id !== "string" ||
        !Number.isSafeInteger(data.version) ||
        data.version < 1
      )
        throw new AppError(400, "Ogiltig meny eller version.");
      store.removeLunch(data.id, data.version);
      return json(res, { ok: true });
    }
    if (url.pathname === "/api/publish" && req.method === "POST") {
      const data = await jsonBody(req);
      return json(res, store.publish(data.id, data.version));
    }
    if (url.pathname === "/api/screen") {
      const now = new Date();
      const menus = store
        .list()
        .flatMap((e) => (e.published ? [e.published] : []));
      return json(res, {
        now: now.toISOString(),
        playlist: playlist(menus, now),
        settings: store.settings(),
      });
    }
    if (url.pathname === "/api/media" && req.method === "POST") {
      const data = await body(req, 50 * 1024 * 1024);
      const type = (req.headers["content-type"] || "").split(";")[0];
      let ext = "";
      if (
        type === "image/png" &&
        data
          .subarray(0, 8)
          .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
      )
        ext = "png";
      if (
        type === "image/jpeg" &&
        data[0] === 255 &&
        data[1] === 216 &&
        data[2] === 255
      )
        ext = "jpg";
      if (
        type === "image/webp" &&
        data.toString("ascii", 0, 4) === "RIFF" &&
        data.toString("ascii", 8, 12) === "WEBP"
      )
        ext = "webp";
      if (type === "video/mp4" && data.toString("ascii", 4, 8) === "ftyp")
        ext = "mp4";
      if (!ext)
        throw new AppError(
          400,
          "Välj en giltig PNG-, JPG-, WebP-bild eller MP4-film.",
        );
      const name = randomUUID() + "." + ext;
      writeFileSync(path.join(store.mediaDir, name), data, { flag: "wx" });
      return json(res, { name });
    }
    if (url.pathname === "/api/backup" && req.method === "GET") {
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="Planens-backup-${new Date().toISOString().slice(0, 10)}.json"`,
      );
      return json(res, store.exportBackup());
    }
    if (url.pathname === "/api/restore" && req.method === "POST") {
      store.restore(await jsonBody(req, 220 * 1024 * 1024));
      return json(res, { ok: true });
    }
    if (url.pathname.startsWith("/api/"))
      throw new AppError(404, "Funktionen finns inte.");
    if (!["GET", "HEAD"].includes(req.method || ""))
      throw new AppError(405, "Otillåten metod.");
    if (url.pathname.startsWith("/media/")) {
      const name = url.pathname.slice(7);
      if (!/^[a-f0-9-]{36}\.(png|jpg|webp|mp4)$/.test(name))
        throw new AppError(404, "Filen finns inte.");
      const file = path.join(store.mediaDir, name);
      if (!existsSync(file)) throw new AppError(404, "Filen finns inte.");
      return serveFile(req, res, file);
    }
    const pathname = decodeURIComponent(url.pathname);
    const file = path.resolve(web, "." + pathname);
    if (
      !file.startsWith(path.resolve(web) + path.sep) &&
      file !== path.resolve(web)
    )
      throw new AppError(404, "Sidan finns inte.");
    if (existsSync(file) && statSync(file).isFile())
      return serveFile(req, res, file);
    if (path.extname(pathname)) throw new AppError(404, "Filen finns inte.");
    const index = path.join(web, "index.html");
    if (!existsSync(index))
      throw new AppError(503, "Gränssnittet är inte byggt. Kör npm run build.");
    serveFile(req, res, index);
  } catch (e) {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    if (!(e instanceof AppError)) console.error(e);
    json(
      res,
      {
        error:
          e instanceof AppError
            ? e.message
            : "Ett oväntat fel inträffade. Försök igen.",
      },
      e instanceof AppError ? e.status : 500,
    );
  }
});
server.on("error", (err: NodeJS.ErrnoException) => {
  console.error(
    err.code === "EADDRINUSE"
      ? "Programmet körs redan eller porten används av ett annat program."
      : err,
  );
  store.close();
  process.exit(1);
});
server.listen(port, "127.0.0.1", () =>
  console.log(`Planens Menysystem: http://127.0.0.1:${port}\nData: ${dir}`),
);
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.on(signal, () => {
    server.close(() => {
      store.close();
      process.exit(0);
    });
    server.closeIdleConnections();
  });
