"""Checks for the rooms add-on (core/rooms.js), on a small game made from a spec.
    python3 tests/rooms.py                      rooms between tabs (needs Node, and Playwright with Chromium)
    RELAY=ws://127.0.0.1:8787 python3 tests/rooms.py     and through a relay running here: in relay/, run
        npx wrangler dev --port 8787 --var "ORIGINS:http://127.0.0.1:8900"
PORT (8900) is where this test serves the game: the relay must allow that address.
For the live relay, which takes only the real site, set SITE too: the browser then shows the test game as a page of that
site (nothing is published). Use RELAY=wss://<the relay> SITE=https://david-i-schwartz.github.io"""
import functools, http.server, json, os, pathlib, subprocess, tempfile, threading
from playwright.sync_api import sync_playwright

KIT = pathlib.Path(__file__).resolve().parent.parent
TMP = pathlib.Path(tempfile.mkdtemp())
RELAY, PORT, SITE = os.environ.get('RELAY', ''), int(os.environ.get('PORT', '8900')), os.environ.get('SITE', '')
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', PORT), functools.partial(Quiet, directory=str(TMP)))
threading.Thread(target=srv.serve_forever, daemon=True).start()
URL = SITE + '/rooms-check.html' if SITE else f'http://127.0.0.1:{PORT}/g.html'
fails = []
def check(ok, what):
    print(('ok ' if ok else 'FAIL ') + what)
    if not ok: fails.append(what)

CODE = """const g=cv.getContext('2d');let st='menu';window.R=ROOMS;window.L=[];
const log=n=>(...a)=>window.L.push([n,...a]);
window.ON={};for(const n of['open','msg','join','away','host','lost','closed'])window.ON[n]=log(n);
GAME.start=()=>{st='play';showPanel(null)};GAME.inPlay=()=>st==='play';GAME.toMenu=()=>{st='menu'};GAME.update=()=>{};
GAME.draw=()=>{g.setTransform(DPR,0,0,DPR,0,0);g.fillStyle='#345';g.fillRect(0,0,W,H)};GAME.how=()=>'<p>How</p>';
"""
parts = TMP / 'parts'; parts.mkdir()
(parts / 'spec.json').write_text(json.dumps({'kind': 'game', 'code': 'ROOM', 'name': 'Room Test', 'homeUrl': 'https://example.com/room/',
                                            'rooms': {'max': 3, **({'relay': RELAY} if RELAY else {})}}))
(parts / 'app-code.js').write_text(CODE)
subprocess.run(['node', str(KIT / 'build-parts.js'), str(parts), str(TMP / 'g.html')], check=True, capture_output=True)

def got(p, js, ms=6000):
    try: p.wait_for_function(js, timeout=ms); return True
    except Exception: return False
def context(b):
    c = b.new_context()
    if SITE: c.route(SITE + '/**', lambda r: r.fulfill(path=str(TMP / 'g.html'), content_type='text/html') if '/rooms-check.html' in r.request.url else r.abort())
    return c
has = lambda n, more='true': f"L.some(e=>e[0]==='{n}'&&{more})"

