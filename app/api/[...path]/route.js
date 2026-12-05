import bcrypt from "bcryptjs";
import * as webpush from "web-push";
import { q } from "@/lib/db";
import { setSession, clearSession, sessionId } from "@/lib/auth";
import { latestPrice, refreshPrice, today } from "@/lib/price";
import { oil, months } from "@/lib/stats";
import { monthEco } from "@/lib/eco";

const out = (d, status = 200) => Response.json(d, { status });
const bad = (msg, status = 400) => out({ error: msg }, status);
const num = (x) => (x !== "" && x != null && Number.isFinite(+x) && +x >= 0 ? +x : null);
const DATE = /^\d{4}-\d{2}-\d{2}$/, MONTH = /^\d{4}-\d{2}$/;
const DEFAULT_PAY = ["Cash", "Debit card", "Credit card", "Company card", "Online transfer"];
const prevMonth = (t) => { const d = new Date(t.slice(0, 7) + "-01T00:00:00Z"); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };

const vapid = process.env.VAPID_PUBLIC && process.env.VAPID_PRIVATE;
if (vapid) webpush.setVapidDetails(process.env.VAPID_SUBJECT || "mailto:admin@example.com", process.env.VAPID_PUBLIC, process.env.VAPID_PRIVATE);

async function push(uid, payload) {
  if (!vapid) return;
  for (const s of await q("select endpoint, sub from subs where user_id=$1", [uid])) {
    try { await webpush.sendNotification(JSON.parse(s.sub), JSON.stringify(payload)); }
    catch (e) { if ([404, 410].includes(e.statusCode)) await q("delete from subs where endpoint=$1", [s.endpoint]); }
  }
}

// Log an odometer reading. Returns an error message, or null when saved.
const atOf = (d) => (d === today() ? new Date().toISOString() : d + "T12:00:00.000Z"); // when it happened, so same-day entries keep their order
async function addReading(v, d, odo, level = null, at = atOf(d)) {
  const rs = await q("select d, odo from odo where vehicle_id=$1", [v.id]);
  const lo = rs.filter((r) => r.d < d).reduce((m, r) => Math.max(m, r.odo), -1);
  const hi = rs.filter((r) => r.d > d).reduce((m, r) => Math.min(m, r.odo), Infinity);
  if (odo < lo) return `That is lower than your earlier reading of ${Math.round(lo)} km.`;
  if (odo > hi) return `That is higher than your later reading of ${Math.round(hi)} km.`;
  await q("insert into odo(vehicle_id,d,odo,level,at) values($1,$2,$3,$4,$5)", [v.id, d, odo, level, at]);
  await syncOdo(v.id);
  return null;
}
const lvl = (x) => (x !== "" && x != null && +x >= 0 && +x <= 1 ? +x : null);
const syncOdo = (id) => q("update vehicles set odo=coalesce((select odo from odo where vehicle_id=$1 order by d desc, id desc limit 1), odo) where id=$1", [id]);

async function state(uid) {
  const t = today();
  const [user] = await q("select id, username, allow from users where id=$1", [uid]);
  const vs = await q("select * from vehicles where user_id=$1 order by id", [uid]);
  const pay = await q("select id, name from pay where user_id=$1 order by id", [uid]);
  const fills = await q("select *, coalesce(at, d||'T12:00:00.000Z') as at from fills where user_id=$1 order by d desc, id desc", [uid]);
  const readings = vs.length ? await q("select id, vehicle_id, d, odo, level, coalesce(at, d||'T12:00:00.000Z') as at from odo where vehicle_id = any($1::int[]) order by d desc, id desc", [vs.map((v) => v.id)]) : [];
  const price = await latestPrice();
  const vehicles = vs.map((v) => ({
    ...v, oilStatus: oil(v, t),
  }));
  return { user, vehicles, pay, price, today: t, fills: fills.slice(0, 400), readings, months: monthEco(months(fills, [], pay), vs, readings, fills, t), push: vapid ? process.env.VAPID_PUBLIC : null };
}

const owns = async (uid, id) => (await q("select id from vehicles where id=$1 and user_id=$2", [id, uid]))[0];

