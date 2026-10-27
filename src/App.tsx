import { useEffect, useState } from "react";
import {
  DAYS,
  GROUPS,
  GROUP_LABELS,
  DEFAULT_SETTINGS,
  newMenu,
  playlist,
  stockholm,
  formatPrice,
  type Entry,
  type Menu,
  type Group,
  type Settings,
} from "../shared/model";
import { api } from "./api";
import { Editor, ColorPicker } from "./Editor";
import { FitCanvas, MenuBoard } from "./MenuCanvas";
function scheduleText(m: Menu) {
  return m.group === "tips"
    ? "Samma meny varje dag"
    : `${[...m.days]
        .sort()
        .map((i) => DAYS[i].slice(0, 3))
        .join(
          ", ",
        )} · ${m.startTime}–${m.endTime}${m.startDate || m.endDate ? ` · ${m.startDate || "Nu"} – ${m.endDate || "Tills vidare"}` : ""}`;
}
function sampleDate(value: string): Date | null {
  if (!value) return new Date();
  const [date, time] = value.split("T");
  if (!date || !time) return null;
  const guess = new Date(value + "Z");
  if (!Number.isFinite(guess.getTime())) return null;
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
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [settingsDraft, setSettingsDraft] =
    useState<Settings>(DEFAULT_SETTINGS);
  const [tab, setTab] = useState<Group | "settings">("lunch");
  const [editing, setEditing] = useState<Entry | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [query, setQuery] = useState("");
  const [archived, setArchived] = useState(false);
  const [now, setNow] = useState(new Date());
  const [showSchedule, setShowSchedule] = useState(false);
  const [previewTime, setPreviewTime] = useState("");
  const [busy, setBusy] = useState(false);
  async function load() {
    try {
      const [data, prefs] = await Promise.all([api.entries(), api.settings()]);
      setEntries(data);
      setSettings(prefs);
      setSettingsDraft(prefs);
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
  function onSettings(value: Settings) {
    setSettings(value);
    setSettingsDraft(value);
  }
  function onSaved(entry: Entry) {
    setEntries((old) => [entry, ...old.filter((e) => e.id !== entry.id)]);
  }
  function create() {
    if (tab === "settings" || tab === "tips") return;
    const draft = newMenu(tab);
    setEditing({
      id: draft.id,
      draft,
      published: null,
      version: 0,
      updatedAt: new Date().toISOString(),
    });
  }
  function duplicate(e: Entry) {
    const draft = {
      ...structuredClone(e.draft),
      id: crypto.randomUUID(),
      name: e.draft.name + " – kopia",
      dishes: e.draft.dishes.map((d) => ({ ...d, id: crypto.randomUUID() })),
    };
    setEditing({
      id: draft.id,
      draft,
      published: null,
      version: 0,
      updatedAt: new Date().toISOString(),
    });
  }
  async function removeLunch(entry: Entry) {
    if (busy) return;
    if (
      !confirm(
        `Är du säker på att du vill radera lunchmenyn ”${entry.draft.name}”?${entry.published ? "\n\nÄven den publicerade versionen tas bort från skärmen." : ""}\n\nEn automatisk säkerhetskopia tas före raderingen.`,
      )
    )
      return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api.removeLunch(entry.id, entry.version);
      setEntries((old) => old.filter((e) => e.id !== entry.id));
      setMessage(`Lunchmenyn ”${entry.draft.name}” är raderad.`);
    } catch (error) {
      setError((error as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function restore(file?: File) {
    if (!file) return;
    if (file.size > 220 * 1024 * 1024) {
      setError("Säkerhetskopian är för stor.");
      return;
    }
    if (
      !confirm(
        "Återställ från säkerhetskopian? Nuvarande innehåll säkerhetskopieras först.",
      )
    )
      return;
    setBusy(true);
    setError("");
    try {
      await api.restore(file);
      await load();
      setMessage("Återställningen är klar.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function saveSettings() {
    setBusy(true);
    setError("");
    try {
      onSettings(await api.saveSettings(settingsDraft));
      setMessage("Inställningarna är sparade. Skärmen uppdateras automatiskt.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const published = entries.flatMap((e) => (e.published ? [e.published] : []));
  const current = playlist(published, now);
  const filtered = entries
    .filter(
      (e) =>
        e.draft.group === tab &&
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
  const previewDate = sampleDate(previewTime);
  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="/">
          <strong>
            Planens<span>MENYSYSTEM</span>
          </strong>
        </a>
        <nav aria-label="Huvudnavigation">
          {GROUPS.map((group) => (
            <button
              className={`nav-item ${tab === group ? "active" : ""}`}
              key={group}
              onClick={() => {
                setTab(group);
                setQuery("");
                setShowSchedule(false);
              }}
            >
              {GROUP_LABELS[group]}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <span className="local-badge">● Körs lokalt</span>
          <p>Menyerna stannar på din dator.</p>
          <span className="version">VERSION 0.2 · TESTVERSION</span>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <span>
            Planens Restaurang /{" "}
            {tab === "settings" ? "Inställningar" : GROUP_LABELS[tab]}
          </span>
          <div className="topbar-actions">
            <button
              aria-label="Inställningar"
              onClick={() => setTab("settings")}
            >
              ⚙
            </button>
            <a
              className="button"
              href="/screen"
              target="_blank"
              rel="noreferrer"
            >
              Öppna skärmvy ↗
            </a>
          </div>
        </header>
        <main className="main-content">
          <div className="page-heading">
            <div>
              <h1>
                {tab === "settings" ? "Inställningar" : GROUP_LABELS[tab]}
              </h1>
              <p>
                {tab === "tips"
                  ? "Samma tipsmeny varje dag. Redigera och publicera när den ändras."
                  : tab === "weekly"
                    ? "Planera veckans erbjudanden med dagar, tider och datumintervall."
                    : tab === "lunch"
                      ? "Olika luncher, rätt dag och tid."
                      : "Bakgrund, informationsrad och säkerhetskopior."}
              </p>
            </div>
            {tab !== "settings" && tab !== "tips" ? (
              <div className="actions">
                {tab === "lunch" ? (
                  <button onClick={() => setShowSchedule((x) => !x)}>
                    {showSchedule ? "Visa menyer" : "Veckoschema"}
                  </button>
                ) : null}
                <button className="primary" onClick={create}>
                  ＋ {tab === "lunch" ? "Ny lunchmeny" : "Nytt veckotips"}
                </button>
              </div>
            ) : null}
          </div>
          {error ? (
            <div role="alert" className="notice error">
              {error} <button onClick={() => void load()}>Försök igen</button>
            </div>
          ) : null}
          {message ? (
            <div role="status" className="notice success">
              {message}
            </div>
          ) : null}
          {tab !== "settings" ? (
            <>
              <div className="status-grid">
                {GROUPS.map((group) => (
                  <section className="status-card" key={group}>
                    <span className="status-label">
                      {GROUP_LABELS[group]} · VISAS NU
                    </span>
                    <h2>
                      {current.find((i) => i.menu.group === group)?.menu.name ||
                        "Ingen publicerad meny gäller nu"}
                    </h2>
                    <p>
                      {current.filter((i) => i.menu.group === group).length
                        ? `${current.filter((i) => i.menu.group === group).length} sida/sidor i detta fält`
                        : "Övriga fält fortsätter visas."}
                    </p>
                  </section>
                ))}
              </div>
              {showSchedule && tab === "lunch" ? (
                <section className="panel">
                  <h2>Publicerat veckoschema</h2>
                  <p className="help">
                    Lunchmenyer och Veckans tips har egna scheman. Tipsmenyn
                    ligger kvar varje dag.
                  </p>
                  <div className="week-grid">
                    {DAYS.map((day, i) => (
                      <div className="week-day" key={day}>
                        <h3>{day}</h3>
                        {published
                          .filter(
                            (m) =>
                              m.group !== "tips" &&
                              m.status === "active" &&
                              m.days.includes(i),
                          )
                          .sort((a, b) =>
                            a.startTime.localeCompare(b.startTime),
                          )
                          .map((m) => (
                            <button
                              className="schedule-slot"
                              key={m.id}
                              onClick={() =>
                                setEditing(entries.find((e) => e.id === m.id)!)
                              }
                            >
                              <strong>{m.name}</strong>
                              <span>{scheduleText(m)}</span>
                            </button>
                          ))}
                      </div>
                    ))}
                  </div>
                  <label>
                    Förhandsgranska datum och tid (Sverige)
                    <input
                      type="datetime-local"
                      value={previewTime}
                      onChange={(e) => setPreviewTime(e.target.value)}
                    />
                  </label>
                  {previewDate ? (
                    <FitCanvas>
                      <MenuBoard
                        items={playlist(published, previewDate)}
                        settings={settings}
                      />
                    </FitCanvas>
                  ) : (
                    <p role="alert">
                      Den valda tiden finns inte i svensk lokal tid.
                    </p>
                  )}
                </section>
              ) : (
                <>
                  <div className="list-toolbar">
                    <label className="checkbox-label">
                      <input
                        type="checkbox"
                        checked={archived}
                        onChange={(e) => setArchived(e.target.checked)}
                      />{" "}
                      Visa arkiverade
                    </label>
                    <input
                      aria-label="Sök meny"
                      placeholder="Sök meny…"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                    />
                  </div>
                  <div className="menu-grid">
                    {filtered.map((e) => {
                      const changed =
                        e.published &&
                        JSON.stringify(e.draft) !== JSON.stringify(e.published);
                      return (
                        <article className="menu-card" key={e.id}>
                          <div className="card-body">
                            <span className="badge">
                              {changed
                                ? "Opublicerade ändringar"
                                : e.published
                                  ? "Publicerad"
                                  : "Utkast"}
                              {e.draft.status === "archived"
                                ? " · Arkiverat utkast"
                                : ""}
                            </span>
                            <h2>{e.draft.name}</h2>
                            <p className="menu-price">
                              {formatPrice(e.draft.price)}{" "}
                              <span>· {e.draft.dishes.length} rätter</span>
                            </p>
                            <p className="help">{scheduleText(e.draft)}</p>
                            <div className="card-actions">
                              <button
                                aria-label={`Redigera ${e.draft.name}`}
                                onClick={() => setEditing(e)}
                              >
                                Redigera meny →
                              </button>
                              {tab !== "tips" ? (
                                <button
                                  className="text-button"
                                  onClick={() => duplicate(e)}
                                >
                                  Duplicera
                                </button>
                              ) : null}
                              {tab === "lunch" ? (
                                <button
                                  className="text-button danger-button"
                                  aria-label={`Radera ${e.draft.name}`}
                                  disabled={busy}
                                  onClick={() => void removeLunch(e)}
                                >
                                  Radera
                                </button>
                              ) : null}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                  {loaded && !filtered.length ? (
                    <p className="empty-state">Inga menyer matchar ditt val.</p>
                  ) : null}
                </>
              )}
              <section className="panel overview-preview">
                <h2>Skärmen just nu</h2>
                <FitCanvas>
                  <MenuBoard items={current} settings={settings} />
                </FitCanvas>
              </section>
            </>
          ) : (
            <>
              <section className="panel">
                <h2>Bakgrundsfärg</h2>
                <p className="help">
                  En färg för hela skärmen. Textfärgen anpassas automatiskt för
                  kontrast.
                </p>
                <ColorPicker
                  value={settingsDraft.backgroundColor}
                  onChange={(backgroundColor) =>
                    setSettingsDraft((old) => ({ ...old, backgroundColor }))
                  }
                />
                <label>
                  Informationsrad
                  <input
                    value={settingsDraft.information}
                    maxLength={130}
                    onChange={(e) =>
                      setSettingsDraft((old) => ({
                        ...old,
                        information: e.target.value,
                      }))
                    }
                  />
                </label>
                <button
                  className="primary"
                  disabled={
                    busy ||
                    JSON.stringify(settings) === JSON.stringify(settingsDraft)
                  }
                  onClick={() => void saveSettings()}
                >
                  Spara inställningar
                </button>
              </section>
              <section className="panel">
                <h2>Säkerhetskopior</h2>
                <p>
                  Exporten innehåller menyer, utkast, publicerade versioner och
                  gemensamma inställningar.
                </p>
                <a className="button" href="/api/backup" download>
                  Hämta säkerhetskopia ↓
                </a>
                <hr />
                <label>
                  Återställ säkerhetskopia
                  <input
                    type="file"
                    accept=".json,application/json"
                    disabled={busy}
                    onChange={(e) => {
                      void restore(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                <p className="help">
                  Version 0.2 använder en ny testdatabas. Version 0.1 och dess
                  säkerhetskopior importeras inte.
                </p>
              </section>
              <section className="panel">
                <h2>Skärmvisning</h2>
                <p>
                  Stäng Windowsgenvägens kioskläge med <strong>Alt + F4</strong>
                  .
                </p>
                <p>Version 0.2.2 · Lokal visning utan internet.</p>
              </section>
            </>
          )}
        </main>
      </div>
      {editing ? (
        <Editor
          key={editing.id}
          entry={editing}
          entries={entries}
          settings={settings}
          onSettings={onSettings}
          onSaved={onSaved}
          onClose={() => setEditing(null)}
        />
      ) : null}
    </div>
  );
}
