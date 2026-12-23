#!/usr/bin/env python3
"""Copy the FRANK Board sheet into FRANK (src/frank.html), but only when the lists changed.

The band keeps FRANK's lists (Songs, To Do, Parking Lot) in a Google Sheet. FRANK itself never calls out
(house rule 1), so this script, run by .github/workflows/frank-board.yml, reads the sheet's "Publish to web"
CSV pages and bakes the rows into the app. It then raises the version, sets the date and adds a line to
About this version (house rule 9).

  python3 .github/scripts/frank_board.py --pub <published link>     read the published sheet
  python3 .github/scripts/frank_board.py --from-dir <folder>        read songs.csv, todo.csv, park.csv (for tests)

It prints what it did and, on GitHub, sets the step outputs "changed" (true or false) and "version".
It stops with an error, and changes nothing, when the sheet can't be read or doesn't look like the FRANK Board.
"""
import argparse, csv, io, json, os, re, subprocess, sys, tempfile, urllib.request
from datetime import datetime
from zoneinfo import ZoneInfo

APP = "src/frank.html"
# The tabs, by the number in each tab's own address (gid), and the top row each must have.
TABS = {
    "songs": (1408791787, ["Song", "Stage", "Priority", "Notes", "Link"]),
    "todo": (201, ["Who", "What", "Details", "Link", "Button words", "Done"]),
    "park": (202, ["Idea", "Area", "From", "Notes"]),
}
AUTO = "lists copied again from the FRANK Board sheet"
BOARD_RE = re.compile(r"^const BOARD=(\{.*\});$", re.M)
UPDATED_RE = re.compile(r"^const UPDATED='[^']*';$", re.M)


def stop(msg):
    print("::error::" + msg)
    sys.exit(1)


def pub_base(link):
    m = re.search(r"https://docs\.google\.com/spreadsheets/d/e/(2PACX-[A-Za-z0-9_-]+)/", link or "")
    if not m:
        stop("The published link is missing or isn't a Google Sheets 'Publish to web' link (it has /d/e/2PACX- in it).")
    return "https://docs.google.com/spreadsheets/d/e/" + m.group(1) + "/pub"


def fetch(base, gid):
    url = f"{base}?gid={gid}&single=true&output=csv"
    req = urllib.request.Request(url, headers={"User-Agent": "frank-board"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            kind = r.headers.get("Content-Type", "")
            body = r.read(2_000_000).decode("utf-8-sig")
    except Exception as e:  # network trouble, or the sheet is no longer published
        stop(f"Couldn't read tab {gid} of the published sheet: {e}")
    if "csv" not in kind or body.lstrip().lower().startswith("<"):
        stop(f"Tab {gid} came back as a web page, not a list. Is the sheet still published to the web?")
    return body


def clean(s):
    s = re.sub(r"\s+", " ", (s or "")).strip()
    return re.sub(r"(?<=\w)'", "\u2019", s)  # it's -> it’s, as FRANK's own text has it


def link(s):
    s = (s or "").strip()
    return s if re.match(r"https?://[^\s\"'<>]+$", s) else ""  # web links only


def rows(text, name):
    want = TABS[name][1]
    table = list(csv.reader(io.StringIO(text)))
    if not table or [c.strip() for c in table[0][: len(want)]] != want:
        stop(f"The top row of the {name} tab isn't {want}. Nothing was changed.")
    out = []
    for r in table[1:]:
        r = (r + [""] * len(want))[: len(want)]
        if any(c.strip() for c in r[:2]):  # a row counts once it has its first or second cell
            out.append(r)
    return out


def board_from(texts):
    songs = [{"t": clean(r[0]), "st": clean(r[1]), "p": clean(r[2]), "n": clean(r[3]), "u": link(r[4])} for r in rows(texts["songs"], "songs")]
    todo = [{"who": clean(r[0]), "t": clean(r[1]), "d": clean(r[2]), "u": link(r[3]), "b": clean(r[4]), "done": r[5].strip().upper() == "TRUE"} for r in rows(texts["todo"], "todo")]
    park = [{"t": clean(r[0]), "a": clean(r[1]), "by": clean(r[2]), "n": clean(r[3])} for r in rows(texts["park"], "park")]
    return {"songs": songs, "todo": todo, "park": park}


def as_js(board):
    # JSON is valid JavaScript once these are escaped; "<" can't then close the script element.
    s = json.dumps(board, ensure_ascii=False)
    return s.replace("<", "\\u003c").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def next_version(v):
    p = v.split(".")
    if not all(x.isdigit() for x in p) or len(p) not in (2, 3):
        stop(f"FRANK's version '{v}' isn't one this script can raise.")
    return f"{p[0]}.{p[1]}.{int(p[2]) + 1 if len(p) == 3 else 1}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--pub")
    ap.add_argument("--from-dir")
    ap.add_argument("--force", action="store_true", help="accept a sheet that lost more than half its rows")
    a = ap.parse_args()

    if a.from_dir:
        texts = {k: open(os.path.join(a.from_dir, k + ".csv"), encoding="utf-8-sig").read() for k in TABS}
    else:
        base = pub_base(a.pub)
        texts = {k: fetch(base, gid) for k, (gid, _) in TABS.items()}
    new = board_from(texts)

    html = open(APP, encoding="utf-8").read()
    m = BOARD_RE.search(html)
    if not m:
        stop(f"Couldn't find the BOARD line in {APP}.")
    old = json.loads(m.group(1))

    out = os.environ.get("GITHUB_OUTPUT")
    def say(changed, version=""):
        if out:
            with open(out, "a") as f:
                f.write(f"changed={'true' if changed else 'false'}\nversion={version}\n")

    if new == old:
        print("The sheet matches FRANK. Nothing to do.")
        return say(False)
    if not new["songs"]:
        stop("The Songs tab is empty. Nothing was changed.")
    n_old, n_new = (sum(len(b[k]) for k in TABS) for b in (old, new))
    if n_new * 2 < n_old and not a.force:
        stop(f"The sheet has {n_new} rows and FRANK has {n_old}. That's more than half gone, so nothing was changed. "
             "If it's right, run the workflow by hand with 'force' ticked.")

    spec = json.loads(subprocess.run(["node", "tools/cli.js", "spec", APP], check=True, capture_output=True, text=True).stdout)
    version = next_version(str(spec["version"]))
    today = datetime.now(ZoneInfo("America/New_York"))
    date = f"{today.day} {today:%b %Y}"
    spec["version"], spec["date"] = version, date
    spec["changes"] = [f"{version}: {AUTO}, {date}."] + [c for c in spec.get("changes", []) if AUTO not in c]

    html = html[: m.start(1)] + as_js(new) + html[m.end(1):]
    html = UPDATED_RE.sub(lambda _: f"const UPDATED='{date}';", html, count=1)
    with tempfile.TemporaryDirectory() as d:
        old_app, new_spec = os.path.join(d, "frank.html"), os.path.join(d, "spec.json")
        open(old_app, "w", encoding="utf-8").write(html)
        json.dump(spec, open(new_spec, "w", encoding="utf-8"))
        subprocess.run(["node", "tools/cli.js", "upgrade", old_app, APP, new_spec], check=True)

    for k, label in (("songs", "songs"), ("todo", "jobs"), ("park", "parked ideas")):
        print(f"{label}: {len(old[k])} -> {len(new[k])}")
    print(f"FRANK {version}, {date}.")
    say(True, version)


if __name__ == "__main__":
    main()
