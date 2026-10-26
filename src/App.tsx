import { useEffect, useMemo, useState } from "react";
import {
  DAYS,
  newMenu,
  playlist,
  stockholm,
  type Entry,
  type Menu,
} from "../shared/model";
import { api } from "./api";
import { Editor } from "./Editor";
import { FitCanvas, MenuCanvas } from "./MenuCanvas";
const tabs = [
  ["menus", "Menyer"],
  ["schedule", "Veckoschema"],
  ["settings", "Inställningar"],
] as const;
function scheduleText(m: Menu) {
  return m.mode === "always"
    ? "Grundvisning"
    : `${[...m.days]
        .sort()
        .map((i) => DAYS[i].slice(0, 3))
        .join(", ")} · ${m.startTime}–${m.endTime}`;
}
function sampleDate(value: string): Date | null {
  const [date, time] = value.split("T");
  if (!date || !time) return null;
  const guess = new Date(value + "Z");
  for (let i = 0; i < 3; i++) {
    const t = stockholm(guess);
    const diff =
      new Date(value + "Z").getTime() -
      new Date(t.date + "T" + t.time + ":00Z").getTime();
    if (!diff) return guess;
    guess.setTime(guess.getTime() + diff);
  }
  return null;
}
export function App() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [tab, setTab] = useState("menus");
  const [editing, setEditing] = useState<Entry | null>(null);
  const [error, setError] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [archived, setArchived] = useState(false);
  const [now, setNow] = useState(new Date());
  const [previewTime, setPreviewTime] = useState("");
  const [restoring, setRestoring] = useState(false);
  const [message, setMessage] = useState("");
  async function load() {
    try {
      setEntries(await api.entries());
      setLoaded(true);
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    void load();
    const timer = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(timer);
  }, []);
  function onSaved(entry: Entry) {
    setEntries((list) => [entry, ...list.filter((e) => e.id !== entry.id)]);
  }
  function create() {
    const draft = newMenu();
    setEditing({
      id: draft.id,
      draft,
      published: null,
      version: 0,
      updatedAt: new Date().toISOString(),
    });
  }
  function duplicate(entry: Entry) {
    const draft = {
      ...structuredClone(entry.draft),
      id: crypto.randomUUID(),
      name: entry.draft.name + " – kopia",
      dishes: entry.draft.dishes.map((d) => ({
        ...d,
        id: crypto.randomUUID(),
      })),
    };
    setEditing({
      id: draft.id,
      draft,
      published: null,
      version: 0,
      updatedAt: new Date().toISOString(),
    });
  }
  const published = entries.flatMap((e) => (e.published ? [e.published] : []));
  const current = playlist(published, now);
  const first = current[0];
  const future = useMemo(
    () =>
      Array.from({ length: 24 * 60 }, (_, i) => {
        const at = new Date(now.getTime() + (i + 1) * 60000);
        return { at, items: playlist(published, at) };
      }).find(
        (x) =>
          x.items.map((i) => i.key).join() !== current.map((i) => i.key).join(),
      ),
    [entries, now],
  );
  const previewDate = previewTime ? sampleDate(previewTime) : now;
  const scheduled = previewDate ? playlist(published, previewDate) : [];
  const filtered = entries
    .filter(
      (e) =>
        (archived || e.draft.status !== "archived") &&
        e.draft.name
          .toLocaleLowerCase("sv")
          .includes(query.toLocaleLowerCase("sv")),
    )
    .sort(
      (a, b) =>
        a.draft.order - b.draft.order ||
        a.draft.name.localeCompare(b.draft.name, "sv"),
    );
  async function restore(file?: File) {
    if (!file) return;
    if (file.size > 220 * 1024 * 1024) {
      setError("Säkerhetskopian är för stor.");
      return;
    }
    if (
      !confirm(
        "Återställa menyer från säkerhetskopian? Nuvarande innehåll säkerhetskopieras först. Den valda kopians menyer och publiceringar tar sedan över.",
      )
    )
      return;
    setRestoring(true);
    setError("");
    try {
      await api.restore(file);
      await load();
      setMessage(
        "Återställningen är klar. Tidigare innehåll finns i en automatisk säkerhetskopia.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setRestoring(false);
    }
  }
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/">
          <span className="brand-mark">
            P<span>•</span>
          </span>
          <strong>
            Planens<span>MENYSYSTEM</span>
          </strong>
        </a>
        <span className="nav-label">DIN RESTAURANG</span>
        <nav>
          {tabs.map(([id, label], i) => (
            <button
              key={id}
              aria-label={label}
              className={tab === id ? "nav-item active" : "nav-item"}
              onClick={() => setTab(id)}
            >
              <span aria-hidden="true" className="nav-symbol">
                {["▤", "▦", "⚙"][i]}
              </span>
              {label}
              {tab === id ? <span className="nav-dot" /> : null}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="local-badge">
            <span /> Körs lokalt
          </div>
          <p>
            Menyerna stannar på din dator.
            <br />
            Visningen fungerar utan internet.
          </p>
          <span className="version">VERSION 0.1 · FÖRSTA UTKAST</span>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <span>
            Planens Restaurang <span className="topbar-divider">/</span>{" "}
            {tabs.find((t) => t[0] === tab)?.[1]}
          </span>
          <a
            className="button screen-link"
            href="/screen"
            target="_blank"
            rel="noreferrer"
          >
            Öppna skärmvy ↗
          </a>
        </header>
        <main className="main-content">
          <div className="page-heading">
            <div>
              <span className="eyebrow">LITE ENKLARE VARJE DAG</span>
              <h1>
                {tab === "menus"
                  ? "Dina menyer"
                  : tab === "schedule"
                    ? "Veckans visningar"
                    : "Inställningar"}
              </h1>
              <p>
                {tab === "menus"
                  ? "Skriv in maten. Vi tar hand om resten."
                  : tab === "schedule"
                    ? "Rätt meny, vid rätt tid. Alla tider är svensk lokal tid."
                    : "Säkerhetskopior och praktisk information om ditt menysystem."}
              </p>
            </div>
            {tab === "menus" ? (
              <button className="primary" onClick={create}>
                ＋ Ny meny
              </button>
            ) : null}
          </div>
          {error ? (
            <div className="notice error" role="alert">
              {error} <button onClick={() => void load()}>Försök igen</button>
            </div>
          ) : null}
          {message ? (
            <div className="notice success" role="status">
              {message}
            </div>
          ) : null}
          <div className="status-grid">
            <section className="status-card now-card">
              <span className="status-label">
                <span className="pulse-dot" /> VISAS NU
              </span>
              <h2>{first?.menu.name || "Välkomstskärmen"}</h2>
              <p>
                {current.length > 1
                  ? `${current.length} sidor / poster växlar automatiskt`
                  : first
                    ? scheduleText(first.menu)
                    : "Publicera en meny för att börja visa den."}
              </p>
              <span className="status-corner">↗</span>
            </section>
            <section className="status-card">
              <span className="status-label">NÄSTA SCHEMABYTE</span>
              <h2>
                {future
                  ? future.items[0]?.menu.name || "Välkomstskärmen"
                  : "Inget byte kommande 24 timmar"}
              </h2>
              <p>
                {future
                  ? `${stockholm(future.at).date} · kl. ${stockholm(future.at).time}`
                  : "Publicerade menyer följer sina scheman."}
              </p>
            </section>
          </div>
          {tab === "menus" ? (
            <>
              <div className="list-toolbar">
                <div className="toolbar-title">
                  Menybibliotek <span>{filtered.length}</span>
                </div>
                <div className="toolbar-filters">
                  <label className="checkbox-label">
                    <input
                      type="checkbox"
                      checked={archived}
                      onChange={(e) => setArchived(e.target.checked)}
                    />{" "}
                    Visa arkiverade
                  </label>
                  <input
                    className="search"
                    aria-label="Sök meny"
                    placeholder="Sök efter en meny…"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                  />
                </div>
              </div>
              <div className="menu-grid">
                {filtered.map((e) => {
                  const changed =
                    e.published &&
                    JSON.stringify(e.draft) !== JSON.stringify(e.published);
                  return (
                    <article className="menu-card" key={e.id}>
                      <button
                        className="card-preview"
                        onClick={() => setEditing(e)}
                        aria-label={"Redigera " + e.draft.name}
                      >
                        {e.draft.kind === "menu" ? (
                          <FitCanvas>
                            <MenuCanvas
                              menu={e.draft}
                              dishes={e.draft.dishes.slice(0, 3)}
                            />
                          </FitCanvas>
                        ) : e.draft.media ? (
                          <div className="thumbnail-media">
                            {e.draft.kind === "video" ? (
                              <span>▶ MP4-film</span>
                            ) : (
                              <img src={"/media/" + e.draft.media} alt="" />
                            )}
                          </div>
                        ) : (
                          <div className="thumbnail-media">Ingen fil vald</div>
                        )}
                        <span
                          className={
                            "card-badge " +
                            (e.draft.status === "archived"
                              ? "archived"
                              : e.published && !changed
                                ? "published"
                                : "draft")
                          }
                        >
                          {e.draft.status === "archived"
                            ? "Arkiverat utkast"
                            : changed
                              ? "Opublicerade ändringar"
                              : e.published
                                ? "Publicerad"
                                : "Utkast"}
                        </span>
                      </button>
                      <div className="card-body">
                        <div className="card-title">
                          <h2>{e.draft.name}</h2>
                          <span>
                            {e.draft.kind === "menu"
                              ? `${e.draft.dishes.length} rätter`
                              : e.draft.kind === "video"
                                ? "Film"
                                : "Bild"}
                          </span>
                        </div>
                        <p>{scheduleText(e.draft)}</p>
                        <div className="card-actions">
                          <button onClick={() => setEditing(e)}>
                            Redigera meny <span>→</span>
                          </button>
                          <button
                            className="text-button"
                            onClick={() => duplicate(e)}
                            aria-label={"Duplicera " + e.draft.name}
                          >
                            Duplicera
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
              {loaded && !filtered.length ? (
                <div className="empty-state">
                  <h2>Här finns plats för nästa meny.</h2>
                  <p>Skapa en meny eller ändra sökningen.</p>
                  <button onClick={create}>Skapa meny</button>
                </div>
              ) : null}
              <div className="bottom-tip">
                <span>✦</span>
                <p>
                  <strong>Du behöver inte formge något.</strong> Lägg in rättens
                  namn, ingredienser och pris. Layouten följer med automatiskt.
                </p>
              </div>
            </>
          ) : null}
          {tab === "schedule" ? (
            <>
              <section className="panel">
                <div className="section-heading">
                  <h2>Publicerat veckoschema</h2>
                  <span className="badge">Europe/Stockholm</span>
                </div>
                <p className="help">
                  Schemalagda poster går före grundvisningen. Överlappande
                  poster växlar i angiven ordning. Datumintervall gäller utöver
                  veckoschemat.
                </p>
                <div className="week-grid">
                  {DAYS.map((day, i) => (
                    <div className="week-day" key={day}>
                      <h3>{day}</h3>
                      {published
                        .filter(
                          (m) =>
                            m.status === "active" &&
                            m.mode === "scheduled" &&
                            m.days.includes(i),
                        )
                        .sort((a, b) => a.startTime.localeCompare(b.startTime))
                        .map((m) => (
                          <button
                            key={m.id}
                            className="schedule-slot"
                            onClick={() =>
                              setEditing(entries.find((e) => e.id === m.id)!)
                            }
                          >
                            <strong>{m.name}</strong>
                            <span>
                              {m.startTime}–{m.endTime}
                              {m.startTime > m.endTime ? " (+1 dag)" : ""}
                            </span>
                            {m.startDate || m.endDate ? (
                              <small>
                                {m.startDate || "Nu"} →{" "}
                                {m.endDate || "Tills vidare"}
                              </small>
                            ) : null}
                          </button>
                        ))}
                      <span className="week-fallback">
                        I övrigt: grundvisning
                      </span>
                    </div>
                  ))}
                </div>
              </section>
              <section className="panel">
                <div className="section-heading">
                  <h2>Vad visas vid en viss tid?</h2>
                  <label>
                    Datum och tid (Sverige)
                    <input
                      type="datetime-local"
                      value={previewTime}
                      onChange={(e) => setPreviewTime(e.target.value)}
                    />
                  </label>
                </div>
                {!previewDate ? (
                  <div className="notice error">
                    Tiden finns inte i svensk lokal tid. Välj en annan tid.
                  </div>
                ) : scheduled.length ? (
                  <div className="schedule-previews">
                    {scheduled.map((item) => (
                      <div key={item.key}>
                        <h3>
                          {item.menu.name}{" "}
                          {item.pages > 1 ? `· sida ${item.page + 1}` : ""}
                        </h3>
                        {item.menu.kind === "menu" ? (
                          <FitCanvas>
                            <MenuCanvas
                              menu={item.menu}
                              dishes={item.dishes}
                              page={item.page}
                              pages={item.pages}
                            />
                          </FitCanvas>
                        ) : (
                          <p>
                            {item.menu.kind === "video" ? "MP4-film" : "Bild"}{" "}
                            visas här.
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="empty-state">
                    Välkomstskärmen visas. Ingen publicerad meny gäller vid den
                    valda tiden.
                  </div>
                )}
              </section>
            </>
          ) : null}
          {tab === "settings" ? (
            <>
              <section className="panel settings-panel">
                <span className="section-number">SÄKERHETSKOPIOR</span>
                <h2>En kopia att ta med.</h2>
                <p>
                  Exporten innehåller alla menyer, utkast, publicerade versioner
                  och uppladdade filer. Spara den på ett USB-minne eller en
                  annan dator.
                </p>
                <a className="button primary" href="/api/backup" download>
                  Hämta säkerhetskopia ↓
                </a>
                <hr />
                <h3>Återställ från en säkerhetskopia</h3>
                <p>
                  Nuvarande innehåll säkerhetskopieras innan återställningen.
                  Välj bara en säkerhetskopia från Planens Menysystem.
                </p>
                <label className="button file-button">
                  {restoring ? "Återställer…" : "Välj säkerhetskopia"}
                  <input
                    aria-label="Återställ säkerhetskopia"
                    type="file"
                    accept=".json,application/json"
                    disabled={restoring}
                    onChange={(e) => {
                      void restore(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                <p className="help">
                  Testversion: högst 50 MB per mediefil och 150 MB media per
                  export. De senaste 30 automatiska databaskopiorna sparas
                  lokalt. Media behålls separat och rensas inte automatiskt.
                </p>
              </section>
              <section className="panel settings-panel">
                <span className="section-number">OM SYSTEMET</span>
                <h2>Lokalt, enkelt och ditt.</h2>
                <p>Version 0.1 · TypeScript, React, Node.js och SQLite.</p>
                <p>
                  All visning och lagring sker på datorn. Inga externa typsnitt,
                  konton eller molntjänster används av programmet.
                </p>
                <p className="help">
                  Windowsdata sparas i %LOCALAPPDATA%\\Planens Menysystem\\Data.
                  Programuppdateringar ska inte skriva över denna mapp.
                </p>
                <p className="help">
                  Exempelmenyerna och priserna är demonstrationsinnehåll.
                  Kontrollera och publicera endast sådant ni vill visa.
                </p>
              </section>
            </>
          ) : null}
          <footer className="app-footer">
            <span>PLANENS RESTAURANG</span>
            <span>Gjort för en enklare vardag.</span>
          </footer>
        </main>
      </div>
      {editing ? (
        <Editor
          key={editing.id}
          entry={editing}
          onClose={() => setEditing(null)}
          onSaved={onSaved}
        />
      ) : null}
    </div>
  );
}
