import { useEffect, useRef, useState } from "react";
import type { PlaylistItem } from "../shared/model";
import { api } from "./api";
import { FitCanvas, MenuCanvas } from "./MenuCanvas";
export function Screen() {
  const [items, setItems] = useState<PlaylistItem[]>([]);
  const [index, setIndex] = useState(0);
  const [offline, setOffline] = useState(false);
  const signature = useRef("");
  const bad = useRef(new Set<string>());
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const data = await api.screen();
        if (!active) return;
        const sig = JSON.stringify(data.playlist);
        if (sig !== signature.current) {
          signature.current = sig;
          bad.current.clear();
          setFailed(false);
          setItems(data.playlist);
          setIndex(0);
        }
        setOffline(false);
      } catch {
        if (active) setOffline(true);
      }
    }
    void refresh();
    const t = setInterval(refresh, 5000);
    return () => {
      active = false;
      clearInterval(t);
    };
  }, []);
  const [cycle, setCycle] = useState(0);
  const item = items[index];
  function advance() {
    if (!items.length) return;
    for (let n = 1; n <= items.length; n++) {
      const next = (index + n) % items.length;
      if (!bad.current.has(items[next].menu.id)) {
        setIndex(next);
        setCycle((n) => n + 1);
        return;
      }
    }
    setFailed(true);
  }
  function mediaError() {
    if (item) bad.current.add(item.menu.id);
    advance();
  }
  useEffect(() => {
    if (!item || failed) return;
    const timer = setTimeout(
      advance,
      (item.menu.kind === "video" ? 300 : item.menu.duration) * 1000,
    );
    return () => clearTimeout(timer);
  }, [index, items, failed, cycle]);
  return (
    <main className="screen-root">
      {item && !failed ? (
        <div className="screen-fit">
          <FitCanvas>
            {item.menu.kind === "menu" ? (
              <MenuCanvas
                menu={item.menu}
                dishes={item.dishes}
                page={item.page}
                pages={item.pages}
              />
            ) : item.menu.kind === "image" ? (
              <img
                key={item.key + ":" + cycle}
                className="screen-media"
                src={"/media/" + item.menu.media}
                onError={mediaError}
                alt={item.menu.title || item.menu.name}
              />
            ) : (
              <video
                key={item.key + ":" + cycle}
                className="screen-media"
                src={"/media/" + item.menu.media}
                autoPlay
                muted
                playsInline
                onEnded={advance}
                onError={mediaError}
                onCanPlay={(e) => void e.currentTarget.play().catch(mediaError)}
              />
            )}
          </FitCanvas>
        </div>
      ) : (
        <div className="screen-welcome">
          <span>PLANENS</span>
          <h1>Välkommen till oss.</h1>
          <p>
            {failed
              ? "Menyn visas snart igen."
              : "Fråga oss gärna om dagens meny."}
          </p>
        </div>
      )}
      {offline ? (
        <span className="screen-offline">Lokal anslutning återställs…</span>
      ) : null}
    </main>
  );
}
