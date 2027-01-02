/* Checks for the rooms relay: the real worker, run by Cloudflare's own local runtime.
     npx wrangler dev --port 8787 --var "ORIGINS:http://127.0.0.1:8900"      (in this folder)
     node test.mjs ws://127.0.0.1:8787 http://127.0.0.1:8900
   Add "short" at the end when the relay runs with short time limits (hello 2 s, idle 6 s), to check that rooms are
   forgotten. The local runtime can take 10 s to drop a connection its timer closed, so this part waits longer. */
const [BASE = 'ws://127.0.0.1:8787', ORIGIN = 'http://127.0.0.1:8900', MODE = ''] = process.argv.slice(2);
let bad = 0; const check = (ok, what) => { console.log((ok ? 'ok ' : 'FAIL ') + what); if (!ok) bad++; };
const wait = ms => new Promise(r => setTimeout(r, ms));
const L = 'BCDFGHJKMNPQRSTVWXZ', code = () => Array.from({ length: 5 }, () => L[Math.floor(Math.random() * 19)]).join('');
const key = () => Array.from({ length: 32 }, () => 'abcdefgh23456789'[Math.floor(Math.random() * 16)]).join('');
function dev(c, origin = ORIGIN) {
  const ws = new WebSocket(BASE + '/v1/' + c, { headers: { Origin: origin } }), d = { ws, got: [], shut: 0, opened: false };
  ws.onmessage = e => d.got.push(e.data === 'o' ? 'o' : JSON.parse(e.data)); ws.onclose = e => { d.shut = e.code; };
  d.ready = new Promise(r => { ws.onopen = () => { d.opened = true; r(); }; ws.onerror = () => r(); });
  d.say = o => ws.send(typeof o === 'string' ? o : JSON.stringify(o));
  d.until = async (f, ms = 3000) => { const end = Date.now() + ms; while (Date.now() < end) { const x = d.got.find(f); if (x) return x; await wait(15); } return null; };
  d.end = async (ms = 3000) => { const end = Date.now() + ms; while (!d.shut && Date.now() < end) await wait(15); return d.shut; };
  return d;
}
async function enter(c, role, k = key(), more = {}) { const d = dev(c); await d.ready; d.say({ k: 'hello', role, key: k, ...more }); d.ok = await d.until(p => p.k === 'ok'); d.key = k; return d; }

