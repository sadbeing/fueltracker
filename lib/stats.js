// Pure logic: oil-change status and monthly summaries. Self-check: `node lib/stats.js`

// Due by km OR by months, whichever hits first (Pakistani mechanics say "5000 km ya 6 mahine").
export function oil(v, today) {
  const kmLeft = v.oil_last_km + v.oil_km - v.odo;
  let daysLeft = null;
  if (v.oil_last_date) {
    const d = new Date(v.oil_last_date + "T00:00:00Z");
    d.setUTCMonth(d.getUTCMonth() + v.oil_months);
    daysLeft = Math.round((d - new Date(today + "T00:00:00Z")) / 864e5);
  }
  const s =
    kmLeft <= 0 || (daysLeft !== null && daysLeft <= 0) ? "due"
    : kmLeft <= v.warn_km || (daysLeft !== null && daysLeft <= v.warn_days) ? "soon"
    : "ok";
  return { kmLeft: Math.round(kmLeft), daysLeft, s };
}

// One row per month: litres, spend, km, km/L, Rs/km, spend by payment method, per-vehicle split.
// km/L only counts vehicles that have both litres and km that month, so a missing entry can't skew it.
export function months(fills, kms, pays) {
  const name = Object.fromEntries(pays.map((p) => [p.id, p.name]));
  const M = {};
  const row = (m) => (M[m] ||= { m, litres: 0, spend: 0, km: 0, byPay: {}, byVeh: {} });
  const veh = (r, id) => (r.byVeh[id] ||= { id, litres: 0, spend: 0, km: 0 });
  for (const f of fills) {
    const r = row(f.d.slice(0, 7)), c = f.litres * f.price, v = veh(r, f.vehicle_id);
    r.litres += f.litres; r.spend += c; v.litres += f.litres; v.spend += c;
    const pn = name[f.pay_id] || "Other";
    r.byPay[pn] = (r.byPay[pn] || 0) + c;
  }
  for (const k of kms) { const r = row(k.m); r.km += k.km; veh(r, k.vehicle_id).km += k.km; }
  return Object.values(M).sort((a, b) => (a.m < b.m ? 1 : -1)).map((r) => {
    const both = Object.values(r.byVeh).filter((v) => v.km > 0 && v.litres > 0);
    const km = both.reduce((a, v) => a + v.km, 0), l = both.reduce((a, v) => a + v.litres, 0), s = both.reduce((a, v) => a + v.spend, 0);
    for (const v of Object.values(r.byVeh)) v.kmpl = v.km > 0 && v.litres > 0 ? v.km / v.litres : null;
    return { ...r, byVeh: Object.values(r.byVeh), kmpl: l ? km / l : null, rskm: km ? s / km : null };
  });
}

if (process.argv[1]?.endsWith("stats.js")) {
  const assert = (await import("node:assert")).strict;
  const v = { oil_last_km: 10000, oil_km: 5000, odo: 14600, oil_last_date: "2026-07-01", oil_months: 6, warn_km: 500, warn_days: 14 };
  assert.equal(oil(v, "2026-12-04").s, "soon"); // 400 km left
  assert.equal(oil({ ...v, odo: 15000 }, "2026-12-04").s, "due");
  assert.equal(oil({ ...v, odo: 11000, oil_last_date: "2026-05-01" }, "2026-12-04").s, "due"); // 6 months passed
  assert.equal(oil({ ...v, odo: 11000, oil_last_date: "2026-11-20" }, "2026-12-04").s, "ok");
  const m = months(
    [{ d: "2026-11-02", litres: 20, price: 300, pay_id: 1, vehicle_id: 1 }, { d: "2026-11-20", litres: 20, price: 310, pay_id: 2, vehicle_id: 1 }, { d: "2026-11-05", litres: 10, price: 300, pay_id: 1, vehicle_id: 2 }],
    [{ vehicle_id: 1, m: "2026-11", km: 600 }],
    [{ id: 1, name: "Cash" }, { id: 2, name: "Credit card" }]
  )[0];
  assert.equal(m.litres, 50); assert.equal(m.kmpl, 15); assert.equal(m.byPay.Cash, 9000);
  console.log("stats ok");
}
