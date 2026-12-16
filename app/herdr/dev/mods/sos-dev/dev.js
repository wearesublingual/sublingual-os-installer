// Herdr Dev: what the dev version does differently from the operator version.
// Used by every dev mod (dev/build copies this file into each of them).
//
//   one workspace, one deck   a new session always starts in its workspace's deck
//   any deck in ~/decks       the folder is read fresh each time the list opens
//   plain terminals stay      only a lost session (after a restart) is started again
//
// Sessions run the operator version's own runner, which takes a deck.

import { hc, exec, run, spaces, panes, openOverlay, readTextFile, appHome, home, shared, setShared, nextCommand, notify } from "herdr";

const DECKS = () => `${home()}/decks`;
const RUNNER = () => `${appHome()}/mods/sublingual-os/session`;
const RECENT = "sos-dev.recent"; // decks, the last one opened first
const SESSIONS = "sos-dev.sessions"; // terminals running a session: { address: deck }
const KEEP_POLL_MS = 2000;
export const ROW = 32, ROWS = 10, CHROME = 62; // the deck list's sizes: a row, rows shown, the rest

const nameOf = (path) => path.split("/").pop();

// The deck a folder is in ("~/decks/x/04-projects" is in "~/decks/x"), or null.
function deckOf(folder) {
  const root = DECKS() + "/";
  if (!(folder || "").startsWith(root)) return null;
  const name = folder.slice(root.length).split("/")[0];
  return name ? root + name : null;
}

// The default deck, from the operator version's config.json.
async function defaultDeck() {
  const text = await readTextFile(`${appHome()}/mods/sublingual-os/config.json`);
  return (text && JSON.parse(text).deck) || null;
}

const spaceOf = (deck) => spaces().find((s) => !s.machine && deckOf(s.folder) === deck);

// Every deck: { path, name, open }. Recently opened first, the rest by name.
async function listDecks() {
  const found = await exec("/usr/bin/find", ["-L", DECKS(), "-mindepth", "1", "-maxdepth", "1", "-type", "d", "-not", "-name", ".*"]);
  const recent = shared(RECENT) || [];
  const rank = (path) => { const i = recent.indexOf(path); return i < 0 ? recent.length : i; };
  return found.stdout.split("\n").filter(Boolean)
    .sort((a, b) => rank(a) - rank(b) || nameOf(a).localeCompare(nameOf(b)))
    .map((path) => ({ path, name: nameOf(path), open: Boolean(spaceOf(path)) }));
}

// The + beside "Thinking spaces": the list of decks.
export function chooseDeck(cx) {
  cx.spawn(async () => {
    const decks = await listDecks();
    if (!decks.length) { notify({ title: "No decks found", body: DECKS(), level: "warning" }); return; }
    openOverlay({ mod: "sos-dev-decks", kind: "popup", width: 320, height: CHROME + ROW * Math.min(ROWS, decks.length), props: { decks } });
  });
}

// Go to the deck's workspace, or make one with a session in it.
export function openDeck(path) {
  setShared(RECENT, [path, ...(shared(RECENT) || []).filter((p) => p !== path)].slice(0, 50));
  const space = spaceOf(path);
  if (space) run("space.select", { id: space.id });
  else run("space.new", { name: nameOf(path), folder: path, argv: [RUNNER(), path], machine: "" });
}

// The tab bar's +, ⌘T and "New session": a session in this workspace's deck.
export async function newSession() {
  const space = spaces().find((s) => s.active);
  const deck = (space && (deckOf(space.folder) || space.folder)) || await defaultDeck();
  if (!deck) return;
  if (space) run("tab.new", { space: space.id, folder: deck, argv: [RUNNER(), deck] });
  else openDeck(deck);
}

// ⌘T and the tab menu send "sos-dev-tabs.new-session" here (the tab bar always shows).
export function listen(cx) {
  cx.spawn(async () => {
    for (;;) if (await nextCommand() === "new-session") await newSession();
  });
}

// After a restart Herdr brings each terminal back at the same address, as a plain
// shell. Remember which ones were sessions, and start those again. Every other
// plain shell is one somebody wanted, and is left alone.
async function keepOnce() {
  const before = shared(SESSIONS) || {};
  const now = {};
  for (const p of panes()) {
    if (!p.terminal || p.terminal.includes("/")) continue; // a mod, or another computer's
    const known = before[p.terminal];
    const shell = Boolean(p.program && p.program.shell);
    if (known && !shell) { now[p.terminal] = known; continue; }
    if (!known && shell && !p.app) continue;
    const result = await hc(["get", p.terminal, "--json"]);
    if (result.code !== 0) { if (known) now[p.terminal] = known; continue; }
    const info = JSON.parse(result.stdout);
    const running = (info.foreground && info.foreground.argv) || [];
    const at = running.indexOf(RUNNER());
    if (at >= 0) now[p.terminal] = running[at + 1] || deckOf(info.cwd) || known;
    else if (known) {
      now[p.terminal] = known;
      if (shell && info.state === "live") await hc(["send", p.terminal, `exec '${RUNNER()}' '${known}'`]);
    }
  }
  if (JSON.stringify(now) !== JSON.stringify(before)) setShared(SESSIONS, now);
}

export function keepSessions(cx) {
  let busy = false;
  cx.timer.every(KEEP_POLL_MS, (cx) => {
    if (busy) return;
    busy = true;
    cx.spawn(async () => { try { await keepOnce(); } catch (error) { console.error(`sos-dev: ${error.message || error}`); } finally { busy = false; } });
  });
}
