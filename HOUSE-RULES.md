# House rules

These are the rules for FIG, BIG, every app and game made with Manifest (called HTML App Generator until December 2026), and CIG. Any AI assistant (Claude, ChatGPT, Gemini, Qwen or another) and any person working on these products should follow them. Nothing here depends on one AI.

Rules 1 to 18 are written for single-file HTML apps. A product of another kind follows them too, except where its own section at the end of this file changes one. Each repository's `AGENTS.md` says which section applies to it. This file is the same in every repository that carries it and in RIT Drive `Claude Apps`: change it in one place, then copy it to the others.

## The app

1. **One HTML file.** No server, no build step to run it, no network calls. Nothing is loaded from outside: all code, fonts, and pictures are inline. Free code by others may be carried inside the file, as rule 3 says. Two exceptions. An **optional AI helper** that the person turns on and points at an AI service they choose (a campus AI gateway, a model on their own computer, or a commercial API). The app works fully without it, contacts nothing until the person sets it up, says plainly what it sends and where, and keeps any key in that browser only. Such an app may also look for a settings file in its own folder (for example Mechanics Overlay Tutorial's `ai-config.json`), so a school can point every copy at one AI. And **getting a file from a link the person pastes** (Torah Tutor's Dropbox links): the app contacts that one file server only when the person taps to get the file, says which server it asks, sends nothing of its own, and offers a by-hand way if the server refuses.
2. **Works without any AI.** The file runs by itself in any modern browser, on a phone or a computer, with no account and no AI. Hosting inside Claude is a convenience, not a requirement.
3. **No other apps' code or assets.** Don't take code, pictures, fonts or colour lists from other apps or sites unless they are explicitly offered free, and credit them in Credits. Colour data is either made for the app or comes from a source that offers it free. Code by others, such as a physics engine, may be carried inside the file only if its licence allows sharing it under this site's GPL-3.0, it makes no network calls, and the app can't reasonably do without it. Credits gives its name, version, and licence, and the file carries the licence text.
4. **Everything stays in the browser.** Nothing is uploaded. All the apps on a site share one web address, so they share the browser's storage: every key starts with the app's own prefix, so no app can read or overwrite another's. The prefix is the short name and a colon (`fig:`). An app that already uses a different unique prefix lists it in `tools/tests/house-rules.json` instead of renaming it, so saved work isn't lost. An app that runs another app inside it (like the generator's preview) seals that copy off so it can't touch the real app's storage. Storage is best effort, and the app says plainly when the browser isn't keeping work. Two apps made as a pair (Torah Tutor and Torah Tutor Teacher) may hand work to each other, only when the person taps to do it, and say so on the button.
5. **Files the person saves** go through `saveFile(name, blob, messageElement)`. It uses the host's download prompt where there is one and an ordinary download everywhere else.
6. **Phone first.** It works at 380 px wide and nothing needs hover. Every control's tap area (the part that responds to a tap) is at least 44 × 44 px; it can be bigger than what's drawn, so a small-looking ? is fine. No exceptions for crowded screens: if things don't fit at 44, change the design (fewer at once, tap to open bigger controls, scrolling) rather than shrink them. A screen that fails today gets a dated deadline in the checker's settings, at most 90 days out. Light and dark mode both work.
7. **Plain words and access for everyone.** Short, plain interface text. Every control has a label, changes are announced to screen readers, focus is visible, and the keyboard works on the grid.
8. **Old work keeps opening.** Project files and saved settings from earlier versions still open. New fields get defaults, and everything read from a file or from storage is checked and tidied first.
9. **Every version says what changed.** Raise the version, set the date, and add a line to This Version, under About. Add credits and Learn the Ideas links for new ideas.

10. **One way of laying out the page.** Section headings are in Title Case ("Save and Open", "Learn the Ideas"). Every section with a heading folds up; reference sections start closed. Tapping a heading opens or closes its section, and the app remembers how each one was left. Learn the Ideas, On Your Phone, This Version and Credits sit inside one section called About, at the end, which starts closed; inside it they fold up too, with smaller headings that are still 44 px to tap, and start closed. The help by the grid is one tip in labelled parts (placing cells, Sizing, then Views when the app has views), and a ? beside the zoom buttons opens the same tip, centred on them. A section's ? help starts by saying what the section is or does, in plain words. A view that needs a setting (BIG's Heights needs Relief) says so where it shows and offers to turn it on. Getting a picture in works the same everywhere: one Choose image button at a time (on the grid until there is a picture, then Choose another image in the panel), a paste box beside it because some viewers block file pickers, and picture messages shown under the button. Compare, under the grid, slides the picture over the result. Every page of a site has one bar at the top, the same everywhere: the way back, then the page's own buttons or the app's name, then Share. It is added when the site is built, so an app's own file doesn't carry it. Share sends the page's public address and nothing else; a private site or app has no Share. Inside the launcher, the refresh button joins the bar, so nothing floats over the page. A site's logo sits at the left end of its front page's bar, and marks the way back on its other pages. Nothing repeats at the bottom.

