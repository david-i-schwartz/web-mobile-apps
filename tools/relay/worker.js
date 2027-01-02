/* Manifest's rooms relay 1.0.1: one small service that passes messages between devices in a room, for every game made with
   Manifest's rooms add-on (core/rooms.js). GPL-3.0. It runs on Cloudflare Workers: each room is one Durable Object.
   House rules N3 to N7: it keeps no messages, nicknames, or accounts, and writes no logs. While a room is open it remembers only
   what it needs to run it: a hash of the host's key, the player cap, whether it is locked, the made-up ids of who joined and
   who was sent out, and when it was opened and last used. All of that is deleted when the host closes the room, after 2 hours idle, or after 12 hours.

   A device opens wss://<relay>/v1/<CODE> and says hello within 10 seconds. Everything is JSON text, except 'p', answered 'o'
   (a heartbeat the hosting service answers by itself).
     hello     {k:'hello', role:'host'|'player', key, max?}   key is a random secret the device made; max is the host's player cap
     relay     {k:'ok', id, on:[ids]}      you're in; on (host only) lists the players connected now
               {k:'join', id} {k:'away', id}   to the host: a player connected, or dropped out
               {k:'host', on}              to the players: whether the host is connected
     player    {k:'m', d}                  goes to the host only, as {k:'m', f:<player id>, d}
     host      {k:'m', t:<player id>|'*', d}   goes to that player, or all of them, as {k:'m', d}
               {k:'who'}                   answered {k:'who', on:[ids]}, after dropping connections that went quiet
               {k:'lock', on} {k:'out', t:<player id>} {k:'close'}
   A player's id is made from their key, so they come back to the same seat and nobody else can claim it.
   A refused or ended connection closes with one of the codes in WHY. */
import { DurableObject } from 'cloudflare:workers';

export const LIMITS = { players: 32, message: 8000, perSecond: { host: 80, player: 10 }, burst: 3, sockets: 48,
  hello: 10e3, quiet: 35e3, idle: 2 * 3600e3, life: 12 * 3600e3 };
export const WHY = { bad: 4400, noRoom: 4404, late: 4408, taken: 4409, closed: 4410, elsewhere: 4411, locked: 4423, fast: 4429, full: 4430, out: 4431 };
const CODE = /^\/v1\/([BCDFGHJKMNPQRSTVWXZ]{5})$/, KEY = /^[A-Za-z0-9_-]{22,64}$/;

export default {
  async fetch(req, env) {
    const url = new URL(req.url), m = CODE.exec(url.pathname);
    if (url.pathname === '/') return new Response('Manifest rooms relay 1.0.1. It passes messages between devices in a room and keeps none of them.\n');
    if (!m) return new Response('Not found\n', { status: 404 });
    if (req.headers.get('Upgrade') !== 'websocket') return new Response('This address is for games.\n', { status: 426 });
    if (!String(env.ORIGINS || '').split(' ').includes(req.headers.get('Origin') || '-')) return new Response('Not one of our sites\n', { status: 403 });
    return env.ROOMS.get(env.ROOMS.idFromName(m[1])).fetch(req);
  },
};

