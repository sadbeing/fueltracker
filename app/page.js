"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { CATALOG } from "@/lib/cars";
import { period, span, updates, addDays } from "@/lib/eco";

async function api(path, method = "GET", body) {
  const r = await fetch("/api/" + path, { method, headers: { "content-type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "Something went wrong. Try again.");
  return j;
}
const num = (x) => Math.round(x).toLocaleString("en-PK");
const n2 = (x) => (Math.round(x * 100) / 100).toLocaleString("en-PK");
const n1 = (x) => (Math.round(x * 10) / 10).toLocaleString("en-PK");
const rs = (x) => "Rs " + num(x);
const monthName = (m) => new Date(m + "-01T00:00:00Z").toLocaleString("en", { month: "long", year: "numeric", timeZone: "UTC" });
const vname = (v) => `${v.make} ${v.model}`;
const day = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const tankOf = (v) => v.tank || (v.kind === "bike" ? 12 : 40);

// two-column layout on desktop; one column (original order) on phones
function useWide() {
  const [w, setW] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)"), f = () => setW(mq.matches);
    f(); mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  return w;
}
const Cols = ({ wide, a, b, flat }) => wide ? <div className="cols"><div className="col main-col">{a}</div><div className="col">{b}</div></div> : <>{flat || <>{a}{b}</>}</>;

function useAction(reload) {
  const [err, setErr] = useState("");
  const run = async (fn) => {
    setErr("");
    try { await fn(); await reload(); return true; } catch (e) { setErr(e.message); return false; }
  };
  return [err, run];
}
// animates a number toward its target (the cost readout)
function useTween(target) {
  const [v, setV] = useState(target), cur = useRef(target);
  useEffect(() => {
    const from = cur.current, t0 = performance.now();
    let raf;
    const step = (now) => {
      const k = Math.min(1, (now - t0) / 350);
      cur.current = from + (target - from) * (1 - Math.pow(1 - k, 3));
      setV(Math.round(cur.current));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target]);
  return v;
}
const Check = ({ s = 28 }) => (
  <svg width={s} height={s} viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="14" fill="#2C5239" /><path d="M8 14.5l4 4 8-9" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
);

export default function App() {
  const [s, setS] = useState(null);
  const [tab, setTab] = useState(0);
  const wide = useWide();
  const load = useCallback(async () => setS(await api("state")), []);
  useEffect(() => { load(); }, [load]);
  if (!s) return <main><p className="mu">Loading…</p></main>;
  if (!s.user) return <Auth reload={load} />;
  const tabs = ["Today", "Mileage", "Months", "Garage"];
  return (
    <>
      <main>
        <div className="fade" key={tab}>
          {tab === 0 && <Home s={s} reload={load} wide={wide} setTab={setTab} />}
          {tab === 1 && <MileageTab s={s} reload={load} wide={wide} />}
          {tab === 2 && <Months s={s} wide={wide} />}
          {tab === 3 && <Garage s={s} reload={load} wide={wide} />}
        </div>
      </main>
      <nav aria-label="Main" style={{ "--i": tab }}>
        <span className="ind" />
        {tabs.map((t, i) => <button key={t} aria-current={tab === i ? "page" : undefined} onClick={() => { setTab(i); window.scrollTo(0, 0); }}>{t}</button>)}
      </nav>
    </>
  );
}

function Auth({ reload }) {
  const [mode, setMode] = useState("login");
  const [f, setF] = useState({ username: "", password: "" });
  const [err, run] = useAction(reload);
  const reg = mode === "register";
  return (
    <main style={{ paddingTop: "10vh" }}>
      <h1>Fuel log</h1>
      <p className="mu">Track fill-ups, oil changes and mileage for your cars and bikes.</p>
      <form className="raised" onSubmit={(e) => { e.preventDefault(); run(() => api(mode, "POST", f)); }}>
        <label>Username<input autoComplete="username" autoCapitalize="none" value={f.username} onChange={(e) => setF({ ...f, username: e.target.value })} required /></label>
        <label>Password<input type="password" autoComplete={reg ? "new-password" : "current-password"} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></label>
        {err && <p className="err" role="alert">{err}</p>}
        <button className="btn">{reg ? "Create account" : "Sign in"}</button>
        <button type="button" className="link" onClick={() => setMode(reg ? "login" : "register")}>{reg ? "I already have an account" : "Create an account"}</button>
      </form>
    </main>
  );
}

function PriceBoard({ price }) {
  return (
    <section className="dark" aria-label="Today's fuel prices">
      <span className="chip"><span className="live" />{price ? "Live · updated this morning" : "Price unavailable"}</span>
      <div className="grid2" style={{ gap: 12 }}>
        <div style={{ minWidth: 0 }}><div className="rate-h"><span>Petrol</span><span lang="ur" dir="rtl">پیٹرول</span></div><div className="rate">{price ? price.petrol : "—"}</div></div>
        <div style={{ minWidth: 0 }}><div className="rate-h"><span>Diesel</span><span lang="ur" dir="rtl">ڈیزل</span></div><div className="rate">{price ? price.diesel : "—"}</div></div>
      </div>
      <div style={{ fontSize: 13, color: "#C9D8C6" }}>Rupees per litre</div>
    </section>
  );
}

function Home({ s, reload, wide, setTab }) {
  const { vehicles, price } = s;
  const [vid, setVid] = useState(s.fills[0]?.vehicle_id ?? vehicles[0]?.id);
  if (!vehicles.length) return (
    <>
      <h1>Add your first vehicle</h1>
      <AddVehicle reload={reload} />
    </>
  );
  const v = vehicles.find((x) => x.id === vid) || vehicles[0];
  const price_ = <PriceBoard price={price} />;
  const keys = (
    <div className="keys" role="group" aria-label="Vehicle">
      {vehicles.map((x) => (
        <button key={x.id} className="key" aria-pressed={x.id === v.id} aria-label={`${vname(x)}, ${x.fuel}`} onClick={() => setVid(x.id)}>
          {x.id === v.id && <span className="live" />}
          <b>{x.plate || x.model}</b>
          <small><span className="badge">{x.fuel.toUpperCase()}</span>{x.model}</small>
        </button>
      ))}
    </div>
  );
  const last = s.readings.find((r) => r.vehicle_id === v.id);
  const ago = last ? Math.round((Date.parse(s.today) - Date.parse(last.d)) / 864e5) : null;
  const asks = (last == null || ago >= 30) ? (
    <button className="nudge" onClick={() => { setTab(1); window.scrollTo(0, 0); }}>
      <span><b>{last == null ? "Start tracking mileage" : "Update your mileage"}</b><small>{last == null ? "Enter your odometer to see km per litre" : `Last entered ${ago} days ago`}</small></span><span aria-hidden="true">›</span>
    </button>
  ) : null;
  const fill = <FillForm s={s} v={v} reload={reload} />, oil = <OilCard v={v} reload={reload} />, recent = <Recent s={s} reload={reload} />;
  return (
    <>
      <div className="head"><h1>Today</h1><p className="mu">{new Date(s.today + "T00:00:00Z").toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" })}</p></div>
      <Cols wide={wide} a={<>{asks}{fill}</>} b={<>{price_}{keys}{oil}{recent}</>} flat={<>{price_}{keys}{asks}{fill}{oil}{recent}</>} />
    </>
  );
}

const LEVELS = [[0, "Empty"], [0.25, "¼"], [0.5, "½"], [0.75, "¾"], [1, "Full"]];
function TankLevel({ value, onChange, label }) {
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <span className="mu">{label}</span>
      <div className="pills" role="group" aria-label={label}>
        {LEVELS.map(([n, l]) => <button type="button" key={n} className="pill" style={{ minWidth: 52, padding: "0 12px" }} aria-pressed={value === n} onClick={() => onChange(value === n ? null : n)}>{l}</button>)}
      </div>
    </div>
  );
}

function Mileage({ s, v, reload }) {
  const mine = s.readings.filter((r) => r.vehicle_id === v.id);
  const last = mine[0];
  const ago = last ? Math.round((Date.parse(s.today) - Date.parse(last.d)) / 864e5) : null;
  const [odo, setOdo] = useState("");
  const [d, setD] = useState(s.today);
  const [level, setLevel] = useState(null);
  const [done, setDone] = useState(false);
  const [err, run] = useAction(reload);
  return (
    <section className="tonal">
      <div className="row" style={{ alignItems: "center" }}>
        <h2>Update mileage</h2>
        {last == null ? <span className="tag mid">Start tracking</span> : ago >= 30 ? <span className="tag mid">Update due</span> : <span className="mu">{ago === 0 ? "Updated today" : `Updated ${ago} day${ago === 1 ? "" : "s"} ago`}</span>}
      </div>
      <form style={{ display: "grid", gap: 10 }} onSubmit={async (e) => { e.preventDefault(); setDone(false); if (await run(() => api("odo", "POST", { vehicle_id: v.id, odo, d, level }))) { setDone(true); setOdo(""); setD(s.today); setLevel(null); } }}>
        <div style={{ display: "flex", gap: 10 }}>
          <input aria-label="Odometer now in km" type="number" inputMode="decimal" min="0" step="any" placeholder={last ? `Now: ${num(v.odo)} km` : "Odometer (km)"} value={odo} onChange={(e) => { setDone(false); setOdo(e.target.value); }} required />
          <button className="btn sm">Save</button>
        </div>
        <TankLevel label="Fuel left in tank (optional)" value={level} onChange={setLevel} />
        <details>
          <summary>Reading from another day?</summary>
          <label>Date<input type="date" value={d} max={s.today} onChange={(e) => setD(e.target.value || s.today)} /></label>
        </details>
        {done && <p role="status" className="mu" style={{ color: "#245233", fontWeight: 600 }}>Mileage saved</p>}
        {err && <p className="err" role="alert">{err}</p>}
      </form>
      {mine.slice(0, 3).map((r) => (
        <div key={r.id} className="row mu" style={{ fontSize: 13 }}>
          <span>{num(r.odo)} km · {r.d === s.today ? "Today" : day(r.d)}{r.level != null ? ` · tank ${LEVELS.find(([n]) => n === r.level)?.[1] ?? Math.round(r.level * 100) + "%"}` : ""}</span>
          <button className="link" style={{ minHeight: 32 }} onClick={() => confirm("Delete this reading?") && run(() => api("odo/" + r.id, "DELETE"))}>Delete</button>
        </div>
      ))}
    </section>
  );
}

function FillForm({ s, v, reload }) {
  const { pay, price, fills } = s;
  const cap = tankOf(v), p = price?.[v.fuel];
  const [pid, setPid] = useState(fills[0]?.pay_id ?? pay[0]?.id);
  const [lraw, setLraw] = useState(10);
  const [mode, setMode] = useState("L"); // enter litres or rupees; the other is worked out from the price
  const [rraw, setRraw] = useState("");
  const [custom, setCustom] = useState("");
  const [d, setD] = useState(s.today);
  const [saved, setSaved] = useState(null);
  const [ferr, setFerr] = useState("");
  const [err, run] = useAction(reload);
  const unit = +custom || p || 0;
  const rupees = Math.max(0, +rraw || 0);
  const litres = mode === "Rs" ? (unit ? rupees / unit : 0) : Math.max(0, +lraw || 0);
  const total = mode === "Rs" ? Math.round(rupees) : Math.round(litres * unit);
  const shown = useTween(total);
  const set = (n) => { setSaved(null); setLraw(Math.round(Math.max(0, n) * 100) / 100); };
  const quick = [5, 10, 20, 30].filter((n) => n < cap).concat(cap);
  return (
    <form className="raised" onSubmit={async (e) => {
      e.preventDefault();
      setFerr("");
      try {
        const r = await api("fill", "POST", { vehicle_id: v.id, litres, pay_id: pid, price: custom, d });
        setSaved({ id: r.id, litres, total, d, pay: pay.find((x) => x.id === pid)?.name });
        await reload();
      } catch (x) { setFerr(x.message); }
    }}>
      <div className="row" style={{ alignItems: "center" }}>
        <h2>Add fuel</h2>
        <div className="seg" style={{ minWidth: 190 }} role="group" aria-label="Enter by">
          <button type="button" aria-pressed={mode === "L"} onClick={() => { setSaved(null); setMode("L"); }}>Litres</button>
          <button type="button" aria-pressed={mode === "Rs"} onClick={() => { setSaved(null); setMode("Rs"); }}>Rupees</button>
        </div>
      </div>
      {mode === "Rs" ? (
        <>
          <div style={{ textAlign: "center" }}><input className="lit" type="number" inputMode="decimal" step="any" min="0" aria-label="Rupees" placeholder="0" value={rraw} onChange={(e) => { setSaved(null); setRraw(e.target.value); }} /><div className="mu">rupees of {v.fuel}</div></div>
          <div className="quick" role="group" aria-label="Quick amounts">
            {[500, 1000, 2000, 3000, 5000].map((n) => <button type="button" key={n} className="pill" aria-pressed={rupees === n} onClick={() => { setSaved(null); setRraw(String(n)); }}>{n >= 1000 ? n / 1000 + "k" : n}</button>)}
          </div>
        </>
      ) : (<>
      <div className="step">
        <button type="button" aria-label="One litre less" onClick={() => set(litres - 1)}>−</button>
        <div style={{ minWidth: 0, textAlign: "center" }}><input className="lit" type="number" inputMode="decimal" step="any" min="0" max="500" aria-label="Litres" value={lraw} onChange={(e) => { setSaved(null); setLraw(e.target.value); }} onBlur={() => setLraw(litres)} /><div className="mu">litres of {v.fuel}</div></div>
        <button type="button" className="plus" aria-label="One litre more" onClick={() => set(litres + 1)}>+</button>
      </div>
      <div>
        <div className="gauge">
          <div className="base" />
          <div className="fill" style={{ width: `calc((100% - 24px) * ${Math.min(1, litres / cap)})`, overflow: "hidden" }} />
          <input className="dial" type="range" min="0" max={cap} step="0.1" value={Math.min(cap, litres)} onChange={(e) => set(+e.target.value)} aria-label="Litres" />
        </div>
        <div className="ticks"><span>0</span><span>{Math.round(cap / 2)}</span><span>{cap} L tank</span></div>
      </div>
      <div className="quick" role="group" aria-label="Quick litres">
        {quick.map((n, i) => <button type="button" key={n} className="pill" aria-pressed={litres === n} onClick={() => set(n)}>{i === quick.length - 1 ? "Full tank" : n + " L"}</button>)}
      </div>
      </>)}
      <div className="cost"><span>{unit ? `At Rs ${unit} a litre` : "Enter the price per litre"}</span><b>{mode === "Rs" ? `${n2(litres)} L` : `Rs ${num(shown)}`}</b></div>
      <div style={{ display: "grid", gap: 8 }}>
        <div className="mu" style={{ fontWeight: 500 }}>Paid with</div>
        <div className="pills" role="group" aria-label="Paid with">
          {pay.map((m) => <button type="button" key={m.id} className="pill" aria-pressed={m.id === pid} onClick={() => setPid(m.id)}>{m.name}</button>)}
        </div>
      </div>
      <label className="when">Date of fill<input type="date" value={d} max={s.today} onChange={(e) => setD(e.target.value || s.today)} required /></label>
      <details>
        <summary>Pump price different? Change it</summary>
        <label>Price per litre (Rs)<input type="number" inputMode="decimal" step="0.01" min="0" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder={p ?? ""} /></label>
      </details>
      {(ferr || err) && <p className="err" role="alert">{ferr || err}</p>}
      {saved ? (
        <div className="ok" role="status">
          <div className="top"><Check s={32} /><div><b>Fuel added</b><p className="mu" style={{ color: "#3E4F44" }}>{saved.d === s.today ? "Today" : day(saved.d)} · {n2(saved.litres)} L of {v.fuel} · {rs(saved.total)}{saved.pay ? ` · ${saved.pay}` : ""}</p></div></div>
          <div className="grid2">
            <button type="button" className="btn soft sm" onClick={async () => { await run(() => api("fill/" + saved.id, "DELETE")); setSaved(null); }}>Undo</button>
            <button type="button" className="btn sm" onClick={() => { setSaved(null); setLraw(""); setRraw(""); setD(s.today); }}>Add more fuel</button>
          </div>
        </div>
      ) : <button className="btn" disabled={!litres}>Add fuel</button>}
    </form>
  );
}

function OilCard({ v, reload }) {
  const o = v.oilStatus;
  const [open, setOpen] = useState(false);
  const [odo, setOdo] = useState(Math.round(v.odo));
  const [err, run] = useAction(reload);
  const kmFrac = o.kmLeft / v.oil_km, dayFrac = o.daysLeft == null ? 1 : o.daysLeft / (v.oil_months * 30);
  const life = Math.min(1, Math.max(0, Math.min(kmFrac, dayFrac)));
  const lit = Math.round(life * 20);
  const segs = Array.from({ length: 20 }, (_, i) => ({ c: i < 2 ? "#B3402A" : i < 7 ? "#D79A22" : "#4C8A5B", o: i < lit ? 1 : 0.2 }));
  const when = o.daysLeft == null ? "" : o.daysLeft <= 0 ? "time is up" : `${o.daysLeft} days`;
  const cls = o.s === "due" || life < 0.1 ? "tag low" : o.s === "soon" ? "tag mid" : "tag";
  return (
    <section className="tonal">
      <div className="row"><h2>Engine oil</h2><span className="mu">{vname(v)} · {num(v.odo)} km</span></div>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true" style={{ flex: "none" }}><circle cx="13" cy="13" r="9" fill="none" stroke="#1E3A29" strokeWidth="4" /></svg>
        <div className="segs" role="img" aria-label={`Oil life: ${Math.round(life * 100)} percent left`}>{segs.map((g, i) => <span key={i} style={{ background: g.c, opacity: g.o }} />)}</div>
      </div>
      <div className="row mu" style={{ fontSize: 12, paddingLeft: 34 }}><span>Change</span><span>Good</span></div>
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span className={cls}>{o.s === "due" ? "Oil change is due" : `${num(Math.max(o.kmLeft, 0))} km remaining`}</span>
        {o.s !== "due" && when && <span className="mu">or {when}, whichever comes first</span>}
      </div>
      <p className="mu">We'll remind you {v.warn_km} km or {v.warn_days} days before.</p>
      {open ? (
        <form className="grid2" onSubmit={async (e) => { e.preventDefault(); if (await run(() => api("oildone", "POST", { vehicle_id: v.id, odo }))) setOpen(false); }}>
          <input aria-label="Odometer now (km)" type="number" inputMode="decimal" value={odo} onChange={(e) => setOdo(e.target.value)} required />
          <button className="btn sm">Save oil change</button>
        </form>
      ) : <button className="btn soft" style={{ minHeight: 52, fontSize: 16 }} onClick={() => setOpen(true)}>I changed the oil</button>}
      {err && <p className="err" role="alert">{err}</p>}
    </section>
  );
}

function Recent({ s, reload }) {
  const [, run] = useAction(reload);
  const names = Object.fromEntries(s.vehicles.map((v) => [v.id, v.model]));
  const pays = Object.fromEntries(s.pay.map((p) => [p.id, p.name]));
  return (
    <section style={{ display: "grid", gap: 10, padding: "4px 2px 8px" }}>
      <h2>Recent fills</h2>
      {!s.fills.length && <div className="empty">No fills yet. Add fuel above and it shows up here.</div>}
      {s.fills.slice(0, 8).map((f) => (
        <div key={f.id}>
          <div className="leader"><b>{f.d === s.today ? "Today" : day(f.d)} · {names[f.vehicle_id]}</b><i /><b>{rs(f.litres * f.price)}</b></div>
          <div className="row mu" style={{ fontSize: 13 }}><span>{n2(f.litres)} litres · {pays[f.pay_id] || "Other"}</span><button className="link" style={{ minHeight: 32 }} onClick={() => confirm("Delete this fill?") && run(() => api("fill/" + f.id, "DELETE"))}>Delete</button></div>
        </div>
      ))}
    </section>
  );
}

function Months({ s, wide }) {
  const [sel, setSel] = useState(null);
  if (!s.months.length) return <><h1>Months</h1><div className="empty">Add a fill-up and your monthly slip shows up here.</div></>;
  const m = s.months.find((x) => x.m === sel) || s.months[0];
  const names = Object.fromEntries(s.vehicles.map((v) => [v.id, vname(v)]));
  const pays = Object.fromEntries(s.pay.map((p) => [p.id, p.name]));
  const allow = s.user.allow || 0;
  const co = (f) => /company/i.test(pays[f.pay_id] || "");
  const mf = s.fills.filter((f) => f.d.startsWith(m.m)).sort((a, b) => (a.d < b.d ? 1 : a.d > b.d ? -1 : b.id - a.id));
  const coL = mf.filter(co).reduce((a, f) => a + f.litres, 0);
  const mine = mf.filter((f) => !co(f)), mineL = mine.reduce((a, f) => a + f.litres, 0), mineRs = mine.reduce((a, f) => a + f.litres * f.price, 0);
  const litresBy = {};
  for (const f of mf) { const k = pays[f.pay_id] || "Other"; litresBy[k] = (litresBy[k] || 0) + f.litres; }
  const mineOf = (mm) => s.fills.filter((f) => f.d.startsWith(mm) && !co(f)).reduce((a, f) => a + f.litres, 0);
  const coOf = (mm) => s.fills.filter((f) => f.d.startsWith(mm) && co(f)).reduce((a, f) => a + f.litres, 0);
  const receipt = (
    <article className="receipt" aria-label={`${monthName(m.m)} summary`}>
      <div className="zig t" />
      <div className="paper">
        <svg aria-hidden="true" width="100%" height="100%" style={{ inset: 0, opacity: 0.14, mixBlendMode: "multiply" }}><filter id="grain"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" stitchTiles="stitch" /><feColorMatrix values="0 0 0 0 .3  0 0 0 0 .3  0 0 0 0 .25  0 0 0 .9 0" /></filter><rect width="100%" height="100%" filter="url(#grain)" /></svg>
        <svg aria-hidden="true" width="124" height="124" viewBox="0 0 124 124" style={{ top: 40, right: 10, transform: "rotate(-14deg)", opacity: 0.2, color: "#1E3A29" }}><circle cx="62" cy="62" r="58" fill="none" stroke="currentColor" strokeWidth="3" /><circle cx="62" cy="62" r="40" fill="none" stroke="currentColor" strokeWidth="1.5" /><defs><path id="ring" d="M62 62 m-49 0 a49 49 0 1 1 98 0 a49 49 0 1 1 -98 0" /></defs><text fontSize="11" fontWeight="700" letterSpacing="2.6" fill="currentColor"><textPath href="#ring">PAID · VERIFIED · PAID · VERIFIED ·</textPath></text><text x="62" y="70" textAnchor="middle" fontSize="21" fontWeight="700" fill="currentColor">PAID</text></svg>
        <div className="row mono mu"><span>{monthName(m.m).toUpperCase()}</span><span>{m.byVeh.length} {m.byVeh.length === 1 ? "VEHICLE" : "VEHICLES"}</span></div>
        <div><div className="mu">You spent</div><div className="total">{rs(m.spend)}</div></div>
        <div className="grid3 stats">
          <div><b>{n1(m.litres)}</b><span>litres</span></div>
          <div><b>{m.km ? num(m.km) : "—"}</b><span>{m.km ? "km driven" : "km not tracked"}</span></div>
          <div><b>{m.kmpl ? n1(m.kmpl) : "—"}</b><span>km per litre</span></div>
        </div>
        <div style={{ display: "grid", gap: 8 }}>
          {allow > 0
            ? <><div className="leader"><span>Company litres used</span><i /><b>{n1(coL)} of {num(allow)} L</b></div><div className="prog" role="img" aria-label={`${n1(coL)} of ${num(allow)} litres used`}><i style={{ width: Math.min(100, (coL / allow) * 100) + "%" }} /></div><div className="leader"><span>Company litres left</span><i /><b>{n1(Math.max(0, allow - coL))} L</b></div></>
            : <p className="mu">Set your monthly company litres in the Garage tab to see a usage bar.</p>}
          <div className="leader"><span>Paid by me</span><i /><b>{n1(mineL)} L · {rs(mineRs)}</b></div>
        </div>
        {m.rskm ? <p>That's Rs {n1(m.rskm)} for every km.</p> : <p className="mu">Add your mileage to see your cost per km.</p>}
        <div className="mono" style={{ display: "grid", gap: 7 }}>
          <b style={{ fontFamily: "var(--font)", fontSize: 15 }}>By vehicle</b>
          {m.byVeh.map((v) => <div className="leader" key={v.id}><span>{(names[v.id] || "Removed").toUpperCase()} {n1(v.litres)}L{v.km ? ` ${num(v.km)}KM` : ""}</span><i /><b>{num(v.spend)}</b></div>)}
        </div>
        <div className="mono" style={{ display: "grid", gap: 7 }}>
          <b style={{ fontFamily: "var(--font)", fontSize: 15 }}>Paid with</b>
          {Object.entries(m.byPay).map(([k, v]) => <div className="leader" key={k}><span>{k.toUpperCase()} {n1(litresBy[k] || 0)}L</span><i /><b>{num(v)}</b></div>)}
        </div>
        <div className="tear" />
        <div className="mono mu" style={{ textAlign: "center", fontSize: 12, letterSpacing: ".04em" }}>KEEP THIS SLIP · THANK YOU</div>
      </div>
      <div className="zig b" />
    </article>
  );
  const more = (
    <>
      <section className="tonal">
        <h2>Entries this month</h2>
        {mf.length ? (
          <div className="tw"><table className="tbl">
            <thead><tr><th>Date</th><th>Car</th><th className="r">Litres</th><th className="r">Rs</th><th>Paid by</th></tr></thead>
            <tbody>{mf.map((f) => <tr key={f.id}><td>{day(f.d).slice(4)}</td><td>{names[f.vehicle_id] || "Removed"}</td><td className="r">{n2(f.litres)}</td><td className="r">{num(f.litres * f.price)}</td><td>{pays[f.pay_id] || "Other"}</td></tr>)}</tbody>
          </table></div>
        ) : <p className="mu">No fills in this month.</p>}
      </section>
      <section className="tonal">
        <h2>Month history</h2>
        <div className="tw"><table className="tbl">
          <thead><tr><th>Month</th><th className="r">Total L</th><th className="r">Total Rs</th><th className="r">Company L</th><th className="r">Paid by me L</th></tr></thead>
          <tbody>{s.months.map((x) => <tr key={x.m} className={x.m === m.m ? "sel" : ""} onClick={() => { setSel(x.m); window.scrollTo(0, 0); }} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && setSel(x.m)}><td>{monthName(x.m)}</td><td className="r">{n1(x.litres)}</td><td className="r">{num(x.spend)}</td><td className="r">{n1(coOf(x.m))}</td><td className="r">{n1(mineOf(x.m))}</td></tr>)}</tbody>
        </table></div>
      </section>
    </>
  );
  return (
    <>
      <div className="head"><h1>Months</h1><p className="mu">{m.m === s.months[0].m ? "Tap a month in the history to switch" : "Earlier month"}</p></div>
      <Cols wide={wide} a={receipt} b={<>{more}</>} flat={<>{receipt}{more}</>} />
    </>
  );
}

function MileageTab({ s, reload, wide }) {
  const [vid, setVid] = useState(s.fills[0]?.vehicle_id ?? s.vehicles[0]?.id);
  if (!s.vehicles.length) return <><h1>Mileage</h1><div className="empty">Add a vehicle in Garage first.</div></>;
  const v = s.vehicles.find((x) => x.id === vid) || s.vehicles[0];
  return (
    <>
      <div className="head"><h1>Mileage</h1></div>
      {s.vehicles.length > 1 && <div className="pills" role="group" aria-label="Vehicle">{s.vehicles.map((x) => <button key={x.id} className="pill" aria-pressed={x.id === v.id} onClick={() => setVid(x.id)}>{x.plate || x.model}</button>)}</div>}
      <Cols wide={wide} a={<Mileage s={s} v={v} reload={reload} />} b={<Economy s={s} v={v} />} />
    </>
  );
}

const PERIODS = [["last", "Last update"], ["this", "This month"], ["prev", "Last month"], ["90", "90 days"], ["all", "All"], ["custom", "Custom"]];
function Economy({ s, v }) {
  const [key, setKey] = useState("last");
  const [cf, setCf] = useState(addDays(s.today, -29)), [ct, setCt] = useState(s.today);
  const rd = s.readings.filter((r) => r.vehicle_id === v.id), fl = s.fills.filter((f) => f.vehicle_id === v.id);
  const cap = tankOf(v);
  const ups = updates(rd, fl, cap), bars = ups.slice(-6);
  const range = key === "custom" ? [cf, ct] : period(key, s.today, rd, fl, cap);
  const r = key === "last" ? ups[ups.length - 1] || null : range ? span(rd, fl, range[0], range[1], cap) : null;
  const max = Math.max(1, ...bars.map((x) => x.kmpl), r?.kmpl || 0) * 1.15;
  return (
    <section className="dark eco">
      <div className="row"><h2>Km per litre</h2></div>
      <div className="pills" role="group" aria-label="Period">{PERIODS.map(([k, l]) => <button key={k} className="chipbtn" aria-pressed={k === key} onClick={() => setKey(k)}>{l}</button>)}</div>
      {key === "custom" && <div className="grid2"><input className="gin" type="date" aria-label="From" value={cf} max={ct} onChange={(e) => setCf(e.target.value)} /><input className="gin" type="date" aria-label="To" value={ct} min={cf} max={s.today} onChange={(e) => setCt(e.target.value)} /></div>}
      {rd.length ? (
        <>
          <div className="glass big">
            <div className="rate">{r?.kmpl ? n1(r.kmpl) : "—"}</div>
            <div className="eco3"><span><b>{r ? num(r.km) : "—"}</b> km</span><span><b>{r ? n2(r.litres) : "—"}</b> L</span>{r && <span className="mono">{r.from === r.to ? day(r.to) : `${day(r.from)} – ${day(r.to)}`}</span>}</div>
          </div>
          {bars.length > 0 && (
            <div role="img" aria-label="Km per litre between mileage updates">
              {bars.map((x) => (
                <div key={x.d} className="bar" style={{ cursor: "default" }}>
                  <span>{day(x.d).slice(4)}</span>
                  <span className="t"><i style={{ width: (x.kmpl / max) * 100 + "%" }} />{r?.kmpl && <u style={{ left: (r.kmpl / max) * 100 + "%" }} />}</span>
                  <span>{n1(x.kmpl)}</span>
                </div>
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="glass big"><div className="rate">—</div></div>
      )}
    </section>
  );
}

function AddVehicle({ reload, onDone }) {
  const [f, setF] = useState({ kind: "car", make: "", model: "", fuel: "petrol", year: "", plate: "", odo: "", oil_last_km: "", oil_km: 5000, oil_months: 6, warn_km: 500, warn_days: 14, tank: 40 });
  const [other, setOther] = useState({ make: false, model: false });
  const [err, run] = useAction(reload);
  const set = (k, v) => setF((p) => ({ ...p, [k]: v }));
  const makes = Object.keys(CATALOG[f.kind]), models = CATALOG[f.kind][f.make] || [];
  const kindChange = (kind) => { setOther({ make: false, model: false }); setF((p) => ({ ...p, kind, make: "", model: "", oil_km: kind === "bike" ? 2000 : 5000, tank: kind === "bike" ? 12 : 40 })); };
  const pickModel = (name) => { const m = models.find((x) => x.name === name); setF((p) => ({ ...p, model: name, fuel: m?.diesel ? "diesel" : "petrol" })); };
  return (
    <form style={{ display: "grid", gap: 14 }} onSubmit={async (e) => { e.preventDefault(); if (await run(() => api("vehicle", "POST", f))) onDone?.(); }}>
      <div className="seg" role="group" aria-label="Type">
        {["car", "bike"].map((k) => <button type="button" key={k} aria-pressed={f.kind === k} onClick={() => kindChange(k)}>{k === "car" ? "Car" : "Bike"}</button>)}
      </div>
      <div className="grid2">
        <label>Make
          {other.make ? <input value={f.make} onChange={(e) => set("make", e.target.value)} placeholder="e.g. Toyota" required />
            : <select value={f.make} required onChange={(e) => e.target.value === "__o" ? (setOther({ make: true, model: true }), set("make", "")) : setF((p) => ({ ...p, make: e.target.value, model: "" }))}>
              <option value="">Choose</option>{makes.map((m) => <option key={m}>{m}</option>)}<option value="__o">Other…</option></select>}
        </label>
        <label>Model
          {other.model ? <input value={f.model} onChange={(e) => set("model", e.target.value)} placeholder="e.g. Corolla" required />
            : <select value={f.model} required disabled={!f.make} onChange={(e) => e.target.value === "__o" ? (setOther((p) => ({ ...p, model: true })), set("model", "")) : pickModel(e.target.value)}>
              <option value="">Choose</option>{models.map((m) => <option key={m.name}>{m.name}</option>)}<option value="__o">Other…</option></select>}
        </label>
        <label>Fuel<select value={f.fuel} onChange={(e) => set("fuel", e.target.value)}><option value="petrol">Petrol</option><option value="diesel">Diesel</option></select></label>
        <label>Number plate<input value={f.plate} onChange={(e) => set("plate", e.target.value)} placeholder="LEB 4821" autoCapitalize="characters" /></label>
        <label>Odometer now (km)<input type="number" inputMode="decimal" min="0" value={f.odo} onChange={(e) => set("odo", e.target.value)} required /></label>
        <label>Oil last changed at (km)<input type="number" inputMode="decimal" min="0" value={f.oil_last_km} onChange={(e) => set("oil_last_km", e.target.value)} placeholder="Same as now" /></label>
        <label>Tank size (litres)<input type="number" min="1" value={f.tank} onChange={(e) => set("tank", e.target.value)} /></label>
        <label>Year<input type="number" inputMode="numeric" min="1980" max="2030" value={f.year} onChange={(e) => set("year", e.target.value)} placeholder="Optional" /></label>
      </div>
      <div style={{ display: "grid", gap: 8 }}>
        <b>Oil change reminder</b>
        <div className="grid2">
          <label>Every (km)<input type="number" min="500" value={f.oil_km} onChange={(e) => set("oil_km", e.target.value)} /></label>
          <label>Or every (months)<input type="number" min="1" value={f.oil_months} onChange={(e) => set("oil_months", e.target.value)} /></label>
          <label>Remind me km before<input type="number" min="0" value={f.warn_km} onChange={(e) => set("warn_km", e.target.value)} /></label>
          <label>Or days before<input type="number" min="0" value={f.warn_days} onChange={(e) => set("warn_days", e.target.value)} /></label>
        </div>
      </div>
      {err && <p className="err" role="alert">{err}</p>}
      <button className="btn">Add vehicle</button>
    </form>
  );
}

function Garage({ s, reload, wide }) {
  const [sheet, setSheet] = useState(false);
  const [added, setAdded] = useState(false);
  const [name, setName] = useState("");
  const [err, run] = useAction(reload);
  useEffect(() => {
    if (!sheet) return;
    const k = (e) => e.key === "Escape" && setSheet(false);
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [sheet]);
  return (
    <>
      <h1>Garage</h1>
      {added && <div className="ok" role="status"><div className="top"><Check /><b>Vehicle added to your garage</b></div></div>}
      <Cols wide={wide} a={<>
      {s.vehicles.map((v) => <VehicleCard key={v.id} v={v} run={run} />)}
      <button className="btn" onClick={() => { setAdded(false); setSheet(true); }}>+ Add vehicle</button>

      </>} b={<>
      <section className="tonal">
        <h2>Payment methods</h2>
        <div className="pills">{s.pay.map((p) => <span key={p.id} className="static">{p.name}<button className="link" style={{ minHeight: 32, marginLeft: 6 }} aria-label={`Remove ${p.name}`} onClick={() => confirm(`Remove ${p.name}? Past fills stay, shown as "Other".`) && run(() => api("pay/" + p.id, "DELETE"))}>×</button></span>)}</div>
        <form style={{ display: "flex", gap: 10 }} onSubmit={async (e) => { e.preventDefault(); if (await run(() => api("pay", "POST", { name }))) setName(""); }}>
          <input aria-label="New payment method" placeholder="e.g. Easypaisa" value={name} onChange={(e) => setName(e.target.value)} required />
          <button className="btn sm">Add method</button>
        </form>
      </section>

      <Allowance user={s.user} run={run} />
      <Notify vapid={s.push} />
      {err && <p className="err" role="alert">{err}</p>}
      <section className="tonal">
        <p className="mu">Signed in as {s.user.username}</p>
        <button className="btn soft" style={{ minHeight: 52, fontSize: 16 }} onClick={async () => { await api("logout", "POST"); reload(); }}>Sign out</button>
      </section>

      </>} />

      {sheet && (
        <div className="scrim" onClick={(e) => e.target === e.currentTarget && setSheet(false)}>
          <div className="sheet" role="dialog" aria-label="Add a vehicle">
            <div className="grab" />
            <div className="row" style={{ alignItems: "center" }}><h2>Add a vehicle</h2><button className="close" aria-label="Close" onClick={() => setSheet(false)}>×</button></div>
            <AddVehicle reload={reload} onDone={() => { setSheet(false); setAdded(true); }} />
          </div>
        </div>
      )}
    </>
  );
}

function Allowance({ user, run }) {
  const [n, setN] = useState(user.allow || "");
  return (
    <section className="tonal">
      <h2>Company fuel allowance</h2>
      <p className="mu">Litres your company pays for each month. Fills paid with a method named "Company" count against it.</p>
      <form style={{ display: "flex", gap: 10 }} onSubmit={(e) => { e.preventDefault(); run(() => api("allow", "POST", { litres: n })); }}>
        <input aria-label="Litres per month" type="number" inputMode="decimal" min="0" placeholder="Litres per month" value={n} onChange={(e) => setN(e.target.value)} />
        <button className="btn sm">Save</button>
      </form>
    </section>
  );
}

function VehicleCard({ v, run }) {
  const [f, setF] = useState({ oil_km: v.oil_km, oil_months: v.oil_months, warn_km: v.warn_km, warn_days: v.warn_days, odo: Math.round(v.odo) });
  const set = (k, x) => setF((p) => ({ ...p, [k]: x }));
  return (
    <section className="raised" style={{ gap: 10, padding: 16 }}>
      <div className="row" style={{ alignItems: "center" }}>
        <div style={{ minWidth: 0 }}>
          <b>{vname(v)}{v.year ? ` (${v.year})` : ""}</b>
          <p className="mu">{num(v.odo)} km · oil in {num(Math.max(v.oilStatus.kmLeft, 0))} km</p>
          <span className="badge" style={{ display: "inline-block", marginTop: 6 }}>{v.fuel.toUpperCase()}</span>
        </div>
        {v.plate && <div className="plate">{v.plate}</div>}
      </div>
      <details>
        <summary>Odometer and oil reminders</summary>
        <form onSubmit={(e) => { e.preventDefault(); run(() => api("settings", "POST", { vehicle_id: v.id, ...f })); }}>
          <div className="grid2">
            <label>Odometer (km)<input type="number" value={f.odo} onChange={(e) => set("odo", e.target.value)} /></label><span />
            <label>Change every (km)<input type="number" value={f.oil_km} onChange={(e) => set("oil_km", e.target.value)} /></label>
            <label>Or every (months)<input type="number" value={f.oil_months} onChange={(e) => set("oil_months", e.target.value)} /></label>
            <label>Remind km before<input type="number" value={f.warn_km} onChange={(e) => set("warn_km", e.target.value)} /></label>
            <label>Remind days before<input type="number" value={f.warn_days} onChange={(e) => set("warn_days", e.target.value)} /></label>
          </div>
          <button className="btn sm">Save</button>
          <button type="button" className="link" onClick={() => confirm(`Delete ${vname(v)} and all its fills?`) && run(() => api("vehicle/" + v.id, "DELETE"))}>Delete this vehicle</button>
        </form>
      </details>
    </section>
  );
}

function Notify({ vapid }) {
  const [st, setSt] = useState("checking");
  useEffect(() => {
    const ok = vapid && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
    if (!ok) return setSt(/iPhone|iPad/.test(navigator.userAgent) && !navigator.standalone ? "ios" : "none");
    setSt(Notification.permission === "granted" ? "on" : Notification.permission === "denied" ? "denied" : "off");
  }, [vapid]);
  const enable = async () => {
    try {
      if ((await Notification.requestPermission()) !== "granted") return setSt("denied");
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const key = Uint8Array.from(atob(vapid.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
      const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key }));
      await api("sub", "POST", { sub: sub.toJSON() });
      setSt("on");
    } catch { setSt("none"); }
  };
  const msg = {
    on: "Reminders are on for this device.",
    denied: "Notifications are blocked. Allow them in your browser's site settings.",
    ios: "On iPhone: tap Share, then Add to Home Screen, and open the app from there to turn on reminders.",
    none: "This browser can't show reminders. Try Chrome on Android, or install the app on your iPhone.",
    checking: "", off: "Get a notification when an oil change is close, and when it's time to add last month's km.",
  }[st];
  return (
    <section className="dark" style={{ background: "linear-gradient(160deg,#27492F,#1E3A29)" }}>
      <h2>Phone reminders</h2>
      <p style={{ fontSize: 15, color: "#D5E0D2" }}>{msg}</p>
      {(st === "off" || st === "on") && <button className="btn glass" style={{ minHeight: 52, fontSize: 16 }} onClick={enable}>{st === "on" ? "Re-enable on this device" : "Turn on notifications"}</button>}
    </section>
  );
}
