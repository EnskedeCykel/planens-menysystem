import type { Entry, Menu, PlaylistItem, Settings } from "../shared/model";
export async function request<T>(
  url: string,
  options: RequestInit = {},
): Promise<T> {
  const res = await fetch(url, options);
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "Kunde inte kontakta programmet.");
  return data;
}
export const api = {
  settings: () => request<Settings>("/api/settings"),
  saveSettings: (settings: Settings) =>
    request<Settings>("/api/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    }),
  entries: () => request<Entry[]>("/api/entries"),
  removeLunch: (id: string, version: number) =>
    request<{ ok: boolean }>("/api/entries", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, version }),
    }),
  save: (menu: Menu, version: number) =>
    request<Entry>("/api/entries", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ menu, version }),
    }),
  publish: (id: string, version: number) =>
    request<Entry>("/api/publish", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, version }),
    }),
  upload: (file: File) =>
    request<{ name: string }>("/api/media", {
      method: "POST",
      headers: { "Content-Type": file.type },
      body: file,
    }),
  screen: () =>
    request<{ now: string; playlist: PlaylistItem[]; settings: Settings }>(
      "/api/screen",
    ),
  restore: (file: File) =>
    request<{ ok: boolean }>("/api/restore", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: file,
    }),
};
