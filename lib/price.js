import { q } from "./db";

export const today = () => new Date(Date.now() + 5 * 3600e3).toISOString().slice(0, 10); // Pakistan time

// No official JSON API exists (OGRA/govt publish notifications; prices now move almost daily).
// ponytail: regex scrape of one public page. If its layout changes we keep serving the last stored price;
// swap `SOURCE` or this parser when it breaks.
const SOURCE = "https://pakobserver.net/petrol-price-in-pakistan/";

export async function refreshPrice() {
  try {
    const html = await (await fetch(SOURCE, { headers: { "user-agent": "Mozilla/5.0" }, signal: AbortSignal.timeout(10000) })).text();
    const t = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
    const p = t.match(/Rs\.?\s*([\d.]+)\s*Petrol/i)?.[1] ?? t.match(/petrol is currently priced at Rs\.?\s*([\d.]+)/i)?.[1];
    const d = t.match(/Rs\.?\s*([\d.]+)\s*H-?S Diesel/i)?.[1] ?? t.match(/\(HSD\) is available at Rs\.?\s*([\d.]+)/i)?.[1];
    if (+p > 50 && +d > 50)
      await q("insert into prices values($1,$2,$3) on conflict(d) do update set petrol=$2, diesel=$3", [today(), +p, +d]);
  } catch {}
}

export async function latestPrice() {
  let [r] = await q("select * from prices order by d desc limit 1");
  if (!r || r.d !== today()) {
    await refreshPrice();
    [r] = await q("select * from prices order by d desc limit 1");
  }
  return r || null;
}
