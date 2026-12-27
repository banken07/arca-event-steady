// Arca Event Steady — predicted-predictions-week-01.
// Strategy: diversified near-certain favorites (Polymarket binary contracts
// priced >= 0.95 resolving inside/just after the race window), tiny size per
// name, theme caps for correlated clusters (BTC dips, Cuba, Iran), limit
// orders at the live ask, anti-churn 45-minute ticks. MPPM(gamma=10) punishes
// swings, so: no mid-priced coin flips, no long-dated election drift, no
// binary lotteries. Profit-lock stops new buys once ahead; a thesis break
// (favorite price collapses) exits that name; flatten before race close.
import fs from 'node:fs';

const KEY = process.env.CT_API_KEY;
const COMMIT8 = process.env.COMMIT8 || 'dev00000';
const RACE_END = new Date(process.env.RACE_END_ISO || '2027-01-02T23:47:00Z');
const STATE_PATH = process.env.STATE_PATH || './bot-state.json';
const DRY = process.env.DRY_RUN === '1';
const ONCE = process.env.ONCE === '1';
const TICK_MS = Number(process.env.TICK_MS || 45 * 60 * 1000);
const API = 'https://api.predicted.gg';
const H = { authorization: `Bearer ${KEY}`, 'user-agent': 'arca-bot/1.0', 'content-type': 'application/json' };

// Candidates verified live 2026-12-27: favorite side >= 0.95, ask <= 0.9985,
// Polymarket liquidity >= $40k, resolution <= 2027-01-08. Prices are always
// re-read live from the Polymarket gamma API before any order.
const CANDIDATES = [
  { symbol: 'CLARITY_ACT_SIGNED_INTO_LAW_IN_2026_NO.POLYMARKET', slug: 'clarity-act-signed-into-law-in-2026', side: 'no', theme: 'clarity', end: '2027-01-01' },
  { symbol: 'CUBAN_REGIME_FALLS_IN_2026_NO.POLYMARKET', slug: 'cuban-regime-falls-in-2026', side: 'no', theme: 'cuba', end: '2027-01-01' },
  { symbol: 'CUBA_LEADER_MIGUEL_DIAZ_CANEL_IN_US_CUSTO_C97F6E2D_NO.POLYMARKET', slug: 'cuba-leader-miguel-diaz-canel-in-us-custody-by-december-31', side: 'no', theme: 'cuba', end: '2027-01-01' },
  { symbol: 'ISRAEL_X_IRAN_CEASEFIRE_CONTINUES_THROUG_839407D2_YES.POLYMARKET', slug: 'israel-x-iran-ceasefire-continues-through-december-28', side: 'yes', theme: 'iran', end: '2026-12-29' },
  { symbol: 'JENSEN_HUANG_ANNOUNCED_RESIGNATION_OR_REM_0557755C_NO.POLYMARKET', slug: 'jensen-huang-announced-resignation-or-removal-again-by-december-31-2026', side: 'no', theme: 'jensen', end: '2027-01-01' },
  { symbol: 'PETE_HEGSETH_OUT_AS_SECRETARY_OF_DEFENSE_729EE4F1_NO.POLYMARKET', slug: 'pete-hegseth-out-as-secretary-of-defense-by-december-31', side: 'no', theme: 'hegseth', end: '2027-01-01' },
  { symbol: 'PUTIN_OUT_BEFORE_2027_346_NO.POLYMARKET', slug: 'putin-out-before-2027-346', side: 'no', theme: 'putin', end: '2027-01-01' },
  { symbol: 'RUSSIA_X_UKRAINE_CEASEFIRE_BY_DECEMBER_31_2026_NO.POLYMARKET', slug: 'russia-x-ukraine-ceasefire-by-december-31-2026', side: 'no', theme: 'ukraine', end: '2027-01-01' },
  { symbol: 'TRUMP_OUT_AS_PRESIDENT_BEFORE_2027_NO.POLYMARKET', slug: 'trump-out-as-president-before-2027', side: 'no', theme: 'trump', end: '2027-01-01' },
  { symbol: 'WILL_AVENGERS_DOOMSDAY_BE_THE_TOP_GROSSIN_B4292221_NO.POLYMARKET', slug: 'will-avengers-doomsday-be-the-top-grossing-movie-of-2026', side: 'no', theme: 'avengers', end: '2027-01-08' },
  { symbol: 'WILL_BITCOIN_DIP_TO_35000_BY_DECEMBER_31_E4B4F639_NO.POLYMARKET', slug: 'will-bitcoin-dip-to-35000-by-december-31-2026-744-877-748-219-467-465-646-211-122-947-537-552-555-361-972-954-635-887-657-996-643', side: 'no', theme: 'btc', end: '2027-01-01' },
  { symbol: 'WILL_BITCOIN_DIP_TO_40000_BY_DECEMBER_31_5AFB6E1A_NO.POLYMARKET', slug: 'will-bitcoin-dip-to-40000-by-december-31-2026-593-522-842-874-931-776-991-167-531-959', side: 'no', theme: 'btc', end: '2027-01-01' },
  { symbol: 'WILL_BITCOIN_DIP_TO_46K_DECEMBER_21_27_2026_NO.POLYMARKET', slug: 'will-bitcoin-dip-to-46k-december-21-27-2026', side: 'no', theme: 'btc', end: '2026-12-28' },
  { symbol: 'WILL_BITCOIN_REACH_60K_IN_DECEMBER_2026_NO.POLYMARKET', slug: 'will-bitcoin-reach-60k-in-december-2026', side: 'no', theme: 'btc', end: '2027-01-01' },
  { symbol: 'WILL_NICOLS_MADURO_BE_THE_LEADER_OF_VENE_B71919E5_YES.POLYMARKET', slug: 'will-nicols-maduro-be-the-leader-of-venezuela-end-of-2026', side: 'yes', theme: 'maduro', end: '2027-01-01' },
  { symbol: 'WILL_THE_IRANIAN_REGIME_FALL_BY_THE_END_OF_2026_NO.POLYMARKET', slug: 'will-the-iranian-regime-fall-by-the-end-of-2026', side: 'no', theme: 'iran', end: '2027-01-01' },
  { symbol: 'WILL_THE_US_INVADE_IRAN_BEFORE_2027_NO.POLYMARKET', slug: 'will-the-us-invade-iran-before-2027', side: 'no', theme: 'iran', end: '2027-01-01' },
];

