# Herdr Dev

The developer's version of the Sublingual OS desktop app: the operator version, with a few additions on top. It's for whoever develops Sublingual OS. The installer never installs it.

```
app/herdr/deploy --dev ~/decks/os-deck    # the operator version, plus Herdr Dev, on this Mac
app/herdr/deploy ~/decks/os-deck          # back to showing the operator version
```

`⇧⌘L` switches between layouts. After the operator version changes, or after running the installer, run `deploy --dev` again.

## What's different

| | Operator | Dev |
|---|---|---|
| `+` beside "Thinking spaces" | a new space in the one deck | a list of every deck in `~/decks`: type to filter; an open deck's workspace comes forward |
| `+` in the tab bar, `⌘T`, a tab's "New session" | a session in the one deck | a session in this workspace's deck |
| Opening the app | goes to the one deck | stays where you were; the default deck if nothing is open |
| A plain terminal | becomes a session | stays plain |
| After the Mac restarts | shells in the one deck become sessions | terminals that were sessions start a new one |

## How it's built

`build` copies the operator's parts from `../config`, changes a few lines, and adds what's in `mods/`. It never writes to `../config`. Every line it changes must be there exactly once; if the operator version changed, it stops and names the line.

| Part | From |
|---|---|
| `mods/sos-dev` | the operator's `sublingual-os`, plus `dev.js` (what dev does differently) |
| `mods/sos-dev-tabs`, `mods/sos-dev-menu` | the operator's `sos-tabs` and `sos-menu` |
| `mods/sos-dev-decks` | ours: the list of decks |
| `layouts/sublingual-os-dev.json` | the operator's layout, showing the parts above |
