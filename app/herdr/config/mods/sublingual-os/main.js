// Sublingual OS, inside Herdr. See README.md beside this file.
//
// One mod, several parts, chosen by the layout (props: { part }):
//   footer  the sidebar's footer: the wordmark (brand gradient), the ring that
//           breathes while Claude works, the settings cog. It is always shown, so
//           it also runs the work below each time Herdr's window opens: land the
//           operator in their deck with Claude Code running, and keep the app's
//           surroundings right (icon, command link).
//   spaces  the sidebar's list, headed "Thinking spaces": its + opens a new space
//           with a session; each row switches on click, opens our menu on
//           right-click. No search, no git details, no plain shells.
//
// How it finds the deck's space: it asks Herdr's background service (hc) for
// every live terminal in the deck's folder, which space each belongs to, and
// whether Claude is running in it. Nothing is stored.
//   a space in the deck with Claude running -> bring that Claude forward
//   a space in the deck, Claude not running -> bring it forward, add a Claude tab
//   no space in the deck                    -> make one, with Claude

import { View, div, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { hc, exec, run, spaces, agents, panes, machines, props, openOverlay, readTextFile, appHome, home, theme, checking, shared, setShared } from "herdr";

const READY_CAP_MS = 15000; // stop waiting for the window's spaces after this long
const READY_POLL_MS = 250;
const STRAY_POLL_MS = 1000; // how often to look for a bare shell in the deck (in-process, cheap)
const MOD_DIR = () => `${appHome()}/mods/sublingual-os`;
const RUNNER = () => `${MOD_DIR()}/session`; // every tab runs this: Claude, never a bare shell
const LOG_FILE = () => `${home()}/Library/Logs/sublingual-os.log`;

// The brand gradient (the web app's --sos-brand-gradient), one colour per letter.
const GRADIENT = ["#cba6f7", "#b4befe", "#89b4fa", "#89dceb", "#94e2d5"];
const WORDMARK = "sublingual os";
const RING = ["◌", "○", "◎", "◉", "●", "◉", "◎", "○"]; // the status line's breathing ring
const RING_MS = 180;
const HEADING = "Thinking spaces";
const DEFAULT_COLOR = "ansi6"; // Herdr's first space colour (space.colors holds the others)

// --- Helpers -----------------------------------------------------------------

// The gradient's colour at t (0..1), mixed between its two nearest stops.
function gradientAt(t) {
  const span = t * (GRADIENT.length - 1);
  const i = Math.min(Math.floor(span), GRADIENT.length - 2);
  const mix = span - i;
  const rgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
  const [a, b] = [rgb(GRADIENT[i]), rgb(GRADIENT[i + 1])];
  return "#" + a.map((c, k) => Math.round(c + (b[k] - c) * mix).toString(16).padStart(2, "0")).join("");
}

// One line in the log. The message is passed as an argument, never pasted
// into the shell command, so no text can break it.
function log(message) {
  return exec("/bin/sh", ["-c", 'echo "$(date "+%F %T") $1" >> "$2"', "sh", message, LOG_FILE()]);
}

// Ask the background service; return its JSON answer, or throw a clear error.
async function askService(args) {
  const result = await hc(args);
  if (result.code !== 0) throw new Error(`hc ${args.join(" ")}: ${result.stderr.trim()}`);
  return JSON.parse(result.stdout);
}

// The deck folder, from config.json beside this file (written by the installer).
async function readDeck() {
  const text = await readTextFile(`${MOD_DIR()}/config.json`);
  const deck = text ? JSON.parse(text).deck : null;
  return deck ? deck.replace(/\/$/, "") : null;
}

// Has Herdr's window loaded this computer's spaces?
function windowReady() {
  const here = machines().find((m) => m.name === null);
  return here !== undefined && here.layout === "ready";
}

const inDeck = (cwd, deck) => cwd === deck || (cwd || "").startsWith(deck + "/");
// Started with the runner, or running it now (a shell we turned into a session).
const isSession = (info) => (info.argv || []).includes(RUNNER())
  || ((info.foreground && info.foreground.argv) || []).includes(RUNNER());

// Every live terminal in the deck's folder: { space, tab, terminal, session }.
// A session is a terminal running our runner (whether Claude is on or between sessions).
async function deckTerminals(deck) {
  const { terminals = [] } = await askService(["ls", "--json"]);
  const details = await Promise.all(terminals.filter((t) => inDeck(t.cwd, deck))
    .map((t) => askService(["get", t.address, "--json"])));
  return details
    .filter((info) => info.labels && info.labels["herdr.space"])
    .map((info) => ({
      space: info.labels["herdr.space"],
      tab: info.labels["herdr.tab"],
      terminal: info.address,
      session: isSession(info),
    }));
}

// --- The decision --------------------------------------------------------------

async function landInDeck(deck) {
  const shown = new Set(spaces().map((s) => s.id));
  const terminals = (await deckTerminals(deck)).filter((t) => shown.has(t.space));
  const session = terminals.find((t) => t.session);
  const space = session ? session.space : terminals.length ? terminals[0].space : null;
  const runner = [RUNNER(), deck];

  if (!space) {
    await log(`new space in ${deck}`);
    run("space.new", { name: deck.split("/").pop(), folder: deck, argv: runner });
  } else if (session) {
    await log(`focus session ${session.terminal} in space ${space}`);
    run("space.select", { id: space });
    run("tab.select", { id: session.tab });
  } else {
    await log(`new session tab in space ${space}`);
    run("space.select", { id: space });
    run("tab.new", { space, folder: deck, argv: runner });
  }
}

// The identity rule: only our doors make tabs, so a bare shell in the deck was
// made by Herdr (Go to's "+ new", a terminal restored after a restart). Turn it
// into a session in place. Panes are read in-process; hc is asked only to confirm.
async function catchStrays(deck, handled) {
  const shells = panes().filter((p) => p.terminal && p.program && p.program.shell
    && inDeck(p.cwd, deck) && !handled.has(p.terminal));
  for (const p of shells) {
    handled.add(p.terminal);
    const info = await askService(["get", p.terminal, "--json"]);
    if (isSession(info) || info.state !== "live") continue;
    await log(`session started in bare shell ${p.terminal}`);
    await hc(["send", p.terminal, `exec '${RUNNER()}' '${deck}'`]);
  }
}

// Upkeep, then the decision. Every failure is logged, never thrown at Herdr.
// Returns the deck, or null.
async function onOpen(waitedOut) {
  try {
    if (waitedOut) await log(`window not ready after ${READY_CAP_MS / 1000} s; going ahead`);
    const upkeep = await exec("/bin/bash", [`${MOD_DIR()}/upkeep.sh`]);
    for (const line of upkeep.stdout.split("\n").filter(Boolean)) await log(line);
    const deck = await readDeck();
    if (!deck) { await log("no deck set in config.json"); return null; }
    await landInDeck(deck);
    return deck;
  } catch (error) {
    await log(`failed: ${error.message || error}`);
    return null;
  }
}

// --- The mod -------------------------------------------------------------------

export default class SublingualOS extends View {
  init(_props, cx) {
    this.part = (props() && props().part) || "footer";
    if (this.part === "spaces") {
      this.deck = null; // for the heading's +
      cx.spawn(async (cx) => { this.deck = await readDeck().catch(() => null); cx.notify(); });
      return;
    }
    if (checking()) return; // `herdr-app check` loads mods for real
    // No Files or Changes: Herdr's tab bar offers the panels listed here (its welcome sets it).
    if (JSON.stringify(shared("workspace.panels")) !== "[]") setShared("workspace.panels", []);
    // Skip Herdr's own first-run welcome (it records "finished" or "skipped" here).
    if (!shared("frame.welcomed")) setShared("frame.welcomed", "skipped");
    this.opened = Date.now();
    this.whenReady(cx);
  }

  // Look again every READY_POLL_MS until the window is ready, then act once.
  whenReady(cx) {
    const waitedOut = Date.now() - this.opened >= READY_CAP_MS;
    if (!windowReady() && !waitedOut) {
      cx.timer.after(READY_POLL_MS, (cx) => this.whenReady(cx));
      return;
    }
    cx.spawn(async (cx) => {
      const deck = await onOpen(waitedOut && !windowReady());
      if (deck) this.watchStrays(deck, cx);
    });
  }

  // Every STRAY_POLL_MS, turn any bare shell in the deck into a session.
  watchStrays(deck, cx) {
    const handled = new Set();
    let busy = false;
    cx.timer.every(STRAY_POLL_MS, (cx) => {
      if (busy) return;
      busy = true;
      cx.spawn(async (_cx) => {
        try { await catchStrays(deck, handled); }
        catch (error) { await log(`failed: ${error.message || error}`); }
        finally { busy = false; }
      });
    });
  }

  render(_cx) {
    return this.part === "spaces" ? this.spaceList(theme()) : this.footer(theme());
  }

  // Thinking spaces                                     +
  //   ● launcher-test
  spaceList(t) {
    const colors = shared("space.colors") || {};
    const fill = (id) => {
      const c = colors[id] || DEFAULT_COLOR;
      return /^#[0-9a-f]{6}$/i.test(c) ? c : t[c] || t[DEFAULT_COLOR];
    };
    const newSpace = () => this.deck
      && run("space.new", { folder: this.deck, argv: [RUNNER(), this.deck] });
    const row = (s) => h_flex().id(`sos-space-${s.id}`).h(30).px(8).gap(9).rounded(7).items_center().flex_none()
      .text_color(s.active ? t.foreground : t.muted).cursor_pointer()
      .when(s.active, (el) => el.bg(t.selected)).hover((st) => st.bg(t.hover))
      .on_click(() => run("space.select", { id: s.id }))
      .on_mouse_down("right", (_e, cx) => {
        cx.stop_propagation();
        openOverlay({ mod: "sos-menu", kind: "popup", width: 200, height: 330, props: { tab: "space", target: { id: s.id } } });
      })
      .child(div().size(8).flex_none().rounded(4).bg(fill(s.id)))
      .child(div().flex_1().min_w(0).truncate().text_size(13).child(s.name));
    return v_flex().size_full().min_h(0).pt(44) // below the window's buttons (layout traffic_lights [12, 16])
      .child(h_flex().h(28).px(16).items_center().text_size(12).text_color(t.dim)
        .child(div().flex_1().child(HEADING))
        .child(div().id("sos-new-space").p(3).rounded(6).cursor_pointer().tooltip("New thinking space")
          .hover((st) => st.bg(t.hover).text_color(t.foreground)).on_click(newSpace)
          .child(svg("mods/workspace-chrome/plus.svg").size(14))))
      .child(v_flex().id("sos-spaces").flex_1().min_h(0).px(8).gap(1).overflow_y_scrollbar()
        .children(spaces().filter((s) => !s.machine).map(row)));
  }

  // ◌ sublingual os                                   ⚙
  footer(t) {
    const working = agents().some((a) => a.status === "working");
    const ring = div().w(14).flex_none().text_color(GRADIENT[0]);
    const letters = [...WORDMARK].map((ch, i) => ch === " "
      ? div().w(6) // a lone space collapses; give the gap a width
      : div().text_color(gradientAt(i / (WORDMARK.length - 1))).child(ch));
    return h_flex().id("sos-footer").size_full().px(16).gap(8).items_center().text_size(13)
      .child(working ? ring.frames(RING, RING_MS) : ring.child(RING[0]))
      .child(h_flex().flex_1().min_w(0).children(letters))
      .child(div().id("sos-settings").flex_none().p(4).rounded(6).text_color(t.dim).cursor_pointer()
        .hover((s) => s.bg(t.hover).text_color(t.foreground)).tooltip("Settings")
        .on_click(() => run("app.settings"))
        .child(svg("mods/workspace-chrome/settings.svg").size(15)));
  }
}
