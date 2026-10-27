import test from "node:test";
import assert from "node:assert/strict";
import {
  newMenu,
  playlist,
  publicationErrors,
  isScheduled,
  paginate,
  stockholm,
  formatPrice,
  type Group,
} from "../shared/model.ts";
function menu(group: Group = "lunch") {
  return {
    ...newMenu(group),
    dishes: [{ id: crypto.randomUUID(), name: "Fisk", info: "Med potatis" }],
  };
}
test("tre fält väljs oberoende: lunchens slut lämnar tips och veckotips kvar", () => {
  const lunch = { ...menu(), days: [0] },
    tips = menu("tips"),
    weekly = { ...menu("weekly"), startTime: "08:00", endTime: "23:00" };
  assert.deepEqual(
    playlist([lunch, tips, weekly], new Date("2026-10-26T13:59:59Z")).map(
      (x) => x.menu.group,
    ),
    ["lunch", "tips", "weekly"],
  );
  assert.deepEqual(
    playlist([lunch, tips, weekly], new Date("2026-10-26T14:00:00Z")).map(
      (x) => x.menu.group,
    ),
    ["tips", "weekly"],
  );
});
test("tipsmenyn ignorerar dagar, tider och datum men respekterar arkivering", () => {
  const tips = {
    ...menu("tips"),
    days: [],
    startTime: "00:00",
    endTime: "00:00",
    startDate: "2030-01-01",
    endDate: "2020-01-01",
  };
  assert.equal(playlist([tips], new Date()).length, 1);
  assert.equal(
    playlist([{ ...tips, status: "archived" }], new Date()).length,
    0,
  );
  assert.deepEqual(publicationErrors(tips), []);
});
test("överlapp roterar i ordning inom samma fält", () => {
  const a = { ...menu(), order: 20 },
    b = { ...menu(), order: 1 },
    tips = menu("tips");
  assert.deepEqual(
    playlist([a, tips, b], new Date("2026-10-26T11:00:00Z")).map(
      (x) => x.menu.id,
    ),
    [b.id, a.id, tips.id],
  );
});
test("veckotipsets datumintervall är inkluderande och oberoende av lunch", () => {
  const a = {
    ...menu("weekly"),
    startDate: "2026-10-26",
    endDate: "2026-11-01",
  };
  const b = {
    ...menu("weekly"),
    startDate: "2026-11-02",
    endDate: "2026-11-08",
  };
  assert.equal(
    playlist([a, b], new Date("2026-11-01T11:00:00Z"))[0].menu.id,
    a.id,
  );
  assert.equal(
    playlist([a, b], new Date("2026-11-02T11:00:00Z"))[0].menu.id,
    b.id,
  );
});
test("nattpass tillhör startdagen även vid slutdatum", () => {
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
test("svensk sommar- och vintertid", () => {
  assert.equal(stockholm(new Date("2026-03-29T01:30:00Z")).time, "03:30");
  assert.equal(stockholm(new Date("2026-10-25T01:30:00Z")).time, "02:30");
});
test("enbart gemensamt pris krävs och formateras i rubriken", () => {
  const m = menu();
  assert.deepEqual(publicationErrors(m), []);
  assert.equal(formatPrice(m.price), "149:-");
  m.price = "159,50";
  assert.deepEqual(publicationErrors(m), []);
  assert.equal(formatPrice(m.price), "159,50:-");
  m.price = "";
  assert.ok(publicationErrors(m).length);
});
for (const group of ["lunch", "tips", "weekly"] as const)
  test(`sidindelning bevarar rätter i ${group}`, () => {
    const m = menu(group);
    m.dishes = Array.from({ length: 22 }, (_, i) => ({
      id: crypto.randomUUID(),
      name: "Maträtt " + i,
      info: "Ingredienser och tillbehör",
    }));
    const pages = paginate(m);
    assert.ok(pages.length > 1);
    assert.deepEqual(pages.flat(), m.dishes);
    assert.ok(pages.every((p) => p.length));
  });

test("fem normallånga lunchrätter inklusive ingredienser ryms på en sida", () => {
  const m = menu();
  m.dishes = [
    [
      "Carbonada a la criolla",
      "Argentinsk köttgryta, grönsaker, minimajs och guacamole",
    ],
    [
      "Ångad kycklingbröstfilé",
      "Currysås, ris, grillad paprika, banan, ananas och rostad mandel",
    ],
    ["Pasta Bolognese", "Köttfärssås och parmesan"],
    ["Panerad fisk", "Remouladsås och kokt potatis"],
    ["Vegetarisk lasagne", "Tomatsås, grillade grönsaker och ost"],
  ].map(([name, info]) => ({ id: crypto.randomUUID(), name, info }));
  assert.equal(paginate(m).length, 1);
  assert.deepEqual(publicationErrors(m), []);
});

test("radbrytningar avvisas även på servern", () => {
  const m = menu();
  m.dishes[0].info = "Potatis\nSås";
  assert.ok(publicationErrors(m).length);
  m.dishes[0].info = "Potatis";
  m.dishes[0].name = "Fisk\rNy rad";
  assert.ok(publicationErrors(m).length);
});
