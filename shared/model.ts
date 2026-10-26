import { z } from "zod";
export const DAYS = [
  "Måndag",
  "Tisdag",
  "Onsdag",
  "Torsdag",
  "Fredag",
  "Lördag",
  "Söndag",
];
const mediaId = z
  .string()
  .regex(/^[a-f0-9-]{36}\.(png|jpg|webp|mp4)$/)
  .nullable();
const date = z
  .string()
  .refine(
    (v) =>
      !v ||
      (/^\d{4}-\d{2}-\d{2}$/.test(v) &&
        !Number.isNaN(Date.parse(v)) &&
        new Date(v).toISOString().slice(0, 10) === v),
    "Ogiltigt datum.",
  );
export const menuSchema = z
  .object({
    id: z.uuid(),
    name: z.string().trim().min(1, "Ange ett internt namn.").max(80),
    title: z.string().trim().max(70),
    kind: z.enum(["menu", "image", "video"]),
    status: z.enum(["active", "archived"]),
    mode: z.enum(["always", "scheduled"]),
    days: z.array(z.number().int().min(0).max(6)).max(7),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    startDate: date,
    endDate: date,
    media: mediaId,
    order: z.number().int().min(0).max(9999),
    duration: z.number().int().min(5).max(300),
    dishes: z
      .array(
        z.object({
          id: z.uuid(),
          name: z.string().max(80),
          info: z.string().max(180),
          price: z.string().max(12),
        }),
      )
      .max(60),
  })
  .superRefine((m, ctx) => {
    if (
      m.mode === "scheduled" &&
      (m.days.length === 0 || m.startTime === m.endTime)
    )
      ctx.addIssue({
        code: "custom",
        message: "Välj minst en dag och olika start- och sluttider.",
      });
    if (m.startDate && m.endDate && m.startDate > m.endDate)
      ctx.addIssue({
        code: "custom",
        message: "Slutdatum måste vara efter startdatum.",
      });
    if (m.kind === "video" && m.media && !m.media.endsWith(".mp4"))
      ctx.addIssue({ code: "custom", message: "Välj en MP4-film." });
    if (m.kind !== "video" && m.media?.endsWith(".mp4"))
      ctx.addIssue({
        code: "custom",
        message: "Välj en bild som bakgrund eller bildpost.",
      });
  });
export type Menu = z.infer<typeof menuSchema>;
export interface Entry {
  id: string;
  draft: Menu;
  published: Menu | null;
  version: number;
  updatedAt: string;
}
export interface PlaylistItem {
  menu: Menu;
  page: number;
  pages: number;
  dishes: Menu["dishes"];
  key: string;
}
export function newMenu(): Menu {
  return {
    id: crypto.randomUUID(),
    name: "Ny meny",
    title: "Dagens lunch",
    kind: "menu",
    status: "active",
    mode: "scheduled",
    days: [0, 1, 2, 3, 4],
    startTime: "10:30",
    endTime: "15:00",
    startDate: "",
    endDate: "",
    media: null,
    order: 10,
    duration: 15,
    dishes: [{ id: crypto.randomUUID(), name: "", info: "", price: "" }],
  };
}
// Fixed font sizes and conservative capacity keep whole dishes together.
export function dishUnits(d: Menu["dishes"][number]): number {
  return (
    Math.max(1, Math.ceil(d.name.length / 28)) * 1.25 +
    (d.info ? Math.ceil(d.info.length / 60) * 0.8 : 0) +
    0.7
  );
}
export function paginate(menu: Menu): Menu["dishes"][] {
  if (menu.kind !== "menu") return [[]];
  const pages: Menu["dishes"][] = [];
  let page: Menu["dishes"] = [];
  let units = 0;
  for (const dish of menu.dishes) {
    const u = dishUnits(dish);
    if (page.length && units + u > 14) {
      pages.push(page);
      page = [];
      units = 0;
    }
    page.push(dish);
    units += u;
  }
  if (page.length) pages.push(page);
  return pages.length ? pages : [[]];
}
export function publicationErrors(menu: Menu): string[] {
  const parsed = menuSchema.safeParse(menu);
  if (!parsed.success) return parsed.error.issues.map((i) => i.message);
  const errors: string[] = [];
  if (menu.kind === "menu") {
    if (!menu.title.trim()) errors.push("Ange en rubrik för menyn.");
    if (!menu.dishes.length) errors.push("Lägg till minst en rätt.");
    menu.dishes.forEach((d, i) => {
      if (!d.name.trim()) errors.push(`Rätt ${i + 1}: ange ett namn.`);
      if (!/^\d{1,6}([.,]\d{1,2})?$/.test(d.price))
        errors.push(
          `Rätt ${i + 1}: ange ett pris, exempelvis 145 eller 145,50.`,
        );
      if (dishUnits(d) > 14)
        errors.push(`Rätt ${i + 1}: texten är för lång för en sida.`);
    });
  } else if (!menu.media) errors.push("Ladda upp en bild eller film.");
  return errors;
}
export function formatPrice(value: string) {
  const n = Number(value.replace(",", "."));
  return Number.isFinite(n) && value
    ? new Intl.NumberFormat("sv-SE", {
        minimumFractionDigits: n % 1 ? 2 : 0,
        maximumFractionDigits: 2,
      }).format(n) + " kr"
    : "— kr";
}
const stockholmFormatter = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Europe/Stockholm",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export function stockholm(date: Date) {
  const parts = Object.fromEntries(
    stockholmFormatter.formatToParts(date).map((p) => [p.type, p.value]),
  );
  const day = `${parts.year}-${parts.month}-${parts.day}`;
  return {
    date: day,
    day: (new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7,
    time: `${parts.hour}:${parts.minute}`,
  };
}
export function isScheduled(menu: Menu, now: Date): boolean {
  const t = stockholm(now);
  let day = t.day;
  let date = t.date;
  const overnight = menu.startTime > menu.endTime;
  if (overnight && t.time < menu.endTime) {
    const d = new Date(date + "T12:00:00Z");
    d.setUTCDate(d.getUTCDate() - 1);
    date = d.toISOString().slice(0, 10);
    day = (day + 6) % 7;
  }
  const inTime = overnight
    ? t.time >= menu.startTime || t.time < menu.endTime
    : t.time >= menu.startTime && t.time < menu.endTime;
  return (
    menu.days.includes(day) &&
    inTime &&
    (!menu.startDate || date >= menu.startDate) &&
    (!menu.endDate || date <= menu.endDate)
  );
}
export function playlist(menus: Menu[], now: Date): PlaylistItem[] {
  const active = menus.filter((m) => m.status === "active");
  const scheduled = active.filter(
    (m) => m.mode === "scheduled" && isScheduled(m, now),
  );
  const eligible = (
    scheduled.length
      ? scheduled
      : active.filter(
          (m) =>
            m.mode === "always" &&
            (!m.startDate || stockholm(now).date >= m.startDate) &&
            (!m.endDate || stockholm(now).date <= m.endDate),
        )
  ).sort(
    (a, b) =>
      a.order - b.order ||
      a.name.localeCompare(b.name, "sv") ||
      a.id.localeCompare(b.id),
  );
  return eligible.flatMap((menu) => {
    const pages = paginate(menu);
    return pages.map((dishes, page) => ({
      menu,
      page,
      pages: pages.length,
      dishes,
      key: menu.id + ":" + page,
    }));
  });
}