## Apps made with Manifest

11. **Own code goes only in the APP sections** (APP CSS, APP STAGE, APP PANELS, APP CODE). The core is shared by every app: improve it in the generator's kit, then upgrade the apps.
12. **The spec is the source of truth** for name, version, colours, sizes, changes, credits and learn links. It's the `app-spec` block at the top of the file.

## Testing and publishing

13. **Test before publishing**, on a phone-sized and a desktop-sized window, in light and dark mode, with no console errors. Check: a picture through every step, editing with undo, mark placed, saving and reopening a project file, an older project file, saving a picture and a list, and a reload. `house_rules.py` runs on every app on every push. A known failure can get a deadline (a dated waiver, at most 90 days, with a count so new problems still fail). New failures block the push.
14. **Independent testing.** When it matters, have a different AI from the one that built the app test it, using the generator's test brief. Fix what it finds, or say why not.
15. **Where files live.** Each app has its own folder under `Claude Apps` on the owner's RIT Google Drive. It holds the master app file, its spec, notes, plans and the build kit if there is one. Older versions go in an `Archive` folder inside it.
16. **Phones and tablets use a web address.** iPhones and iPads can't run an app from a file, so the public copies live on GitHub Pages, on the site *Web & Mobile Apps* (repository `web-mobile-apps`), one folder per app, built with the generator's `site` command. That repository is public: apps only, no notes or plans. Each app shows the taps that put it on the Home Screen, and its spec's `homeUrl` points a phone's file preview to the right address.
17. **Keep the site in step.** Publishing a new version of an app (to Drive, a Claude page or anywhere else) isn't finished until the site has it too. Put the new file in the repository's `src/`, rebuild, check and push, as the repository's `AGENTS.md` says. If you can't push to GitHub, hand the file to the owner with a note that the site needs it. A new app goes on the site the same way.
18. **Private stays private.** Nothing the owner marks private, confidential or under a non-disclosure agreement goes on the site, in this repository or anywhere public, not even as a placeholder or a mention. If you aren't sure whether an app may be public, ask the owner before publishing it.

## Networked games

For CIG, the Critical Infrastructure Game (inspired by Jack Voltaic), and any later game where people on different devices play together. Rules 1 to 18 apply, with these changes and additions.

### Changes to rules 1 to 18

- **Rule 1.** The game is still one HTML file, with no outside code, fonts or pictures and no build step to run it. It may also use **one network service of its own: a small relay** that passes moves between devices in the same room. Later, its Builder may also fetch map data from OpenStreetMap. Both follow N2. Or, instead of a relay, a **keeper's store** (K1 to K4). The optional AI helper still works as rule 1 says.
- **Rule 4.** Saved games, packs and settings stay in the browser. While a room is open, moves pass through the relay, which keeps none of them (N4).
- **Rule 10.** Title Case headings, folding sections and help in labelled parts apply. The grid, Choose image and Compare parts are for picture apps and don't.
- **Rule 13.** Testing also covers rooms (N10).
- **Rules 16 and 17.** The game has its own repository and site instead of *Web & Mobile Apps*. Its `README.md` gives the address. Keep that site in step the same way. A game whose only network use is a keeper's store, the shared rooms relay (N3), or both may stay on Web & Mobile Apps. CIG keeps its own repository and site.

### Added rules

