# Working on Web & Mobile Apps

Instructions for any AI assistant (Claude, ChatGPT, Gemini, Qwen, Copilot or another) and for people. Follow them when adding, updating or removing an app.

This repository is the public site **Web & Mobile Apps**: https://david-i-schwartz.github.io/web-mobile-apps/
It gives single-file HTML apps a web address, so they open on any phone, tablet or computer and can be added to the Home Screen. GitHub Pages serves the `main` branch as it is.

## Layout

- `src/` holds the published copy of each app: one HTML file per app. The master copies live in the owner's RIT Google Drive, under `Claude Apps`.
- `site.json` lists the apps: which file, which folder, and the name and colour for apps that don't carry a spec.
- `tools/` is the build tool, from Manifest's kit (Manifest was called HTML App Generator until 1.10.2). It needs Node 18 or later and nothing to install.
- `fig/`, `big/` and the other app folders, the category pages (`general-games/`, `bead-craft/` and so on), plus `index.html` (the front page) and `README.md`, are **built**. Never edit them by hand: every build rewrites them.
- `sw.js` at the top is built too. It lists every page and app to save for offline use, with a mark for each one's contents, so it changes with every release: commit it with the rest. `"offline"` in `site.json` turns it on, and its `"also"` names the other sites the front page saves.
- `HOUSE-RULES.md` lists the rules every app follows. Read it.
- `LICENSE` is GPL-3.0. Don't change it.

## Add an app

1. **Get the app as one HTML file** that follows `HOUSE-RULES.md`: one file, no outside code, fonts or pictures, no network calls (apart from an optional AI helper the person sets up, or a file the person gets from a pasted link, as rule 1 allows), and it works in a browser by itself. Open it in a browser and check that the console shows no errors.
2. **Choose a folder name**: lowercase letters, digits and hyphens, for example `milspeak`. This becomes the web address `.../web-mobile-apps/milspeak/`.
3. **Save the file** as `src/<folder>.html`.
4. **Add it to `site.json`**, inside `"apps"`:
   ```json
   {"file": "src/milspeak.html", "folder": "milspeak", "code": "MIL", "name": "Civilian's Guide to Milspeak",
    "tagline": "One plain sentence about what it does.", "accent": "#2E5AAC", "section": "Websites"}
   ```
   - `category`: which tile the app sits under on the front page (Manifest 1.12). Use one of the names in `"categories"` at the top of `site.json`: Band Helpers, Bead & Craft, Comics, Cyber Games, Disaster Games, Family Games, General Apps, General Games, Make Your Own, Reference, RIT Stuff, Spiritual Games, Teaching, or Websites. Ask the owner before adding a game to Disaster Games. A list, such as `["Cyber Games", "Teaching"]`, puts it under both. **One home, extra tags:** the first name is the app's home category, where its ‹ DIS button goes; any names after it are extra tags. The app is listed on every tile it names, so an item that crosses over (a disaster game that is also a chaplain game, say) needs no second copy. Choose the home and the tags when the app is built. A tile that opens another site (`"link"`) can't list apps, so don't make one an app's home. The build stops if the name isn't in the list. Put the same category in the app's row of the Apps Registry (column Category). If you aren't sure which fits, ask the owner. Apps keep their own folder and address whatever their category.
   - **An app that lives on another site** (Manifest 1.16), such as Mechanics Overlay Tutorial on Engineeringification: don't copy it here. Give it an entry with a `link` instead of `file` and `folder`: `{"link": "https://.../", "code", "name", "tagline", "accent", "section", "category"}`. It's listed on its tiles and says it opens another site. Copy the name and tagline from its own site.
   - `section`: the older grouping, still used for the README's headings when there are no categories. Use one of the names in `"sections"` at the top of `site.json`: Websites, Games, Crafts, Teaching or Administration. To show an app in two sections, give a list, such as `["Games", "Teaching"]`. If you aren't sure which fits, ask the owner. An app without a section still builds, but it lands under More Apps and the build prints a note.
   - `ribbon` and `share` (Manifest 1.18): the build puts one bar at the top of every page, with the way back and Share, so leave both out for most apps. `"ribbon": false` is only for an app that fills the screen and hasn't left 53 px at the top for the bar; take it out once it has. `"share": false` leaves out Share. Never put the bar in the app's own file. The front page's `"app"` entry has `"logo": true` (Manifest 1.19): the build draws the site's short name in beads, in the tiles' colours, for the front page's bar, for every ‹, and for the Home Screen icon (Manifest 1.21).
   - `offline` (Manifest 1.23): opening the front page once saves every app on the visitor's device, so leave this out for most apps. `"offline": false` is only for one that is no use without a connection, such as a page of links to websites; the front page then says it needs one. An app that is played over a network but also works alone stays in.
   - `code`: 2 to 6 capital letters or digits. It's drawn as beads on the Home Screen icon.
   - `oldCodes` (Manifest 1.24): the codes the app had before, such as `["MOL"]`, so copies the browser saved for offline use under them are cleared. The build stops if another app here uses one of them now.
   - `accent`: the app's main colour. If you leave it out, the build uses the page's `--accent` colour, or teal.
   - An app made with Manifest (or HTML App Generator) has a spec inside it, so `file` and `folder` are enough.
   - **Its logo beside its title** (Manifest 1.28): apps and games made with Manifest have it. For any other app, run `node tools/cli.js logo CODE #accent`, paste the CSS it prints into the app's own file, and put `class="logo-h"` on its title.
