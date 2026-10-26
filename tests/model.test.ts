import test from "node:test";
import assert from "node:assert/strict";
import {
  newMenu,
  playlist,
  publicationErrors,
  isScheduled,
  paginate,
  stockholm,
} from "../shared/model.ts";
const monday = "2026-10-26T"; // Stockholm UTC+1.
function menu() {
  return {
    ...newMenu(),
    dishes: [
      {
        id: crypto.randomUUID(),
        name: "Fisk",
        info: "Med potatis",
        price: "145",
      },
    ],
  };
}
test("schemat byter exakt vid lunchens slut, inte efter filmen", () => {
  const lunch = { ...menu(), days: [0], startTime: "10:30", endTime: "15:00" };
  const fallback = {
    ...menu(),
    id: crypto.randomUUID(),
    mode: "always" as const,
  };
  assert.equal(
    playlist([lunch, fallback], new Date(monday + "13:59:59Z"))[0].menu.id,
    lunch.id,
  );
  assert.equal(
    playlist([lunch, fallback], new Date(monday + "14:00:00Z"))[0].menu.id,
    fallback.id,
  );
});
test("arkiverade poster visas aldrig och överlapp sorteras", () => {
  const a = { ...menu(), mode: "always" as const, order: 20 },
    b = { ...menu(), mode: "always" as const, order: 1 };
  assert.deepEqual(
    playlist(
      [a, b, { ...menu(), mode: "always", status: "archived" }],
      new Date(),
    ).map((x) => x.menu.id),
    [b.id, a.id],
  );
});
test("nattpass tillhör startdagen, även vid slutdatum", () => {
  const m = {
    ...menu(),
    days: [0],
    startTime: "22:00",
    endTime: "02:00",
    startDate: "2026-10-26",
    endDate: "2026-10-26",
  };
  assert.equal(isScheduled(m, new Date("2026-10-26T23:30:00Z")), true);
  assert.equal(isScheduled(m, new Date("2026-10-27T01:00:00Z")), false);
  assert.equal(isScheduled(m, new Date("2026-10-27T23:30:00Z")), false);
});
test("svensk tid fungerar vid sommartidens början och slut", () => {
  assert.equal(stockholm(new Date("2026-03-29T01:30:00Z")).time, "03:30");
  assert.equal(stockholm(new Date("2026-10-25T01:30:00Z")).time, "02:30");
});
test("datumintervall gäller även grundvisning", () => {
  const m = { ...menu(), mode: "always" as const, startDate: "2026-10-27" };
  assert.equal(playlist([m], new Date(monday + "12:00:00Z")).length, 0);
});
test("publicering kräver namn och pris men tillåter svensk decimal", () => {
  const m = menu();
  assert.deepEqual(publicationErrors(m), []);
  m.dishes[0].price = "145,50";
  assert.deepEqual(publicationErrors(m), []);
  m.dishes[0].price = "";
  assert.ok(publicationErrors(m).length);
});
test("sidindelning behåller alla rätter hela och i ordning", () => {
  const m = menu();
  m.dishes = Array.from({ length: 22 }, (_, i) => ({
    id: crypto.randomUUID(),
    name: "Maträtt " + i,
    info: "Ingredienser och tillbehör",
    price: "145",
  }));
  const pages = paginate(m);
  assert.ok(pages.length > 1);
  assert.deepEqual(pages.flat(), m.dishes);
  assert.ok(pages.every((p) => p.length > 0));
});