- **N1. Offline first.** Solo play and play around one device never touch the network, and the file still works from a saved copy. If the relay can't be reached, the game says so and offers play around one device.
- **N2. Network only when asked, and said plainly.** Rooms stay off until the host turns them on. Before anything is sent, the game says what goes (moves, nicknames, the room's scenario pack) and where (the relay's address). Everyone who joins sees the same notice. The map fetch works the same way.
- **N3. One relay, ours, small enough to read.** All the games share one relay. Its code is kept with Manifest, in `tools/relay/` of the web-mobile-apps repository, under the same licence, and one person can read it in a sitting. It runs on the owner's own hosting account. No other services: no analytics, ads, trackers, or code, fonts or pictures loaded from elsewhere, in the game or the relay.
- **N4. The relay keeps nothing.** It passes messages between devices in one room and does nothing else. No accounts, logins or email addresses: players type a nickname. While a room is open, the relay remembers only what runs it: a scrambled copy of the host's key, the room's settings and times, and made-up ids for its players. All of that is forgotten when the room closes, after 2 hours idle, or after 12 hours. The relay writes no logs of its own, and the About screen says what the hosting service logs by default.
- **N5. The host's device holds the one true game.** The host's rules engine checks every move instead of trusting it as sent. Each device gets only what its player may see, so hidden hands stay hidden.
- **N6. Limits against misuse.** Short room codes that expire, a cap on players per room, size and rate limits on messages. Anything malformed is dropped.
- **N7. Secrets stay out of the repository.** Hosting tokens and keys live in the owner's accounts or in the repository's encrypted secrets, never in code, packs or notes.
- **N8. Real places stay local.** Public packs use made-up places. A pack built from real map data stays on the device that built it unless its owner chooses to share it. It may pass through a room its owner opens, but it never goes on the site or in the repository.
- **N9. Study data needs approval first.** Play logs stay on the device and are exported by hand. Nothing is collected through the relay. A study uses the game only under an approved IRB protocol.
- **N10. Test rooms the way they'll be used.** Before a release: bots playing many games, then real phones on campus Wi-Fi and on a phone hotspot, with one player dropping out and rejoining, and once with the relay switched off.
- **K1. The keeper chooses where data lives.** One player, the keeper, picks the store: one phone only, or a Google Sheet in the keeper's own account, through a small script the game shows them (nothing is fetched to set it up). The game contacts only that one address, and only after every player has seen where it is (N2).
- **K2. Locked before it leaves.** Everything sent is locked with a family key (AES-GCM) made on the keeper's phone. The key travels only after the # in the invite link, so the store holds gibberish. The game says plainly that the keeper holds the key too, so this is a promise, not a vault, and each player says whether they trust the keeper.
- **K3. The store only grows, and stays small.** It adds rows and never changes them. A fix is a new row that a second player approves, and it shows in the family's log. The script limits how often and how much each family can write, and keeps no accounts, names or email addresses of its own.
- **K4. The family decides how long.** Data stays until the keeper deletes the Sheet, which ends the family for everyone. The game says how in its privacy section, and leaving a family on a phone forgets it there. A store Dave runs would need its own rules first.

## Games

For games made with Manifest's game core: Pablo vs. Oakley, Turkey Gets Away, Miko Finds Hazel and the games after them. A game that people play together on different devices also follows Networked games. Rules 1 to 18 apply, with these changes and additions.

### Changes to rules 1 to 18

- **Rule 10.** Title Case headings and folding sections apply. How to Play starts open; the game's own sections and About (On Your Phone, This Version and Credits) start closed, and the game remembers how each was left. The grid, Choose image and Compare parts are for picture apps and don't apply.
- **Rule 13.** Testing a game is playing it. The checks that name pictures, project files and lists don't apply; G8 takes their place.

### Added Rules

- **G1. The same screens in every game.** A menu with the title, the story and a Play button, then sections that fold up, ending with About. Pause has Keep Playing, Sound and Menu. The Sound choice is remembered.
- **G2. Controls in the same places.** On a touch screen: a thumbstick pinned in the bottom-left corner and up to three round buttons on the right, the first one big, in the corner. A game that doesn't need the thumbstick leaves it out. On a computer the keys do the same, and P or Escape pauses.
- **G3. Thumbs never cover the play.** On an upright phone or a tablet the controls sit on a strip under the play area, and the game keeps what the player needs to see out of it. On a phone held sideways they may float over the bottom corners. Nothing important sits under the top bar, the notch or the home bar.
- **G4. The bar stays out of play.** It shows on a game's menu, pause, and end screens and hides while playing. Inside the launcher, Back to DIS and Get the Newest Version also sit on the pause screen.
- **G5. Leaving asks first.** Back and Refresh from the launcher, in the middle of a run or while paused, pause the game and ask before the run ends, with Keep Playing as the big, safe choice. On the menu, where nothing is lost, they act at once.
- **G6. One-way games say which way to turn.** A game that plays only upright or only sideways tells the player which way to hold the phone and pauses until it is held that way. Never on a computer.
- **G7. Switching away pauses.** When the tab or app is hidden the game pauses. When the window loses focus, anything held (a key, the thumbstick, a button) is let go.
- **G8. A bot or a reach check plays it through.** Before a release, a test plays the game from its start to its end, or shows that every part of it can be reached.

Until a hand-built app moves onto the core, it keeps the floating ‹ DIS and ↻ bar and keeps its own top bar and menus clear of it.

## Adding a kind of product

A new kind of product (a server tool, a native app, a print-only game) gets its own section like Networked games. Say which products it covers, which of rules 1 to 18 it changes and why, and add only the rules it needs. Don't change rules 1 to 18 for one product.