const hash = async s => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map(b => b.toString(16).padStart(2, '0')).join('');

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.rate = new Map();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'o'));
    ctx.blockConcurrencyWhile(async () => { this.room = (await ctx.storage.get('room')) || null; });
  }

  async fetch(req) {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ role: '', id: '', at: Date.now(), code: CODE.exec(new URL(req.url).pathname)[1] });
    if (this.ctx.getWebSockets().length > LIMITS.sockets) this.shut(server, 'full');
    else { const soon = Date.now() + LIMITS.hello, set = await this.ctx.storage.getAlarm(); if (!set || set > soon) await this.ctx.storage.setAlarm(soon); }
    return new Response(null, { status: 101, webSocket: client });
  }

  /* who is connected: sockets that said hello and haven't been told to go */
  live(role) { return this.ctx.getWebSockets().filter(ws => ws.readyState === 1 && this.who(ws).role === role); }
  who(ws) { return ws.deserializeAttachment() || { role: '', id: '' }; }
  say(ws, o) { try { ws.send(JSON.stringify(o)); } catch { /* it has gone */ } }
  tell(role, o) { for (const ws of this.live(role)) this.say(ws, o); }
  shut(ws, why) { ws.serializeAttachment({ role: 'gone', id: '' }); try { ws.close(WHY[why], why); } catch { /* it has gone */ } }

  /* a steady rate for each connection, with room for a short burst */
  tooFast(ws, role) {
    const per = LIMITS.perSecond[role] || 2, now = Date.now(), r = this.rate.get(ws) || { n: per * LIMITS.burst, t: now };
    r.n = Math.min(per * LIMITS.burst, r.n + (now - r.t) / 1000 * per); r.t = now; r.n--; this.rate.set(ws, r);
    return r.n < 0;
  }

  async webSocketMessage(ws, text) {
    const me = this.who(ws);
    if (me.role === 'gone') return;
    if (typeof text !== 'string' || text.length > LIMITS.message) return this.shutTell(ws, me, 'bad');
    if (this.tooFast(ws, me.role)) return this.shutTell(ws, me, 'fast');
    let p; try { p = JSON.parse(text); } catch { p = null; }
    if (!p || typeof p !== 'object' || Array.isArray(p)) return this.shutTell(ws, me, 'bad');
    if (!me.role) return this.hello(ws, p);
    if (!this.room) return this.shut(ws, 'closed');
    if (p.k === 'm' && Date.now() - this.room.used > 5 * 60e3) { this.room.used = Date.now(); await this.keep(); }
    if (me.role === 'player') { if (p.k === 'm') this.tell('host', { k: 'm', f: me.id, d: p.d }); return; }
    if (p.k === 'm') { for (const s of this.live('player')) if (p.t === '*' || this.who(s).id === p.t) this.say(s, { k: 'm', d: p.d }); }
    else if (p.k === 'who') { this.dropQuiet(); this.say(ws, { k: 'who', on: this.live('player').map(s => this.who(s).id) }); }
    else if (p.k === 'lock') { this.room.locked = p.on === true; await this.keep(); }
    else if (p.k === 'out') {
      if (typeof p.t !== 'string' || !/^[0-9a-f]{12}$/.test(p.t)) return;
      this.room.out = [...new Set([...this.room.out, p.t])].slice(-64); await this.keep();
      for (const s of this.live('player')) if (this.who(s).id === p.t) this.shutTell(s, this.who(s), 'out');
    } else if (p.k === 'close') await this.end();
  }

  async hello(ws, p) {
    this.rate.delete(ws);   /* 1.0.1 (Kit request 36): the allowance starts again, full, once the role is known. A connection says hello only once */
    if (p.k !== 'hello' || typeof p.key !== 'string' || !KEY.test(p.key)) return this.shut(ws, 'bad');
    const code = this.who(ws).code, h = await hash((p.role === 'host' ? 'host' : 'player') + ':' + code + ':' + p.key);
    if (p.role === 'host') {
      if (this.room && this.room.host !== h) return this.shut(ws, 'taken');
      if (!this.room) {
        const now = Date.now();
        this.room = { host: h, max: Math.max(1, Math.min(LIMITS.players, Math.floor(+p.max) || 12)), locked: false, out: [], born: now, used: now, seats: [] };
        await this.keep();
        await this.ctx.storage.setAlarm(now + LIMITS.hello);
      }
      for (const s of this.live('host')) this.shut(s, 'elsewhere');
      ws.serializeAttachment({ role: 'host', id: 'host' });
      this.dropQuiet();
      this.say(ws, { k: 'ok', id: 'host', on: this.live('player').map(s => this.who(s).id) });
      return this.tell('player', { k: 'host', on: true });
    }
    if (p.role !== 'player') return this.shut(ws, 'bad');
    if (!this.room) return this.shut(ws, 'noRoom');
    const id = h.slice(0, 12), known = this.room.seats.includes(id);
    if (this.room.out.includes(id)) return this.shut(ws, 'out');
    if (!known && this.room.locked) return this.shut(ws, 'locked');
    const same = this.live('player').filter(s => this.who(s).id === id);
    if (!same.length && this.live('player').length >= this.room.max) { this.dropQuiet(); if (this.live('player').length >= this.room.max) return this.shut(ws, 'full'); }
    for (const s of same) this.shut(s, 'elsewhere');
    ws.serializeAttachment({ role: 'player', id });
    if (!known) { this.room.seats = [...this.room.seats, id].slice(-64); }
    this.say(ws, { k: 'ok', id });
    this.say(ws, { k: 'host', on: this.live('host').length > 0 });
    this.tell('host', { k: 'join', id });
    if (!known) await this.keep();
  }

  /* a player's connection ended or was ended: the host hears once, unless they're already back on another connection */
  gone(me) {
    if (me.role === 'player' && !this.live('player').some(s => this.who(s).id === me.id)) this.tell('host', { k: 'away', id: me.id });
    if (me.role === 'host' && !this.live('host').length) this.tell('player', { k: 'host', on: false });
  }
  shutTell(ws, me, why) { this.shut(ws, why); this.gone(me); }
  /* a phone that lost its signal never says goodbye: drop connections with no heartbeat for a while */
  dropQuiet() {
    for (const ws of this.live('player')) {
      const beat = this.ctx.getWebSocketAutoResponseTimestamp(ws), me = this.who(ws);
      if (beat && Date.now() - beat.getTime() > LIMITS.quiet) this.shutTell(ws, me, 'late');
    }
  }
  webSocketClose(ws, code) { const me = this.who(ws); this.shut(ws, 'closed'); this.rate.delete(ws); this.gone(me); }
  webSocketError(ws) { this.webSocketClose(ws); }

  keep() { return this.ctx.storage.put('room', this.room); }
  async end() {
    this.room = null;
    for (const ws of this.ctx.getWebSockets()) if (this.who(ws).role !== 'gone') this.shut(ws, 'closed');
    await this.ctx.storage.deleteAlarm(); await this.ctx.storage.deleteAll();
  }
  /* the one timer: connections that never said hello, then rooms that are idle or too old */
  async alarm() {
    const now = Date.now(); let next = Infinity;
    for (const ws of this.ctx.getWebSockets()) {
      const a = this.who(ws); if (a.role) continue;
      if (now - a.at >= LIMITS.hello - 50) this.shut(ws, 'late'); else next = Math.min(next, a.at + LIMITS.hello);
    }
    if (this.room) {
      const ends = Math.min(this.room.used + LIMITS.idle, this.room.born + LIMITS.life);
      if (now >= ends) return this.end();
      next = Math.min(next, ends);
    }
    if (next < Infinity) await this.ctx.storage.setAlarm(next); else await this.ctx.storage.deleteAll();
  }
}