const TOTAL_CAP = 0.26;      // max fraction of equity deployed
const PER_NAME_CAP = 0.02;   // max fraction per contract
const THEME_CAP = 0.04;      // max fraction per correlated theme
const MIN_PRICE = 0.95, MAX_ASK = 0.9985;
const PROFIT_LOCK = 0.0015;  // +0.15% -> stop new buys, hold to resolution
const DD_STOP = -0.0035;     // -0.35% -> stop new buys
const BREAK_DROP = 0.06;     // favorite falls 6pts from avg cost -> exit name

let state = { counter: 0, locked: false, peakProfitPct: 0 };
try { state = { ...state, ...JSON.parse(fs.readFileSync(STATE_PATH, 'utf8')) }; } catch {}
const save = () => fs.writeFileSync(STATE_PATH, JSON.stringify(state, null, 1));
const log = (...a) => console.log(new Date().toISOString(), ...a);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(path, opts = {}) {
  const r = await fetch(API + path, { ...opts, headers: H });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${path} HTTP ${r.status} ${JSON.stringify(j).slice(0, 200)}`);
  return j;
}

async function gammaPrice(c) {
  const r = await fetch(`https://gamma-api.polymarket.com/markets?slug=${encodeURIComponent(c.slug)}`,
    { headers: { 'user-agent': 'arca-bot/1.0' } });
  const arr = await r.json();
  const m = Array.isArray(arr) ? arr[0] : null;
  if (!m || m.closed) return null;
  const yesBid = Number(m.bestBid), yesAsk = Number(m.bestAsk);
  if (!(yesBid > 0) || !(yesAsk > 0)) return null;
  return c.side === 'yes'
    ? { bid: yesBid, ask: yesAsk }
    : { bid: 1 - yesAsk, ask: 1 - yesBid };
}

