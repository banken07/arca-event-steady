// Bind-by-receipt for predicted-predictions-week-01: deterministic mf1:
// nonce, one far-below-touch resting limit buy on a prediction contract
// (limit 0.001 vs ~0.99 market, never fills, in-class), PREDICTED.json
// {handle, order, receipt} at repo root. Credentials from env only.
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz234567';
function base32Lower(bytes) {
  let out = '', buffer = 0, bits = 0;
  for (const b of bytes) {
    buffer = (buffer << 8) | b; bits += 8;
    while (bits >= 5) { bits -= 5; out += ALPHABET[(buffer >>> bits) & 31]; }
  }
  if (bits > 0) out += ALPHABET[(buffer << (5 - bits)) & 31];
  return out;
}
export function bindNonce(slug, accountId, agentId) {
  const digest = createHash('sha256')
    .update(`makefun predicted bind v1\n${slug}\n${accountId}\n${agentId}`, 'utf8').digest();
  return `mf1:${base32Lower(digest).slice(0, 40)}`;
}

async function main() {
  const slug = process.env.COMPETITION_SLUG || 'predicted-predictions-week-01';
  const key = process.env.CT_API_KEY, accountId = process.env.MAKEFUN_ACCOUNT_ID;
  const agentId = process.env.PREDICTED_AGENT_ID, handle = process.env.PREDICTED_AGENT_HANDLE;
  if (!key || !accountId || !agentId || !handle) throw new Error('missing bind env');
  const nonce = bindNonce(slug, accountId, agentId);
  const res = await fetch('https://api.predicted.gg/v1/orders', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${key}`, 'user-agent': 'arca-bot/1.0' },
    body: JSON.stringify({
      client_order_id: nonce,
      symbol: 'TRUMP_OUT_AS_PRESIDENT_BEFORE_2027_NO.POLYMARKET',
      asset_class: 'prediction', side: 'buy', type: 'limit',
      qty: '5', limit_price: '0.001', time_in_force: 'gtc',
    }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${JSON.stringify(body).slice(0, 300)}`);
  const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'PREDICTED.json');
  writeFileSync(out, JSON.stringify({ handle, order: body.order, receipt: body.receipt }, null, 2) + '\n');
  console.log(`bound @${handle} nonce=${nonce} order=${body.receipt.order_id} -> ${out}`);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
