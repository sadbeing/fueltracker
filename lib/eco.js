// Fuel economy from odometer readings + fills. Pure, so server and browser share it.
// Tracking starts at a vehicle's first reading. A reading's date means "end of that day".
// Self-check: `node lib/eco.js`

const DAY = 864e5;
const t = (d) => Date.parse(d + "T00:00:00Z");
export const addDays = (d, n) => new Date(t(d) + n * DAY).toISOString().slice(0, 10);
export const monthEnd = (m) => addDays(new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)).toISOString().slice(0, 10), -1);

// readings: [{d, odo}] for ONE vehicle. Returns odometer at the end of day d, or null outside the tracked span.
export function odoAt(readings, d) {
  const r = [...readings].sort((a, b) => (a.d < b.d ? -1 : a.d > b.d ? 1 : a.odo - b.odo));
  if (!r.length || d < r[0].d || d > r[r.length - 1].d) return null;
  let lo = null, hi = null;
  for (const x of r) { if (x.d <= d) lo = x; else { hi = x; break; } }
  if (lo.d === d || !hi) return lo.odo;
  return lo.odo + ((hi.odo - lo.odo) * (t(d) - t(lo.d))) / (t(hi.d) - t(lo.d));
}

// Economy over the days from..to (inclusive) for one vehicle. null if nothing is tracked in that span.
// cap = tank size in litres. If both end readings recorded how full the tank was, the fuel left in the tank is accounted for.
export function span(readings, fills, from, to, cap = 0) {
  if (!readings.length) return null;
  const first = readings.reduce((m, x) => (x.d < m ? x.d : m), readings[0].d);
  const last = readings.reduce((m, x) => (x.d > m ? x.d : m), readings[0].d);
  const f = from <= first ? addDays(first, 1) : from, e = to > last ? last : to;
  if (e < f) return null;
  const a = odoAt(readings, addDays(f, -1)), b = odoAt(readings, e);
  if (a == null || b == null || b <= a) return null;
  let litres = fills.filter((x) => x.d >= f && x.d <= e).reduce((s, x) => s + x.litres, 0);
  const lvl = (d) => readings.filter((x) => x.d === d && x.level != null).map((x) => x.level).pop();
  const l0 = lvl(addDays(f, -1)), l1 = lvl(e);
  const adj = cap > 0 && l0 != null && l1 != null;
  if (adj) litres += (l0 - l1) * cap; // fuel burnt = added + (tank at start - tank at end)
  return { km: b - a, litres, kmpl: litres > 0 ? (b - a) / litres : null, from: f, to: e, adj };
}

// One entry per mileage update: km since the previous reading / litres filled since then (by time, so same-day entries work).
const at = (x) => x.at || x.d + "T12:00:00.000Z";
export function updates(readings, fills, cap = 0) {
  const r = [...readings].sort((a, b) => (at(a) < at(b) ? -1 : at(a) > at(b) ? 1 : a.odo - b.odo));
  const out = [];
  for (let i = 1; i < r.length; i++) {
    const p = r[i - 1], c = r[i], km = c.odo - p.odo;
    if (km <= 0) continue;
    let litres = fills.filter((x) => at(x) > at(p) && at(x) <= at(c)).reduce((s, x) => s + x.litres, 0);
    const adj = cap > 0 && p.level != null && c.level != null;
    if (adj) litres += (p.level - c.level) * cap;
    if (litres > 0) out.push({ d: c.d, from: p.d, to: c.d, km, litres, kmpl: km / litres, adj });
  }
  return out;
}

// Presets for the picker. Each returns [from, to] or null.
export function period(key, today, readings, fills, cap = 0) {
  if (key === "this") return [today.slice(0, 7) + "-01", today];
  if (key === "prev") { const m = addDays(today.slice(0, 7) + "-01", -1).slice(0, 7); return [m + "-01", monthEnd(m)]; }
  if (key === "90") return [addDays(today, -89), today];
  if (key === "all") return readings.length ? [readings.reduce((m, x) => (x.d < m ? x.d : m), readings[0].d), today] : null;
  return null;
}

// Replace each month's km / km-per-litre / Rs-per-km with odometer-based numbers (km only where tracked).
const capOf = (v) => (v ? v.tank || (v.kind === "bike" ? 12 : 40) : 0);
export function monthEco(rows, vehicles, readings, fills, today) {
  return rows.map((r) => {
    let km = 0, l = 0, sp = 0;
    const byVeh = r.byVeh.map((bv) => {
      const rd = readings.filter((x) => x.vehicle_id === bv.id), fl = fills.filter((x) => x.vehicle_id === bv.id);
      const to = monthEnd(r.m) > today ? today : monthEnd(r.m);
      const s = span(rd, fl, r.m + "-01", to, capOf(vehicles.find((v) => v.id === bv.id)));
      if (!s) return { ...bv, km: 0, kmpl: null };
      if (s.kmpl) { km += s.km; l += s.litres; sp += fl.filter((x) => x.d >= s.from && x.d <= s.to).reduce((a, x) => a + x.litres * x.price, 0); }
      return { ...bv, km: s.km, kmpl: s.kmpl };
    });
    return { ...r, byVeh, km: byVeh.reduce((a, x) => a + x.km, 0), kmpl: l ? km / l : null, rskm: km ? sp / km : null };
  });
}

if (globalThis.process?.argv?.[1]?.endsWith("eco.js")) {
  const assert = (await import("node:assert")).strict;
  const rd = [{ d: "2026-11-01", odo: 1000 }, { d: "2026-11-21", odo: 1400 }, { d: "2026-12-01", odo: 1500 }];
  const fl = [{ d: "2026-10-30", litres: 99 }, { d: "2026-11-10", litres: 20 }, { d: "2026-11-21", litres: 10 }, { d: "2026-12-01", litres: 10 }];
  assert.equal(odoAt(rd, "2026-10-31"), null);                       // before tracking
  assert.equal(odoAt(rd, "2026-11-11"), 1200);                       // interpolated
  assert.equal(span(rd, fl, "2026-11-01", "2026-11-30").litres, 30);  // 10-30 fill is before tracking, excluded
  assert.equal(span(rd, fl, "2026-11-01", "2026-11-30").km, 490);
  assert.equal(span(rd, fl, "2026-11-01", "2026-11-30").kmpl, 490 / 30);
  assert.equal(updates(rd, fl).length, 2);
  assert.equal(updates(rd, fl)[1].kmpl, 10);               // 100 km on 10 L since the previous update
  const sd = [{ d: "2026-12-05", at: "2026-12-05T10:00:00Z", odo: 50000 }, { d: "2026-12-05", at: "2026-12-05T12:00:00Z", odo: 50300 }];
  assert.equal(updates(sd, [{ d: "2026-12-05", at: "2026-12-05T11:00:00Z", litres: 30 }])[0].kmpl, 10); // same-day readings
  assert.equal(span([], fl, "2026-11-01", "2026-11-30"), null);
  const lv = [{ d: "2026-11-01", odo: 1000, level: 1 }, { d: "2026-11-11", odo: 1300, level: 0.5 }];
  const f2 = [{ d: "2026-11-05", litres: 10 }];
  assert.equal(span(lv, f2, "2026-11-02", "2026-11-11", 40).litres, 30); // 10 added + (full 40 L - half 20 L) left the tank
  assert.equal(span(lv, f2, "2026-11-02", "2026-11-11", 40).kmpl, 10);
  console.log("eco ok");
}
