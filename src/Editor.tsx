import { useCallback, useEffect, useRef, useState } from "react";
import {
  DAYS,
  paginate,
  publicationErrors,
  type Entry,
  type Menu,
} from "../shared/model";
import { api } from "./api";
import { FitCanvas, MenuCanvas } from "./MenuCanvas";
interface Props {
  entry: Entry;
  onClose: () => void;
  onSaved: (e: Entry) => void;
}
function LayoutCheck({
  menu,
  onChange,
}: {
  menu: Menu;
  onChange: (overflow: boolean) => void;
}) {
  const pages = paginate(menu);
  const values = useRef(new Map<number, boolean>());
  const set = (i: number, value: boolean) => {
    values.current.set(i, value);
    onChange(
      [...values.current.entries()].some(([key, v]) => key < pages.length && v),
    );
  };
  return (
    <div className="layout-measure" aria-hidden="true">
      {pages.map((dishes, i) => (
        <MenuCanvas
          key={i}
          menu={menu}
          dishes={dishes}
          page={i}
          pages={pages.length}
          onOverflow={(v) => set(i, v)}
        />
      ))}
    </div>
  );
}
export function Editor({ entry, onClose, onSaved }: Props) {
  const [menu, setMenu] = useState<Menu>(structuredClone(entry.draft));
  const [saved, setSaved] = useState(entry);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [page, setPage] = useState(0);
  const [overflow, setOverflow] = useState(false);
  const [mediaBad, setMediaBad] = useState(false);
  useEffect(() => {
    document.querySelector<HTMLElement>(".editor-shell button")?.focus();
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        if (
          JSON.stringify(menu) === JSON.stringify(saved.draft) ||
          confirm("Stäng utan att spara ändringarna?")
        )
          onClose();
      }
      if (e.key === "Tab") {
        const focusable = [
          ...document.querySelectorAll<HTMLElement>(
            ".editor-shell button:not([disabled]), .editor-shell input:not([disabled]), .editor-shell select, .editor-shell textarea, .editor-shell summary",
          ),
        ].filter((el) => el.getClientRects().length > 0);
        const first = focusable[0],
          last = focusable.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  }, [menu, saved, onClose]);
  const dirty = JSON.stringify(menu) !== JSON.stringify(saved.draft);
  const pages = paginate(menu);
  const errors = publicationErrors(menu);
  const setLayout = useCallback((v: boolean) => setOverflow(v), []);
  useEffect(() => {
    const guard = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [dirty]);
  const update = (patch: Partial<Menu>) => {
    setMenu((m) => ({ ...m, ...patch }));
    setNote("");
  };
  function close() {
    if (!dirty || confirm("Du har osparade ändringar. Stäng utan att spara?"))
      onClose();
  }
  async function save(publish = false) {
    setBusy(true);
    setError("");
    setNote("");
    try {
      let current = saved;
      if (dirty || saved.version === 0) {
        current = await api.save(menu, saved.version);
        setSaved(current);
        onSaved(current);
      }
      if (publish) {
        current = await api.publish(current.id, current.version);
        setSaved(current);
        onSaved(current);
        setNote(
          current.draft.status === "archived"
            ? "Arkiveringen är publicerad. Posten visas inte längre."
            : "Publicerat. Skärmen uppdateras inom några sekunder.",
        );
      } else
        setNote(
          "Utkastet är sparat. Skärmen visar fortfarande senast publicerat innehåll.",
        );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function upload(file?: File) {
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      setError("Filen får vara högst 50 MB.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const data = await api.upload(file);
      update({ media: data.name });
      setMediaBad(false);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function dishUpdate(id: string, patch: Partial<Menu["dishes"][number]>) {
    update({
      dishes: menu.dishes.map((d) => (d.id === id ? { ...d, ...patch } : d)),
    });
  }
  function move(i: number, delta: number) {
    const list = [...menu.dishes];
    [list[i], list[i + delta]] = [list[i + delta], list[i]];
    update({ dishes: list });
  }
  const canPublish = !errors.length && !overflow && !mediaBad;
  return (
    <div className="editor-overlay">
      <div
        className="editor-shell"
        role="dialog"
        aria-modal="true"
        aria-labelledby="editor-title"
      >
        <header className="editor-head">
          <div>
            <button className="text-button" onClick={close}>
              ← Alla menyer
            </button>
            <h1 id="editor-title">{menu.name}</h1>
            <span className="muted">
              {dirty
                ? "Osparade ändringar"
                : saved.published
                  ? "Publicerad meny · ändringar sparas som utkast"
                  : "Utkast · visas inte på skärmen"}
            </span>
          </div>
          <div className="actions">
            <button disabled={busy} onClick={() => void save()}>
              Spara utkast
            </button>
            <button
              className="primary"
              disabled={busy || !canPublish}
              onClick={() => void save(true)}
            >
              {busy
                ? "Arbetar…"
                : menu.status === "archived"
                  ? "Publicera arkivering"
                  : "Publicera"}
            </button>
          </div>
        </header>
        {error ? (
          <div className="notice error" role="alert">
            {error}
          </div>
        ) : null}
        {note ? (
          <div className="notice success" role="status">
            {note}
          </div>
        ) : null}
        <div className="editor-columns">
          <div className="editor-form">
            <section className="form-section">
              <span className="section-number">01 · INNEHÅLL</span>
              <div className="field-grid">
                <label>
                  Internt namn
                  <input
                    value={menu.name}
                    maxLength={80}
                    onChange={(e) => update({ name: e.target.value })}
                  />
                </label>
                <label>
                  Typ av visning
                  <select
                    aria-label="Typ av visning"
                    value={menu.kind}
                    onChange={(e) => {
                      update({
                        kind: e.target.value as Menu["kind"],
                        media: null,
                      });
                      setMediaBad(false);
                    }}
                  >
                    <option value="menu">Textmeny med bakgrund</option>
                    <option value="image">Bild / erbjudande</option>
                    <option value="video">MP4-film</option>
                  </select>
                </label>
              </div>
              <label>
                Rubrik på skärmen
                <input
                  value={menu.title}
                  maxLength={70}
                  onChange={(e) => update({ title: e.target.value })}
                />
              </label>
              <div className="upload-box">
                <div>
                  <strong>
                    {menu.kind === "menu"
                      ? "Bakgrundsbild"
                      : menu.kind === "image"
                        ? "Bild"
                        : "MP4-film"}
                  </strong>
                  <p>
                    {menu.media
                      ? "En fil är vald. Ladda upp en ny för att byta."
                      : menu.kind === "menu"
                        ? "Planens standardbakgrund används."
                        : "Välj en fil för den här visningen."}
                  </p>
                </div>
                <label className="button file-button">
                  {menu.media ? "Byt fil" : "Välj fil"}
                  <input
                    aria-label="Ladda upp media"
                    type="file"
                    disabled={busy}
                    accept={
                      menu.kind === "video"
                        ? "video/mp4"
                        : "image/png,image/jpeg,image/webp"
                    }
                    onChange={(e) => {
                      void upload(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </label>
                {menu.media ? (
                  <button
                    className="text-button"
                    onClick={() => {
                      update({ media: null });
                      setMediaBad(false);
                    }}
                  >
                    Ta bort vald fil
                  </button>
                ) : null}
              </div>
            </section>
            {menu.kind === "menu" ? (
              <section className="form-section">
                <div className="section-heading">
                  <span className="section-number">02 · RÄTTER</span>
                  <span className="muted">{menu.dishes.length} rätter</span>
                </div>
                {menu.dishes.map((d, i) => (
                  <div className="dish-editor" key={d.id}>
                    <div className="dish-editor-head">
                      <span>Rätt {i + 1}</span>
                      <div className="mini-actions">
                        <button
                          aria-label={`Flytta rätt ${i + 1} upp`}
                          disabled={i === 0}
                          onClick={() => move(i, -1)}
                        >
                          ↑
                        </button>
                        <button
                          aria-label={`Flytta rätt ${i + 1} ned`}
                          disabled={i === menu.dishes.length - 1}
                          onClick={() => move(i, 1)}
                        >
                          ↓
                        </button>
                        <button
                          aria-label={`Duplicera rätt ${i + 1}`}
                          onClick={() =>
                            update({
                              dishes: menu.dishes.flatMap((x, j) =>
                                j === i
                                  ? [x, { ...x, id: crypto.randomUUID() }]
                                  : [x],
                              ),
                            })
                          }
                        >
                          Kopiera
                        </button>
                        <button
                          className="danger-text"
                          aria-label={`Ta bort rätt ${i + 1}`}
                          onClick={() => {
                            if (confirm(`Ta bort rätt ${i + 1} ur utkastet?`))
                              update({
                                dishes: menu.dishes.filter(
                                  (x) => x.id !== d.id,
                                ),
                              });
                          }}
                        >
                          Ta bort
                        </button>
                      </div>
                    </div>
                    <div className="dish-fields">
                      <label>
                        Rättens namn
                        <input
                          value={d.name}
                          maxLength={80}
                          onChange={(e) =>
                            dishUpdate(d.id, { name: e.target.value })
                          }
                        />
                      </label>
                      <label>
                        Pris (kr)
                        <input
                          inputMode="decimal"
                          value={d.price}
                          placeholder="145"
                          onChange={(e) =>
                            dishUpdate(d.id, { price: e.target.value })
                          }
                        />
                      </label>
                    </div>
                    <label>
                      Info / ingredienser
                      <textarea
                        rows={2}
                        maxLength={180}
                        value={d.info}
                        onChange={(e) =>
                          dishUpdate(d.id, { info: e.target.value })
                        }
                      />
                    </label>
                  </div>
                ))}
                <button
                  className="add-dish"
                  disabled={menu.dishes.length >= 60}
                  onClick={() =>
                    update({
                      dishes: [
                        ...menu.dishes,
                        {
                          id: crypto.randomUUID(),
                          name: "",
                          info: "",
                          price: "",
                        },
                      ],
                    })
                  }
                >
                  ＋ Lägg till rätt
                </button>
              </section>
            ) : null}
            <section className="form-section">
              <span className="section-number">
                {menu.kind === "menu" ? "03" : "02"} · NÄR SKA DET VISAS?
              </span>
              <div className="field-grid">
                <label>
                  Status
                  <select
                    aria-label="Status"
                    value={menu.status}
                    onChange={(e) =>
                      update({ status: e.target.value as Menu["status"] })
                    }
                  >
                    <option value="active">Aktiv</option>
                    <option value="archived">Arkiverad</option>
                  </select>
                </label>
                <label>
                  Visning
                  <select
                    aria-label="Visning"
                    value={menu.mode}
                    onChange={(e) =>
                      update({ mode: e.target.value as Menu["mode"] })
                    }
                  >
                    <option value="scheduled">Schemalagd</option>
                    <option value="always">Alltid / grundvisning</option>
                  </select>
                </label>
              </div>
              {menu.mode === "scheduled" ? (
                <>
                  <div className="day-buttons">
                    {DAYS.map((d, i) => (
                      <button
                        key={d}
                        aria-pressed={menu.days.includes(i)}
                        className={menu.days.includes(i) ? "selected" : ""}
                        onClick={() =>
                          update({
                            days: menu.days.includes(i)
                              ? menu.days.filter((x) => x !== i)
                              : [...menu.days, i],
                          })
                        }
                      >
                        {d.slice(0, 3)}
                      </button>
                    ))}
                  </div>
                  <div className="field-grid">
                    <label>
                      Från klockan
                      <input
                        type="time"
                        value={menu.startTime}
                        onChange={(e) => update({ startTime: e.target.value })}
                      />
                    </label>
                    <label>
                      Till klockan
                      <input
                        type="time"
                        value={menu.endTime}
                        onChange={(e) => update({ endTime: e.target.value })}
                      />
                    </label>
                  </div>
                  {menu.startTime > menu.endTime ? (
                    <p className="help">
                      Visningen fortsätter efter midnatt. Vald veckodag är dagen
                      den börjar.
                    </p>
                  ) : null}
                </>
              ) : (
                <p className="help">
                  Visas när inget schemalagt innehåll gäller.
                </p>
              )}
              <details>
                <summary>Datumintervall och visningsordning</summary>
                <div className="field-grid">
                  <label>
                    Från datum (valfritt)
                    <input
                      type="date"
                      value={menu.startDate}
                      onChange={(e) => update({ startDate: e.target.value })}
                    />
                  </label>
                  <label>
                    Till datum (valfritt)
                    <input
                      type="date"
                      value={menu.endDate}
                      onChange={(e) => update({ endDate: e.target.value })}
                    />
                  </label>
                  <label>
                    Ordning
                    <input
                      type="number"
                      min={0}
                      max={9999}
                      value={menu.order}
                      onChange={(e) =>
                        update({ order: Number(e.target.value) })
                      }
                    />
                  </label>
                  <label>
                    Sekunder per bild / menysida
                    <input
                      type="number"
                      min={5}
                      max={300}
                      value={menu.duration}
                      onChange={(e) =>
                        update({ duration: Number(e.target.value) })
                      }
                    />
                  </label>
                </div>
              </details>
            </section>
          </div>
          <aside className="preview-panel">
            <div className="preview-sticky">
              <div className="section-heading">
                <span className="section-number">FÖRHANDSGRANSKNING</span>
                <span className="badge">16:9 · Full HD</span>
              </div>
              {menu.kind === "menu" ? (
                <>
                  <FitCanvas>
                    <MenuCanvas
                      menu={menu}
                      dishes={pages[Math.min(page, pages.length - 1)]}
                      page={Math.min(page, pages.length - 1)}
                      pages={pages.length}
                    />
                  </FitCanvas>
                  <div className="preview-controls">
                    <button
                      disabled={page === 0}
                      onClick={() => setPage((p) => p - 1)}
                    >
                      ←
                    </button>
                    <span>
                      Sida {Math.min(page, pages.length - 1) + 1} av{" "}
                      {pages.length}
                    </span>
                    <button
                      disabled={page >= pages.length - 1}
                      onClick={() => setPage((p) => p + 1)}
                    >
                      →
                    </button>
                  </div>
                  <LayoutCheck menu={menu} onChange={setLayout} />
                </>
              ) : menu.media ? (
                <div className="media-preview">
                  {menu.kind === "video" ? (
                    <video
                      src={"/media/" + menu.media}
                      controls
                      muted
                      onError={() => setMediaBad(true)}
                      onLoadedData={() => setMediaBad(false)}
                    />
                  ) : (
                    <img
                      src={"/media/" + menu.media}
                      alt="Förhandsgranskning"
                      onError={() => setMediaBad(true)}
                      onLoad={() => setMediaBad(false)}
                    />
                  )}
                </div>
              ) : (
                <div className="empty-preview">
                  Välj en {menu.kind === "video" ? "film" : "bild"} för att
                  förhandsgranska.
                </div>
              )}
              <p className="preview-caption">
                Text, typsnitt och placering följer den fasta layouten. Skärmen
                visar bara publicerat innehåll.
              </p>
              {errors.length || overflow || mediaBad ? (
                <div className="validation">
                  <strong>Innan du publicerar</strong>
                  <ul>
                    {errors.map((e, i) => (
                      <li key={i}>{e}</li>
                    ))}
                    {overflow ? (
                      <li>
                        Texten ryms inte. Korta rubriken eller texten i
                        rätterna.
                      </li>
                    ) : null}
                    {mediaBad ? (
                      <li>Filen kunde inte visas. Välj en annan fil.</li>
                    ) : null}
                  </ul>
                </div>
              ) : (
                <div className="ready">
                  <span>✓</span> Menyn är redo att publiceras
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
