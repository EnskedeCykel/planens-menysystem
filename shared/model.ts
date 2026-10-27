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
export const GROUPS = ["lunch", "tips", "weekly"] as const;
export type Group = (typeof GROUPS)[number];
export const GROUP_LABELS: Record<Group, string> = {
  lunch: "Lunchmenyer",
  tips: "Tipsmeny",
  weekly: "Veckans tips",
};
export const HEADINGS: Record<Group, string> = {
  lunch: "Dagens lunch",
  tips: "Tipsmeny",
  weekly: "Veckans tips",
};
export const COLORS = [
  "#292D30",
  "#F6F1E4",
  "#687C6C",
  "#18283E",
  "#791C35",
  "#FFFFFF",
];
export const settingsSchema = z.object({
  backgroundColor: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  information: z.string().trim().max(130),
});
export type Settings = z.infer<typeof settingsSchema>;
export const DEFAULT_SETTINGS: Settings = {
  backgroundColor: COLORS[0],
  information: "Lunch mån–fre 09–15 · Dryck, sallad, bröd och kaffe ingår",
};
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
    group: z.enum(GROUPS),
    price: z.string().max(12),
    status: z.enum(["active", "archived"]),
    days: z.array(z.number().int().min(0).max(6)).max(7),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
    startDate: date,
    endDate: date,
    order: z.number().int().min(0).max(9999),
    duration: z.number().int().min(5).max(300),
    dishes: z
      .array(
        z.object({
          id: z.uuid(),
          name: z.string().max(80),
          info: z.string().max(180),
        }),
      )
      .max(60),
  })
  .superRefine((m, ctx) => {
    if (m.group !== "tips" && (!m.days.length || m.startTime === m.endTime))
      ctx.addIssue({
        code: "custom",
        message: "Välj minst en dag och olika start- och sluttider.",
      });
    if (
      m.group !== "tips" &&
      m.startDate &&
      m.endDate &&
      m.startDate > m.endDate
    )
      ctx.addIssue({
        code: "custom",
        message: "Slutdatum måste vara efter startdatum.",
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
export function newMenu(group: Group = "lunch"): Menu {
  return {
    id: crypto.randomUUID(),
    name: group === "lunch" ? "Ny lunchmeny" : GROUP_LABELS[group],
    group,
    price: group === "lunch" ? "149" : group === "tips" ? "159" : "189",
    status: "active",
    days: group === "weekly" ? [0, 1, 2, 3, 4, 5, 6] : [0, 1, 2, 3, 4],
    startTime: "09:00",
    endTime: "15:00",
    startDate: "",
    endDate: "",
    order: 10,
    duration: 15,
    dishes: [{ id: crypto.randomUUID(), name: "", info: "" }],
  };
}
export function dishUnits(d: Menu["dishes"][number], group: Group = "lunch") {
  const width = group === "lunch" ? 29 : group === "tips" ? 21 : 54;
  return (
    Math.max(1, Math.ceil(d.name.length / width)) * 1.25 +
    (d.info ? Math.ceil(d.info.length / (width + 10)) * 0.85 : 0) +
    0.65
  );
}
export function capacity(group: Group) {
  return group === "weekly" ? 4.7 : group === "lunch" ? 14 : 12;
}
export function paginate(menu: Menu): Menu["dishes"][] {
  const pages: Menu["dishes"][] = [];
  let page: Menu["dishes"] = [];
  let units = 0;
  for (const dish of menu.dishes) {
    const u = dishUnits(dish, menu.group);
    if (page.length && units + u > capacity(menu.group)) {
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
  if (!/^\d{1,6}([.,]\d{1,2})?$/.test(menu.price))
    errors.push("Ange menyns gemensamma pris, exempelvis 149.");
  if (!menu.dishes.length) errors.push("Lägg till minst en rätt.");
  menu.dishes.forEach((d, i) => {
    if (!d.name.trim()) errors.push(`Rätt ${i + 1}: ange ett namn.`);
    if (dishUnits(d, menu.group) > capacity(menu.group))
      errors.push(`Rätt ${i + 1}: texten är för lång för menyfältet.`);
  });
  return errors;
}
export function formatPrice(value: string) {
  const n = Number(value.replace(",", "."));
  return value && Number.isFinite(n)
    ? new Intl.NumberFormat("sv-SE", {
        minimumFractionDigits: n % 1 ? 2 : 0,
        maximumFractionDigits: 2,
      }).format(n) + ":-"
    : "—";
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
  if (menu.group === "tips") return true;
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
  return GROUPS.flatMap((group) =>
    menus
      .filter(
        (m) =>
          m.group === group && m.status === "active" && isScheduled(m, now),
      )
      .sort(
        (a, b) =>
          a.order - b.order ||
          a.name.localeCompare(b.name, "sv") ||
          a.id.localeCompare(b.id),
      )
      .flatMap((menu) => {
        const pages = paginate(menu);
        return pages.map((dishes, page) => ({
          menu,
          page,
          pages: pages.length,
          dishes,
          key: menu.id + ":" + page,
        }));
      }),
  );
}
