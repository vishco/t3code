// Stub CLIProxyAPI management API; state.json says what each key's accounts hold. Nothing is forwarded.
import http from 'node:http';
import fs from 'node:fs';
const R = process.argv[2];
const read = () => JSON.parse(fs.readFileSync(R + '/state.json', 'utf8'));
const account_delay = (state, key) => state.delays?.[key] ?? 0;
const send = (res, status, body) => { res.writeHead(status, {'content-type': 'application/json'}); res.end(JSON.stringify(body)); };
http.createServer(async (req, res) => {
  let raw = ''; for await (const chunk of req) raw += chunk;
  const key = (req.headers.authorization ?? '').replace('Bearer ', '');
  const state = read(), pool = state[key];
  if (!pool) return send(res, 401, {});
  const path = new URL(req.url, 'http://x').pathname;
  if (path.endsWith('/auth-files') && account_delay(state, key)) await new Promise((r) => setTimeout(r, account_delay(state, key)));
  if (path.endsWith('/auth-files')) return send(res, 200, {files: Object.keys(pool).map((id) => ({id, auth_index: id, provider: pool[id].provider ?? 'codex', ...(id === 'anon.json' ? {} : {email: pool[id].email ?? id.replace('.json', '@example.test')}), id_token: {chatgpt_plan_type: 'pro', ...(pool[id].workspace ? {chatgpt_account_id: pool[id].workspace} : {})}}))});
  if (path.endsWith('/reset-quota')) return send(res, 200, {});
  if (!path.endsWith('/api-call')) return send(res, 404, {});
  const call = JSON.parse(raw), account = pool[call.auth_index];
  const reply = (body) => send(res, 200, {status_code: 200, body: JSON.stringify(body)});
  if (account.refuse) return send(res, 200, {status_code: 429, body: '{}'});
  const now = Date.now(), at = (h) => Math.floor(now / 1000) + h * 3600;
  if (call.url.endsWith('/consume')) {
    const credit = JSON.parse(call.data).credit_id, had = account.credits.includes(credit);
    fs.appendFileSync(R + '/hub.log', JSON.stringify({charged: account.email, credit, known: had}) + '\n');
    for (const p of Object.values(state)) for (const a of Object.values(p)) if (a.credits) a.credits = a.credits.filter((c) => c !== credit);
    fs.writeFileSync(R + '/state.json', JSON.stringify(state));
    return reply({code: had ? 'reset' : 'no_credit'});
  }
  if (call.url.endsWith('/rate-limit-reset-credits')) return reply({credits: account.credits.map((id, i) => ({id, status: 'available', reset_type: 'codex_rate_limits', expires_at: new Date(now + (20 + i) * 864e5).toISOString()}))});
  reply({plan_type: 'pro', rate_limit: {primary_window: {used_percent: account.used ?? 40, reset_at: at(3), limit_window_seconds: 18000}, secondary_window: {used_percent: 30, reset_at: at(90), limit_window_seconds: 604800}}});
}).listen(+process.argv[3], '0.0.0.0');