export async function GET(req, { params }) {
  const [a] = (await params).path;
  if (a === "cron") {
    if (req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return bad("no", 401);
    await refreshPrice();
    const t = today(), pm = prevMonth(t);
    for (const v of await q("select * from vehicles")) {
      const o = oil(v, t);
      if (o.s !== "ok" && v.last_push !== t) {
        const why = o.kmLeft <= 0 || (o.daysLeft ?? 1) <= 0 ? "Oil change is due" : `Oil change due in ${Math.max(o.kmLeft, 0)} km` + (o.daysLeft != null ? ` or ${o.daysLeft} days` : "");
        await push(v.user_id, { title: `${v.make} ${v.model}`, body: why, tag: "oil" + v.id });
        await q("update vehicles set last_push=$1 where id=$2", [t, v.id]);
      }
      if (t.endsWith("-01") && (v.added || "0").slice(0, 7) <= pm)
        await push(v.user_id, { title: `${v.make} ${v.model}`, body: "New month. Add your odometer reading to keep your km per litre up to date.", tag: "km" + v.id });
    }
    return out({ ok: true });
  }
  const uid = await sessionId();
  if (a === "state") return uid ? out(await state(uid)) : out({ user: null });
  return bad("not found", 404);
}

export async function POST(req, { params }) {
  const [a, b] = (await params).path;
  const body = await req.json().catch(() => ({}));

  if (a === "register" || a === "login") {
    const u = String(body.username || "").trim().toLowerCase(), p = String(body.password || "");
    if (a === "register") {
      if (!/^[a-z0-9_.]{3,20}$/.test(u)) return bad("Username: 3–20 letters, numbers, . or _");
      if (p.length < 6) return bad("Password needs at least 6 characters");
      const [row] = await q("insert into users(username, hash) values($1,$2) on conflict do nothing returning id", [u, await bcrypt.hash(p, 10)]);
      if (!row) return bad("That username is taken");
      for (const n of DEFAULT_PAY) await q("insert into pay(user_id, name) values($1,$2)", [row.id, n]);
      await setSession(row.id);
      return out({ ok: true });
    }
    // ponytail: no login rate limit; add one (e.g. Vercel Firewall rule or BotID) before public launch
    const [row] = await q("select id, hash from users where username=$1", [u]);
    if (!row || !(await bcrypt.compare(p, row.hash))) return bad("Wrong username or password", 401);
    await setSession(row.id);
    return out({ ok: true });
  }
  if (a === "logout") { await clearSession(); return out({ ok: true }); }

  const uid = await sessionId();
  if (!uid) return bad("Sign in first", 401);

  if (a === "vehicle") {
    const { kind, make, model, fuel } = body, odo = num(body.odo);
    if (!["car", "bike"].includes(kind) || !String(make || "").trim() || !String(model || "").trim() || !["petrol", "diesel"].includes(fuel)) return bad("Pick make, model and fuel");
    if (odo === null) return bad("Enter the current odometer (km)");
    const lastKm = num(body.oil_last_km) ?? odo;
    await q(
      "insert into vehicles(user_id,kind,make,model,year,fuel,odo,oil_km,oil_months,oil_last_km,oil_last_date,added,warn_km,warn_days,plate,tank) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)",
      [uid, kind, String(make).trim(), String(model).trim(), num(body.year), fuel, odo, num(body.oil_km) || (kind === "bike" ? 2000 : 5000), num(body.oil_months) || 6, lastKm, DATE.test(body.oil_last_date) ? body.oil_last_date : today(), today(), num(body.warn_km) ?? 500, num(body.warn_days) ?? 14, String(body.plate || "").trim().toUpperCase().slice(0, 12) || null, num(body.tank) || (kind === "bike" ? 12 : 40)]
    );
    return out({ ok: true });
  }
  if (a === "fill") {
    const v = await owns(uid, body.vehicle_id);
    if (!v) return bad("Pick a vehicle");
    const litres = num(body.litres);
    if (!litres) return bad("Enter litres");
    const [veh] = await q("select fuel from vehicles where id=$1", [v.id]);
    const t = today();
    const d = DATE.test(body.d) && body.d <= t ? body.d : t; // never in the future; default today
    // earlier date: use the price we stored on/before that day, else today's
    const [old] = d < t ? await q("select petrol, diesel from prices where d<=$1 order by d desc limit 1", [d]) : [];
    const pr = num(body.price) || old?.[veh.fuel] || (await latestPrice())?.[veh.fuel];
    if (!pr) return bad("Fuel price isn't available right now. Enter the price per litre.");
    const pay = (await q("select id from pay where id=$1 and user_id=$2", [body.pay_id, uid]))[0];
    const odo = body.odo === "" || body.odo == null ? null : num(body.odo);
    if (body.odo !== "" && body.odo != null && odo === null) return bad("Enter the odometer as a number");
    const at = atOf(d); // a fill and the reading entered with it share a moment: the fill counts toward that reading
    if (odo !== null) { const e = await addReading(v, d, odo, lvl(body.level), at); if (e) return bad(e); }
    const [nf] = await q("insert into fills(user_id,vehicle_id,d,litres,price,pay_id,at) values($1,$2,$3,$4,$5,$6,$7) returning id", [uid, v.id, d, litres, pr, pay?.id ?? null, at]);
    return out({ ok: true, id: nf.id });
  }
  if (a === "allow") {
    const n = num(body.litres);
    await q("update users set allow=$1 where id=$2", [n || null, uid]);
    return out({ ok: true });
  }
  if (a === "odo") {
    const v = await owns(uid, body.vehicle_id), odo = num(body.odo), t = today();
    if (!v || odo === null) return bad("Enter the odometer reading");
    const d = DATE.test(body.d) && body.d <= t ? body.d : t;
    const e = await addReading(v, d, odo, lvl(body.level));
    return e ? bad(e) : out({ ok: true });
  }
  if (a === "km") {
    const v = await owns(uid, body.vehicle_id), km = num(body.km);
    if (!v || km === null || !MONTH.test(body.m)) return bad("Enter km driven");
    const [old] = await q("select km from kms where vehicle_id=$1 and m=$2", [v.id, body.m]);
    await q("insert into kms values($1,$2,$3) on conflict(vehicle_id,m) do update set km=$3", [v.id, body.m, km]);
    await q("update vehicles set odo=odo+$1 where id=$2", [km - (old?.km || 0), v.id]);
    return out({ ok: true });
  }
  if (a === "pay") {
    const n = String(body.name || "").trim().slice(0, 30);
    if (!n) return bad("Enter a name");
    await q("insert into pay(user_id,name) values($1,$2)", [uid, n]);
    return out({ ok: true });
  }
  if (a === "oildone") {
    const v = await owns(uid, body.vehicle_id), odo = num(body.odo);
    if (!v || odo === null) return bad("Enter the odometer reading");
    await q("update vehicles set oil_last_km=$1, odo=$1, oil_last_date=$2, last_push=null where id=$3", [odo, today(), v.id]);
    return out({ ok: true });
  }
  if (a === "settings") {
    const v = await owns(uid, body.vehicle_id);
    if (!v) return bad("Not found", 404);
    const f = { oil_km: num(body.oil_km), oil_months: num(body.oil_months), warn_km: num(body.warn_km), warn_days: num(body.warn_days), odo: num(body.odo) };
    for (const [k, val] of Object.entries(f)) if (val !== null) await q(`update vehicles set ${k}=$1 where id=$2`, [val, v.id]); // keys are the fixed list above
    return out({ ok: true });
  }
  if (a === "sub") {
    if (!body.sub?.endpoint) return bad("Bad subscription");
    await q("insert into subs values($1,$2,$3) on conflict(endpoint) do update set user_id=$2, sub=$3", [body.sub.endpoint, uid, JSON.stringify(body.sub)]);
    await push(uid, { title: "Reminders on", body: "We'll tell you when an oil change is close.", tag: "hi" });
    return out({ ok: true });
  }
  return bad("not found", 404);
}

export async function DELETE(req, { params }) {
  const [a, id] = (await params).path;
  const uid = await sessionId();
  if (!uid) return bad("Sign in first", 401);
  if (a === "fill") await q("delete from fills where id=$1 and user_id=$2", [id, uid]);
  else if (a === "odo") {
    const [r] = await q("select o.vehicle_id from odo o join vehicles v on v.id=o.vehicle_id where o.id=$1 and v.user_id=$2", [id, uid]);
    if (r) { await q("delete from odo where id=$1", [id]); await syncOdo(r.vehicle_id); }
  }
  else if (a === "pay") await q("delete from pay where id=$1 and user_id=$2", [id, uid]); // old fills keep the price, show as "Other"
  else if (a === "vehicle" && (await owns(uid, id))) {
    await q("delete from fills where vehicle_id=$1", [id]);
    await q("delete from kms where vehicle_id=$1", [id]);
    await q("delete from odo where vehicle_id=$1", [id]);
    await q("delete from vehicles where id=$1", [id]);
  } else return bad("not found", 404);
  return out({ ok: true });
}
