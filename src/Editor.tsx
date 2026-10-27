import { useEffect, useState, useCallback } from "react";
import {
  COLORS,
  DAYS,
  GROUP_LABELS,
  HEADINGS,
  paginate,
  playlist,
  publicationErrors,
  type Entry,
  type Menu,
  type Settings,
  type PlaylistItem,
} from "../shared/model";
import { api } from "./api";
import { FitCanvas, MenuBoard, MenuField } from "./MenuCanvas";
export function ColorPicker({
  value,
  onChange,
}: {
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="swatches" role="group" aria-label="Bakgrundsfärg">
      {COLORS.map((color, i) => (
        <button
          type="button"
          key={color}
          aria-label={
            ["Mörkgrå", "Gräddvit", "Grön", "Mörkblå", "Vinröd", "Vit"][i]
          }
          aria-pressed={value.toUpperCase() === color}
          style={{ backgroundColor: color }}
          onClick={() => onChange(color)}
        >
          {value.toUpperCase() === color ? <span>✓</span> : null}
        </button>
      ))}
    </div>
  );
}
function LayoutCheck({
  item,
  onMeasure,
}: {
  item: PlaylistItem;
  onMeasure: (key: string, overflow: boolean) => void;
}) {
  const report = useCallback(
    (overflow: boolean) => onMeasure(item.key, overflow),
    [item.key, onMeasure],
  );
  return (
    <div className="layout-check">
      <MenuField group={item.menu.group} item={item} onOverflow={report} />
    </div>
  );
}
export function Editor({
  entry,
  entries,
  settings,
  onSettings,
  onClose,
  onSaved,
}: {
  entry: Entry;
  entries: Entry[];
  settings: Settings;
  onSettings: (value: Settings) => void;
  onClose: () => void;
  onSaved: (entry: Entry) => void;
}) {
  const [menu, setMenu] = useState<Menu>(structuredClone(entry.draft));
  const [saved, setSaved] = useState(entry);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [color, setColor] = useState(settings.backgroundColor);
  const [measurement, setMeasurement] = useState<{
    signature: string;
    results: Record<string, boolean>;
  }>({ signature: "", results: {} });
  const dirty = JSON.stringify(menu) !== JSON.stringify(saved.draft);
  const colorsDirty = color !== settings.backgroundColor;
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty || colorsDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [dirty, colorsDirty]);
  const pages = paginate(menu);
  const checkSignature = JSON.stringify(menu);
  const checks = pages.map((dishes, page) => ({
    menu,
    dishes,
    page,
    pages: pages.length,
    key: menu.id + ":" + page,
  }));
  const report = useCallback(
    (key: string, overflow: boolean) =>
      setMeasurement((old) => {
        if (old.signature === checkSignature && old.results[key] === overflow)
          return old;
        return {
          signature: checkSignature,
          results: {
            ...(old.signature === checkSignature ? old.results : {}),
            [key]: overflow,
          },
        };
      }),
    [checkSignature],
  );
  const measured =
    measurement.signature === checkSignature ? measurement.results : {};
  const overflow = checks.some((i) => measured[i.key]);
  const pending = checks.some((i) => measured[i.key] === undefined);
  const errors = publicationErrors(menu);
  const otherItems = playlist(
    entries.flatMap((e) =>
      e.id !== menu.id && e.published ? [e.published] : [],
    ),
    new Date(),
  ).filter((i) => i.menu.group !== menu.group);
  const previewItems: PlaylistItem[] = [
    ...otherItems,
    ...pages.map((dishes, page) => ({
      menu,
      dishes,
      page,
      pages: pages.length,
      key: menu.id + ":" + page,
    })),
  ];
  function update<K extends keyof Menu>(key: K, value: Menu[K]) {
    setMenu((old) => ({ ...old, [key]: value }));
    setMessage("");
    setError("");
  }
  function dishChange(id: string, key: "name" | "info", value: string) {
    update(
      "dishes",
      menu.dishes.map((d) => (d.id === id ? { ...d, [key]: value } : d)),
    );
  }
  function move(i: number, delta: number) {
    const list = [...menu.dishes];
    [list[i], list[i + delta]] = [list[i + delta], list[i]];
    update("dishes", list);
  }
  async function save(publish = false) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      let next = saved;
      if (dirty || !saved.version) {
        next = await api.save(menu, saved.version);
        setSaved(next);
        onSaved(next);
      }
      if (publish) {
        next = await api.publish(next.id, next.version);
        setSaved(next);
        onSaved(next);
      }
      setMessage(
        publish
          ? "Publicerat. Skärmen uppdateras automatiskt."
          : "Utkastet är sparat.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function saveColor() {
    setBusy(true);
    setError("");
    try {
      onSettings(
        await api.saveSettings({ ...settings, backgroundColor: color }),
      );
      setMessage("Bakgrundsfärgen är sparad för hela skärmen.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  function close() {
    if (
      (dirty || colorsDirty) &&
      !confirm("Stäng utan att spara dina ändringar?")
    )
      return;
    onClose();
  }
  const number = menu.group === "tips" ? 1 : 2;
  return (
    <div className="editor-overlay">
      <div className="editor-shell">
        <header className="editor-head">
          <div>
            <button className="text-button" onClick={close}>
              ← {GROUP_LABELS[menu.group]}
            </button>
            <h1>{menu.name}</h1>
            <span className="badge">
              {dirty
                ? "Osparade ändringar"
                : saved.published &&
                    JSON.stringify(saved.draft) ===
                      JSON.stringify(saved.published)
                  ? "Publicerad"
                  : "Utkast"}
            </span>
          </div>
          <div className="actions">
            <button disabled={busy} onClick={() => void save()}>
              Spara utkast
            </button>
            <button
              className="primary"
              disabled={busy || pending || overflow || errors.length > 0}
              onClick={() => void save(true)}
            >
              Publicera
            </button>
          </div>
        </header>
        <div className="editor-columns">
          <div className="editor-form">
            {message ? (
              <div role="status" className="notice success">
                {message}
              </div>
            ) : null}
            {error ? (
              <div role="alert" className="notice error">
                {error}
              </div>
            ) : null}
            {menu.group !== "tips" ? (
              <section className="form-section">
                <h2>01. När ska det visas?</h2>
                <div className="day-chips">
                  {DAYS.map((d, i) => (
                    <button
                      type="button"
                      key={d}
                      aria-pressed={menu.days.includes(i)}
                      className={menu.days.includes(i) ? "selected" : ""}
                      onClick={() =>
                        update(
                          "days",
                          menu.days.includes(i)
                            ? menu.days.filter((x) => x !== i)
                            : [...menu.days, i],
                        )
                      }
                    >
                      {d.slice(0, 3)}
                    </button>
                  ))}
                </div>
                <div className="field-grid">
                  <label>
                    Från
                    <input
                      type="time"
                      value={menu.startTime}
                      onChange={(e) => update("startTime", e.target.value)}
                    />
                  </label>
                  <label>
                    Till
                    <input
                      type="time"
                      value={menu.endTime}
                      onChange={(e) => update("endTime", e.target.value)}
                    />
                  </label>
                  <label>
                    Startdatum (valfritt)
                    <input
                      type="date"
                      value={menu.startDate}
                      onChange={(e) => update("startDate", e.target.value)}
                    />
                  </label>
                  <label>
                    Slutdatum (valfritt)
                    <input
                      type="date"
                      value={menu.endDate}
                      onChange={(e) => update("endDate", e.target.value)}
                    />
                  </label>
                </div>
                <p className="help">
                  Svensk lokal tid. Slutdatum ingår. Pass över midnatt hör till
                  startdagen.
                </p>
              </section>
            ) : null}
            <section className="form-section">
              <h2>0{number}. Meny och rätter</h2>
              <div className="field-grid">
                <label>
                  Internt namn
                  <input
                    value={menu.name}
                    maxLength={80}
                    onChange={(e) => update("name", e.target.value)}
                  />
                </label>
                <label>
                  Gemensamt pris (kr)
                  <input
                    inputMode="decimal"
                    value={menu.price}
                    maxLength={12}
                    onChange={(e) => update("price", e.target.value)}
                  />
                </label>
              </div>
              <p className="help">
                Priset visas enbart efter rubriken {HEADINGS[menu.group]}.{" "}
                {menu.group === "tips" ? "Tipsmenyn är samma varje dag." : ""}
              </p>
              {menu.dishes.map((dish, i) => (
                <div className="dish-editor" key={dish.id}>
                  <div className="dish-fields">
                    <label>
                      Rättens namn
                      <input
                        value={dish.name}
                        maxLength={80}
                        onChange={(e) =>
                          dishChange(dish.id, "name", e.target.value)
                        }
                      />
                    </label>
                    <label>
                      Info
                      <textarea
                        aria-label="Info"
                        rows={2}
                        value={dish.info}
                        maxLength={180}
                        onChange={(e) =>
                          dishChange(dish.id, "info", e.target.value)
                        }
                      />
                    </label>
                  </div>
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
                      onClick={() =>
                        update("dishes", [
                          ...menu.dishes.slice(0, i + 1),
                          { ...dish, id: crypto.randomUUID() },
                          ...menu.dishes.slice(i + 1),
                        ])
                      }
                      disabled={menu.dishes.length >= 60}
                    >
                      Duplicera
                    </button>
                    <button
                      onClick={() =>
                        update(
                          "dishes",
                          menu.dishes.filter((d) => d.id !== dish.id),
                        )
                      }
                    >
                      Ta bort
                    </button>
                  </div>
                </div>
              ))}
              <button
                disabled={menu.dishes.length >= 60}
                onClick={() =>
                  update("dishes", [
                    ...menu.dishes,
                    { id: crypto.randomUUID(), name: "", info: "" },
                  ])
                }
              >
                ＋ Lägg till rätt
              </button>
            </section>
            <section className="form-section">
              <h2>0{number + 1}. Bakgrundsfärg</h2>
              <p className="help">
                Gäller hela skärmen. Sparas separat från menyn.
              </p>
              <ColorPicker value={color} onChange={setColor} />
              <button
                disabled={busy || !colorsDirty}
                onClick={() => void saveColor()}
              >
                Spara bakgrundsfärg
              </button>
            </section>
            <section className="form-section">
              <h2>0{number + 2}. Övrigt</h2>
              <label>
                Status
                <select
                  aria-label="Status"
                  value={menu.status}
                  onChange={(e) =>
                    update("status", e.target.value as Menu["status"])
                  }
                >
                  <option value="active">Aktiv</option>
                  <option value="archived">Arkiverad</option>
                </select>
              </label>
              {menu.group !== "tips" ? (
                <label>
                  Ordning vid överlapp
                  <input
                    type="number"
                    min={0}
                    max={9999}
                    value={menu.order}
                    onChange={(e) => update("order", Number(e.target.value))}
                  />
                </label>
              ) : null}
              <label>
                Visningstid per sida (sekunder)
                <input
                  type="number"
                  min={5}
                  max={300}
                  value={menu.duration}
                  onChange={(e) => update("duration", Number(e.target.value))}
                />
              </label>
              <p className="help">
                Arkivering börjar gälla på skärmen när du publicerar.
              </p>
            </section>
            {errors.length ? (
              <div className="notice">
                {errors.map((error, i) => (
                  <p key={i}>{error}</p>
                ))}
              </div>
            ) : null}
            {overflow ? (
              <div role="alert" className="notice error">
                Texten ryms inte i menyfältet. Korta texten innan publicering.
              </div>
            ) : null}
          </div>
          <aside className="preview-panel">
            <h2>Förhandsgranskning</h2>
            <FitCanvas>
              <MenuBoard
                items={previewItems}
                settings={{ ...settings, backgroundColor: color }}
              />
            </FitCanvas>
            <p className="help">
              Tre fasta fält · 16:9. Menyn du redigerar visas här oavsett
              schema. Övriga fält visar publicerat innehåll för aktuell tid.
            </p>
            {pages.length > 1 ? (
              <p className="notice">
                {pages.length} sidor växlar inom detta menyfält.
              </p>
            ) : null}
            <a
              className="button"
              href="/screen"
              target="_blank"
              rel="noreferrer"
            >
              Visa meny på skärm ↗
            </a>
            <p className="help">
              Windowsgenvägens skärmläge stängs med Alt + F4.
            </p>
          </aside>
        </div>
        <div className="layout-checks" aria-hidden="true">
          {checks.map((item) => (
            <LayoutCheck key={item.key} item={item} onMeasure={report} />
          ))}
        </div>
      </div>
    </div>
  );
}