5. **Build**, from the repository's top folder:
   ```
   node tools/cli.js site site.json .
   ```
   This makes `<folder>/` with `index.html`, the Home Screen icons, `manifest.webmanifest` and `sw.js` (an offline helper). It adds the Home Screen helper to apps that don't have it, and rewrites the front page and `README.md`. The app's own code is not changed.
6. **Check it.** Serve the folder (`python3 -m http.server 8000`) and open `http://localhost:8000/<folder>/` at a phone size (390 px wide) and a desktop size, with no console errors. If Python with Playwright and Chromium is available, also run `python3 tools/tests/phones.py .`, `python3 tools/tests/house_rules.py . <folder>`, and `python3 tools/tests/offline.py .` (every app opens with the connection cut). Each must end with "All checks passed." `house_rules.py` checks the house rules code can test (no outside requests, storage prefixes, a 380 px phone, 44 px touch targets, accessible names, console errors). A known problem may be waived in `tools/tests/house-rules.json` only with a reason and an expiry date at most 90 days out. Every push and pull request also runs these checks, Manifest's own tests, CodeQL, Gitleaks, zizmor and Semgrep CE (report only) on GitHub (`.github/workflows/audit.yml`). A weekly ZAP baseline scan reads the live site and keeps its report as a run artifact (`.github/workflows/zap-baseline.yml`). Don't ask the owner to test on an iPhone, iPad or Safari, and don't list those checks as waiting on the owner. Write anything not yet tried on Apple devices in the app's links-and-notes file on Drive; the owner finds those problems while using the apps.
7. **Commit and push to `main`**: the `src/` file, `site.json`, the new folder, `index.html`, `sw.js` and `README.md`. Use a short message, such as "Add MIL: Civilian's Guide to Milspeak". Push straight to `main` once every check passes. A pull request is needed only for a change to `anchors/` or `play/` (see Anchors). The site updates in a minute or two.
8. **File it, then tell the owner.** If you can reach the owner's RIT Drive and Apps Registry, do the filing yourself in the same sitting: save the same file in `Claude Apps / <app's folder>` (the older version goes to its Archive), and set the app's row in the Apps Registry to Live with both versions filled in. If you can't reach them, tell the owner exactly which file to save and where. Then give the owner the new address.

## Update an app

Replace `src/<folder>.html` with the new version. Then build, check, commit and push, as in steps 5 to 7, and file it as in step 8. People who added the app to their Home Screen get the new version the next time they open it online.

## Move an app or change the categories

To move an app to another tile, change its `category` in `site.json` (and in the Apps Registry); its address doesn't change. The other two sites draw this site's logo from a copy of these accents (`"parent"`'s `"logo"` in the `site.json` of `engineeringification` and `chaplain-games-site`), so update those too. To add a category, add `{"name", "folder", "blurb", "accent"}` to `"categories"` (or `{"name", "link", "blurb"}` for a tile that opens another site); the front page shows them in that order (the owner wants A to Z), and a category with no apps is left out. To change the older sections, change an app's `section` in `site.json`. To add, rename or reorder sections, edit `"sections"` (each has a `name` and a one-line `blurb`; the front page shows them in that order) and update the apps that use them. Then build, check, commit and push. Only `index.html`, `sw.js`, `README.md` and the category folders should change.

## Update the generator's core

When Manifest gets a new version, do these steps in one commit:
1. Copy the new kit's `cli.js`, `generate.js`, `web.js`, `build-parts.js`, `core/`, `html/` and `examples/tig.json` into `tools/` (`examples/tig.json` goes to `tools/examples/`), and the kit's `tests/phones.py`, `tests/apps.py`, `tests/page.py`, `tests/games.py`, `tests/offline.py`, `tests/pictures.py`, `tests/presets.py`, `tests/logo.py`, `tests/pics/` and `tests/old/` (an app made by the first version, which `page.py` upgrades) into `tools/tests/`. The kit is on RIT Drive as `manifest-<version>-kit.zip` (before 1.10.2, `html-app-generator-<version>-kit.zip`). Use version 1.4 or later: older kits don't know the front page's sections, and the page would go back to one long list.
2. Put the new generator page in `src/generator.html`.
3. Build. Apps made with the generator are remade on the new core automatically.
4. Run the kit's own tests from the repository's top folder, as GitHub does in the "Manifest kit tests" job of `.github/workflows/audit.yml`. First put the page where they expect it: `mkdir -p tools/dist && cp src/generator.html tools/dist/manifest-<version>.html` (`tools/dist/` is not committed). Then run `python3 tools/tests/apps.py`, `NOT_GENERATED_APP=README.md python3 tools/tests/page.py`, `python3 tools/tests/games.py`, `python3 tools/tests/pictures.py`, `python3 tools/tests/presets.py`, and `python3 tools/tests/logo.py`. Each must end with "All checks passed."

## Keep src/, tools/ and the site in step

The built folders must always be exactly what `node tools/cli.js site site.json .` makes from `src/`, `site.json` and `tools/`. So:
- **Never commit built folders without their sources.** If you publish an app, its file goes in `src/` in the same commit.
- **After building, run `git status`.** It should list only the files you meant to change. If other apps' folders changed too, `src/` or `tools/` were out of date. Stop and find out why before you push.

## Remove an app

Delete its entry in `site.json`, its `src/` file and its built folder. Then build, check, commit and push.

## Anchors

`anchors/` holds frozen, owner-approved references (pictures and lists of controls) for a few apps, and every push and pull request checks the built site against them (`anchors/README.md`). Read them, but never change them in the same change as an app. If you changed an anchored app on purpose and the anchor check fails, tell the owner and, if they want, prepare a separate pull request that changes only `anchors/`. Only the owner merges it.

`play/` holds recorded playthroughs (for now, a winning run of Turkey Gets Away, Forest 1), which every push and pull request replays with no AI (`play/README.md`). They follow the same rule as anchors: if a game's play changes on purpose and its replay fails, record a new run in a separate pull request that changes only `play/`, and tell the owner.

## Don't

- Don't edit built files (`index.html`, `README.md`, the app folders). Change `src/` or `site.json`, then build.
- Don't commit notes, plans, personal data, passwords or anything private. This repository is public.
- Don't publish an app the owner marks private, confidential or under a non-disclosure agreement, and don't mention it here either. If you aren't sure an app may be public, ask the owner first.
- Don't add libraries, trackers, analytics or anything that loads from another site.
- Don't remove `tig` (the reference app the tests use), `tools/` or `LICENSE`.
- Don't change `anchors/` or `play/` together with any app, and don't merge a change to either.

## If you can't push to GitHub

A Claude session in the cloud can usually attach this repository with push access itself (its add_repo tool), so try that first. Otherwise, prepare the HTML file, check it against `HOUSE-RULES.md`, and give it to the owner with the `site.json` entry from step 4. The owner, or an assistant that can reach the repository, then does steps 3 to 8.
