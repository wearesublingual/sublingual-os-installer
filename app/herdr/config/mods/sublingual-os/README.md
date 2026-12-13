# sublingual-os (the main mod)

One mod, two parts, placed by our layout (`props: { part }`):

| Part | Where | What |
|---|---|---|
| `footer` | the sidebar's bottom | The wordmark `sublingual os` in the brand gradient, the ring `◌` that breathes while Claude works (native `.frames`), the settings cog. Always shown, so it also runs the work below each time Herdr's window opens |
| `spaces` | the sidebar's list | Headed "Thinking spaces"; its + opens a new space with a session; rows switch on click and open our menu (`sos-menu`) on right-click. No search box, no git details |

## Each time the window opens (the footer)

1. Sets `workspace.panels` to `[]` (no Files or Changes) and marks Herdr's welcome seen (`frame.welcomed`).
2. Waits until `machines()` reports this computer's layout `ready` (its spaces restored; cap 15 s).
3. Runs `upkeep.sh`: our icon on `/Applications/Sublingual OS.app` if missing (Herdr updates drop it); `~/.local/bin/herdr-app` re-pointed at the app if not. Logs only what it fixed.
4. Reads the deck from `config.json` (written by `deploy` or the installer; never in the repository).
5. Lands the operator: a space in the deck with a **session** → that tab, selected; a space without one → a new session tab; no space → a new space with a session.
6. Every second, turns any **bare shell** in the deck into a session (the identity rule): Herdr's panes are read in-process; `hc` confirms; `exec <runner>` is typed into it.

A **session** is a terminal started with, or now running, `session` (below). Claude runs inside the runner's process group, so `hc` reports the runner as the foreground program, not `claude`.

## `session`, the runner

Every tab runs it, never a bare shell: it verifies the deck (missing: says so, and waits), `cd`s there, runs `claude "start session"`, and when Claude ends clears the screen and offers "Press Return to start a new session, or close this tab." It never exits on its own (Herdr runs a shell after a tab's program ends). Ctrl-C is caught by a handler, so Claude still gets its own.

## Files

`main.js` · `mod.json` · `session` · `upkeep.sh` · `AppIcon.icns` and `icon.svg` (the app icon) · `mark.svg` (the mark beside "Sublingual OS" in tabs and headers, via `programs.json`). Log: `~/Library/Logs/sublingual-os.log`.