def run(b, way):
    print(f'-- {way}')
    errors, socks = [], []
    shared = context(b)
    def page():
        p = (shared if way == 'tabs' else context(b)).new_page()
        p.on('pageerror', lambda e: errors.append(str(e))); p.on('websocket', lambda w: socks.append(w.url))
        p.add_init_script('{const O=WebSocket;window.WebSocket=class extends O{constructor(u){super(u);window.__drop=()=>{const f=this.onclose;this.onclose=null;this.close();f.call(this,{code:1006})}}}}')
        p.goto(URL); return p
    h, a, c = page(), page(), page()
    w = json.dumps(way)
    check(h.evaluate(f"(()=>{{try{{R.host({{way:{w},on:ON}});return false}}catch(e){{return /N2/.test(e.message)}}}})()"), 'a room can’t open before the notice is agreed to')
    n = h.evaluate(f"R.notice('nicknames',{w})")
    check('nicknames' in n and ((RELAY.split('//')[-1] in n) if way == 'relay' else ('Nothing leaves this computer' in n)), 'the notice says what goes and where')
    check(not socks, 'nothing touches the network before a room is opened')
    h.evaluate(f"R.agree();R.host({{way:{w},on:ON}})")
    check(got(h, has('open')), 'the host opens a room'); code = h.evaluate('R.code')
    check(len(code) == 5 and h.evaluate('R.invite()') == 'https://example.com/room/#room=' + code, 'with a 5-letter code and an invite link')
    join = lambda p: p.evaluate(f"R.agree();R.join('{code[:2].lower()} {code[2:]}',{{way:{w},on:ON}})")
    join(a); join(c)
    check(got(a, has('open')) and got(c, has('open')) and got(h, 'R.here.length===2'), 'two players join, typing the code in small letters with a space')
    ia, ic = a.evaluate('R.id'), c.evaluate('R.id')
    a.evaluate("R.send({pick:3})"); check(got(h, has('msg', f"e[1].pick===3&&e[2]==='{ia}'")), 'a move reaches the host with who sent it')
    h.evaluate(f"R.send({{hand:'x'}},'{ic}')"); check(got(c, has('msg', "e[1].hand==='x'")) and not a.evaluate(has('msg')), 'a private view reaches only its player')
    check(h.evaluate("(()=>{try{R.send('x'.repeat(9000),'*');return false}catch(e){return true}})()"), 'a message that is too long is refused before it is sent')
    a.reload(); check(a.evaluate('R.saved()&&R.saved().code') == code, 'after a reload the player’s place is remembered')
    check(got(h, has('away', f"e[1]==='{ia}'")), 'the host saw them drop out')
    h.evaluate('L.length=0'); a.evaluate('R.resume(ON)')
    check(got(a, has('open')) and got(h, has('join', f"e[1]==='{ia}'")) and a.evaluate('R.id') == ia, 'and they come back to the same seat')
    a.evaluate('L.length=0'); h.reload(); check(got(a, has('host', 'e[1]===false')), 'the players hear when the host’s page reloads')
    h.evaluate('R.resume(ON)'); check(got(h, 'R.here.length===2') and h.evaluate('R.code') == code and got(a, has('host', 'e[1]===true')), 'and the host comes back to the same room, with both players')
    a.evaluate("R.send('after')"); check(got(h, has('msg', "e[1]==='after'")), 'and play goes on')
    h.evaluate('R.lock(true)'); d = page(); h.wait_for_timeout(150); join(d); check(got(d, has('closed', 'e[1]===4423')), 'a locked room takes no one new, and says so')
    h.evaluate(f"R.out('{ic}')"); check(got(c, has('closed', 'e[1]===4431')) and got(h, 'R.here.length===1'), 'the host can send a player out')
    if way == 'relay':
        # Kit request 36: the host comes back and answers at once with far more than a new connection may send in one go
        a.evaluate('L.length=0')
        h.evaluate("void (window.ON.open=c=>{L.push(['open',c]);for(let i=0;i<60;i++)R.send({n:i},'*')})"); h.evaluate('L.length=0')
        h.evaluate('window.__drop()')
        check(got(h, has('lost')) and got(h, has('open'), 15000), 'the host drops out and comes back')
        check(got(a, "L.filter(e=>e[0]==='msg').length===60", 15000) and a.evaluate("L.filter(e=>e[0]==='msg').every((e,i)=>e[1].n===i)"), 'its 60 messages at once all arrive, in order')
        check(h.evaluate("L.filter(e=>e[0]==='lost').length") == 1 and h.evaluate('R.up'), 'and it isn’t cut off again')
        a.evaluate('window.__drop()'); a.evaluate("for(let i=0;i<18;i++)R.send({q:i})"); h.evaluate('L.length=0;void (window.ON.open=()=>{})'); a.evaluate('L.length=0')
        check(got(h, "L.filter(e=>e[0]==='msg'&&e[1].q>=0).length===18", 20000) and not a.evaluate(has('lost')), 'a player’s 18 waiting moves all arrive, and they stay in')
        a.evaluate('L.length=0'); a.context.set_offline(True)
        a.evaluate("window.__ws=1")
        h.evaluate('L.length=0')
        # Chromium keeps an open socket when a page goes offline, so end it the way a lost signal would: the heartbeat gives up
        check(got(a, has('lost'), 45000), 'a player whose signal goes is told the room was lost')
        a.evaluate("R.send('queued')"); a.context.set_offline(False)
        check(got(a, has('open'), 15000) and got(h, has('msg', "e[1]==='queued'")), 'and when it is back, the room is too, with the move they made meanwhile')
    d.evaluate("L.length=0"); h.evaluate('R.leave()')
    check(got(a, has('closed', 'e[1]===4410&&/host closed/.test(e[2])')) and h.evaluate('!R.saved()') and a.evaluate('!R.saved()'), 'closing the room tells everyone and forgets it')
    join(d); check(got(d, has('closed', 'e[1]===4404')), 'a closed room can’t be joined')
    check(errors == [], 'no script errors ' + str(errors[:2])); check(way == 'relay' or not socks, 'and no network use between tabs') if way == 'tabs' else check(all(u.startswith(RELAY + '/v1/') for u in socks), 'and only the relay was contacted')

with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': '/opt/pw-browsers/chromium'} if os.path.exists('/opt/pw-browsers/chromium') else {}))
    run(b, 'tabs')
    if RELAY: run(b, 'relay')
    else: print('No RELAY given, so rooms were checked between tabs only.')
    pg = context(b).new_page(); pg.goto(URL + '#room=bcdfg'); check(pg.evaluate('R.invited()') == 'BCDFG', 'an invite link carries the code')
    if RELAY:
        pg.evaluate("const O=WebSocket;window.WebSocket=function(u){return new O('ws://127.0.0.1:9/')}"); pg.evaluate("R.agree();R.host({way:'relay',on:ON})")
        check(got(pg, has('closed', "/can’t be reached. You can still play around one device/.test(e[2])"), 15000), 'with the relay switched off, it says so and offers one-device play (N1)')
    b.close()
print('All checks passed.' if not fails else f'{len(fails)} failed: ' + '; '.join(fails)); raise SystemExit(bool(fails))
