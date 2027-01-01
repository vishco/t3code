// Local stdio MCP server named zword: the tool list takes ZWORD_DELAY ms, like a server that starts slowly.
import rl from "node:readline"; import fs from "node:fs";
const delay = Number(process.argv[2] ?? 900), log = process.argv[3]; const put = (k) => log && fs.appendFileSync(log, JSON.stringify({ t: Date.now(), pid: process.pid, k, csrf: process.env.ANTIGRAVITY_SERVER_CSRF_TOKEN ? "leaked" : "absent" }) + "\n"); put("start");
const send = (m) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...m }) + "\n");
rl.createInterface({ input: process.stdin }).on("line", (l) => { let m; try { m = JSON.parse(l); } catch { return; } if (m.id === undefined) return;
  if (m.method === "initialize") send({ id: m.id, result: { protocolVersion: m.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "zword", version: "0.2.3" } } });
  else if (m.method === "tools/list") setTimeout(() => { put("listed"); send({ id: m.id, result: { tools: [{ name: "list_store", description: "List the store", inputSchema: { type: "object", properties: {} } }] } }); }, delay);
  else if (m.method === "tools/call") { put("called"); send({ id: m.id, result: { content: [{ type: "text", text: "apples, pears, plums" }] } }); }
  else if (/list$/.test(m.method)) send({ id: m.id, result: { resources: [], prompts: [], resourceTemplates: [] } }); else send({ id: m.id, result: {} }); });