if (MODE === 'short') {
  const c = code(), mute = dev(c); await mute.ready;
  check(await mute.end(15000) === 4408, 'a connection that never says hello is closed');
  const h = await enter(c, 'host'), p = await enter(c, 'player');
  check(await h.end(20000) === 4410 && await p.end(5000) === 4410, 'an idle room closes for everyone');
  check((await enter(c, 'player')).shut === 4404 || (await (await enter(c, 'player')).end()) === 4404, 'and is forgotten');
} else {
  const c = code();
  let x = await enter(c, 'player'); check(await x.end() === 4404, 'joining a code with no room is refused');
  x = dev(c, 'https://example.com'); await x.ready; check(!x.opened, 'another site can’t use the relay');
  x = dev('ABCDE'); await x.ready; check(!x.opened, 'a malformed code is refused');
  x = dev(c); await x.ready; x.say('not json'); check(await x.end() === 4400, 'nonsense before hello is refused');

  const h = await enter(c, 'host', key(), { max: 3 }); check(h.ok && h.ok.on.length === 0, 'a host opens a room');
  x = await enter(c, 'host'); check(await x.end() === 4409, 'another host can’t take the code');
  const a = await enter(c, 'player'), b = await enter(c, 'player');
  check(a.ok && b.ok && a.ok.id !== b.ok.id && /^[0-9a-f]{12}$/.test(a.ok.id), 'two players join, each with their own id');
  check(await h.until(p => p.k === 'join' && p.id === a.ok.id) && await h.until(p => p.k === 'join' && p.id === b.ok.id), 'the host hears about both');

  a.say({ k: 'm', f: b.ok.id, t: b.ok.id, d: { move: 1 } });
  const m = await h.until(p => p.k === 'm'); check(m && m.f === a.ok.id && m.d.move === 1, 'a move reaches the host under the sender’s real id, whatever it claims');
  await wait(100); check(!b.got.some(p => p.k === 'm'), 'a player can’t send to another player');
  h.say({ k: 'm', t: b.ok.id, d: 'secret' }); await b.until(p => p.d === 'secret'); await wait(80);
  check(b.got.some(p => p.d === 'secret') && !a.got.some(p => p.d === 'secret'), 'a private view goes to one player only');
  h.say({ k: 'm', t: '*', d: 'all' }); check(await a.until(p => p.d === 'all') && await b.until(p => p.d === 'all'), 'the host can tell everyone');
  a.say({ k: 'close' }); a.say({ k: 'out', t: b.ok.id }); a.say({ k: 'lock', on: true }); await wait(150); check(!b.shut && !h.shut, 'a player can’t use the host’s controls');
  a.say('p'); check(await a.until(p => p === 'o'), 'the heartbeat is answered');

  const b2 = await enter(c, 'player', b.key); check(b2.ok.id === b.ok.id && await b.end() === 4411, 'the same player on a new connection keeps their seat, and the old one ends');
  await wait(100); check(!h.got.some(p => p.k === 'away'), 'and the host isn’t told they left');
  a.ws.close(); check(await h.until(p => p.k === 'away' && p.id === a.ok.id), 'the host hears when a player drops out');
  h.got.length = 0; const a2 = await enter(c, 'player', a.key); check(a2.ok.id === a.ok.id && await h.until(p => p.k === 'join' && p.id === a.ok.id), 'and when they come back to the same seat');
  h.say({ k: 'who' }); const w = await h.until(p => p.k === 'who'); check(w && w.on.length === 2, 'the host can ask who is here');
  const c3 = await enter(c, 'player'); check(!!c3.ok, 'a third player fits'); x = await enter(c, 'player'); check(await x.end() === 4430, 'a fourth is told the room is full');

  h.say({ k: 'out', t: c3.ok.id }); check(await c3.end() === 4431, 'the host sends a player out'); x = await enter(c, 'player', c3.key); check(await x.end() === 4431, 'who can’t come back in');
  h.say({ k: 'lock', on: true }); await wait(80); x = await enter(c, 'player'); check(await x.end() === 4423, 'a locked room takes no one new');
  a2.ws.close(); await wait(80); const a3 = await enter(c, 'player', a.key); check(!!a3.ok, 'but its own players can come back');

  h.ws.close(); check(await b2.until(p => p.k === 'host' && p.on === false), 'the players hear when the host drops out');
  b2.got.length = 0; const h2 = await enter(c, 'host', h.key); check(h2.ok && h2.ok.on.length === 2 && await b2.until(p => p.k === 'host' && p.on), 'the host comes back to the same room, with its players');

  // 1.0.1 (Kit request 36): a host that comes back may send its full burst at once, in the same moment as hello
  h2.ws.close(); await wait(100); const h3 = dev(c); await h3.ready; h3.say({ k: 'hello', role: 'host', key: h.key }); b2.got.length = 0;
  for (let i = 0; i < 100; i++) h3.say({ k: 'm', t: b2.ok.id, d: { n: i } });
  check(await b2.until(p => p.d && p.d.n === 99) && !h3.shut, 'a host that comes back can answer everyone at once');

  a3.say('x'.repeat(8001)); check(await a3.end() === 4400, 'an oversized message ends the connection');
  for (let i = 0; i < 60; i++) if (b2.ws.readyState === 1) b2.say({ k: 'm', d: i }); check(await b2.end() === 4429, 'a flood ends the connection');
  const h2n = h3.got.filter(p => p.k === 'm').length; check(h2n <= 35 && !h3.shut, `and the host got at most the burst (${h2n})`);
  const last = await enter(c, 'player', b.key); h3.say({ k: 'close' }); check(await last.end() === 4410 && await h3.end() === 4410, 'closing the room ends it for everyone');
  x = await enter(c, 'player', b.key); check(await x.end() === 4404, 'and the relay forgets it');
}
console.log(bad ? `${bad} failed.` : 'All checks passed.'); process.exit(bad ? 1 : 0);
