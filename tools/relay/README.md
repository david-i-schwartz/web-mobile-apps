# The rooms relay

One small service that passes messages between devices in a room, for every game made with Manifest's rooms add-on (`core/rooms.js`). It keeps no messages, nicknames or accounts, and writes no logs. `worker.js` is all of it; its first comment says how devices talk to it and what it remembers while a room is open. GPL-3.0, like the rest of this repository.

It runs on the owner's own Cloudflare account, on the free Workers plan, as the Worker `manifest-rooms`.

## Put it online

It has been online since 31 December 2026, at `wss://manifest-rooms.david-i-schwartz.workers.dev`. The owner's AI assistant uploaded it through the Cloudflare connector, with the settings in `wrangler.jsonc`. It isn't linked to GitHub, so a change here goes online only when someone uploads it again, the same way or with `npx wrangler deploy` in this folder. No key or token goes in this repository (house rule N7).

If the address changes, put the new one, starting with `wss://`, in `ROOMS_RELAY` in `generate.js`, and release Manifest.

## Test it

```
npx wrangler dev --port 8787 --var "ORIGINS:http://127.0.0.1:8900"
node test.mjs ws://127.0.0.1:8787 http://127.0.0.1:8900
RELAY=ws://127.0.0.1:8787 python3 ../tests/rooms.py
```

`wrangler dev` runs the real worker in Cloudflare's own runtime, on this computer. Run the first line in another window.

## Limits

They are in `LIMITS` and `WHY` at the top of `worker.js`: 32 players in a room at most (each game sets its own cap), 8,000 characters a message, 10 messages a second from a player and 80 from the host. A room is forgotten when the host closes it, after 2 hours idle, or after 12 hours. Only the sites in `ORIGINS` in `wrangler.jsonc` may use it, so a game opened from a saved file can't open a room.
