import { useEffect, useState } from "react";
import {
  DEFAULT_SETTINGS,
  type PlaylistItem,
  type Settings,
} from "../shared/model";
import { api } from "./api";
import { FitCanvas, MenuBoard } from "./MenuCanvas";
export function Screen() {
  const [items, setItems] = useState<PlaylistItem[]>([]);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    let active = true;
    let busy = false;
    async function refresh() {
      if (busy) return;
      busy = true;
      try {
        const data = await api.screen();
        if (active) {
          setItems(data.playlist);
          setSettings(data.settings);
          setOffline(false);
        }
      } catch {
        if (active) setOffline(true);
      } finally {
        busy = false;
      }
    }
    void refresh();
    const timer = setInterval(refresh, 1000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  return (
    <main className="screen-root">
      <div className="screen-fit">
        <FitCanvas>
          <MenuBoard items={items} settings={settings} />
        </FitCanvas>
      </div>
      {offline ? (
        <span className="screen-offline">Lokal anslutning återställs…</span>
      ) : null}
    </main>
  );
}