async function order(symbol, side, qty, limitPrice) {
  state.counter += 1; save();
  const cid = `mf1.${COMMIT8}.${state.counter}`;
  if (DRY) { log('DRY order', cid, side, symbol, qty, '@', limitPrice); return null; }
  const body = {
    client_order_id: cid, symbol, asset_class: 'prediction', side,
    type: 'limit', qty: String(qty), limit_price: String(limitPrice),
    time_in_force: 'gtc',
  };
  const r = await fetch(API + '/v1/orders', { method: 'POST', headers: H, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  log('order', cid, side, symbol, qty, '@', limitPrice, '->', r.status,
    j.order ? `${j.order.id} ${j.order.status}` : JSON.stringify(j).slice(0, 160));
  await sleep(1200);
  return j;
}

async function tick() {
  const now = new Date();
  const minsLeft = Math.round((RACE_END - now) / 60000);
  const acct = await api('/v1/account');
  const equity = Number(acct.equity), fees = Number(acct.fees_total || 0);
  const profitPct = equity / 100000 - 1;
  state.peakProfitPct = Math.max(state.peakProfitPct, profitPct);
  if (profitPct >= PROFIT_LOCK) state.locked = true;
  save();
  const pos = (await api('/v1/positions')).positions || [];
  const held = new Map(pos.map((p) => [p.symbol, p]));
  const exposure = pos.reduce((s, p) => s + Math.abs(Number(p.market_value || 0)), 0);
  log(`tick equity=$${equity.toFixed(2)} profit=${(profitPct * 100).toFixed(3)}% fees=$${fees.toFixed(2)} exposure=$${exposure.toFixed(0)} positions=${pos.length} locked=${state.locked} minsLeft=${minsLeft}`);

  // Flatten everything shortly before race close.
  if (minsLeft <= 90) {
    for (const p of pos) {
      const qty = Math.abs(Number(p.qty));
      if (qty >= 5) await order(p.symbol, 'sell', qty.toFixed(2), '0.001');
    }
    return;
  }

  // Thesis-break / take-profit exits on held names.
  for (const c of CANDIDATES) {
    const p = held.get(c.symbol);
    if (!p) continue;
    const q = await gammaPrice(c).catch(() => null);
    if (!q) continue;
    const avg = Number(p.avg_cost || 0);
    if (avg > 0 && q.bid < avg - BREAK_DROP) {
      log('thesis break exit', c.symbol, 'bid', q.bid.toFixed(3), 'avg', avg);
      await order(c.symbol, 'sell', Math.abs(Number(p.qty)).toFixed(2), Math.max(0.001, q.bid - 0.01).toFixed(3));
    } else if (q.bid >= 0.9985 && c.end > '2027-01-02') {
      // Post-window resolution already converged: lock it in.
      log('converged exit', c.symbol, 'bid', q.bid.toFixed(3));
      await order(c.symbol, 'sell', Math.abs(Number(p.qty)).toFixed(2), q.bid.toFixed(3));
    }
  }

  if (state.locked || profitPct <= DD_STOP) { log('no new buys (lock/dd)'); return; }

  // Deploy into favorites up to caps. One pass per tick, anti-churn.
  const themeExposure = {};
  for (const c of CANDIDATES) {
    const p = held.get(c.symbol);
    if (p) themeExposure[c.theme] = (themeExposure[c.theme] || 0) + Math.abs(Number(p.market_value || 0));
  }
  let deployed = exposure;
  for (const c of CANDIDATES) {
    if (deployed >= TOTAL_CAP * equity) break;
    if (held.has(c.symbol)) continue;
    if ((themeExposure[c.theme] || 0) >= THEME_CAP * equity) continue;
    const q = await gammaPrice(c).catch(() => null);
    if (!q) { log('no quote', c.symbol); continue; }
    const mid = (q.bid + q.ask) / 2;
    if (mid < MIN_PRICE || q.ask > MAX_ASK) { log('skip price', c.symbol, mid.toFixed(3), q.ask.toFixed(3)); continue; }
    const budget = Math.min(PER_NAME_CAP * equity, THEME_CAP * equity - (themeExposure[c.theme] || 0), TOTAL_CAP * equity - deployed);
    const qty = Math.floor((budget / q.ask) * 100) / 100;
    if (qty < 5) continue;
    await order(c.symbol, 'buy', qty.toFixed(2), q.ask.toFixed(3));
    deployed += qty * q.ask;
    themeExposure[c.theme] = (themeExposure[c.theme] || 0) + qty * q.ask;
  }
}

log(`Arca Event Steady live commit8=${COMMIT8} dry=${DRY} raceEnd=${RACE_END.toISOString()}`);
await tick().catch((e) => log('tick error', e.message));
if (!ONCE) setInterval(() => tick().catch((e) => log('tick error', e.message)), TICK_MS);
