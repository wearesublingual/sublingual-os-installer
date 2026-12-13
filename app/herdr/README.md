# The Sublingual OS desktop app (on Herdr)

Herdr (herdr.dev, Apache-2.0), worn by Sublingual OS: renamed, our icon, our themes, our layout and our mods. An operator opens one app called Sublingual OS and lands in their deck with Claude Code running. Apple silicon only.

We never change Herdr itself: everything here is files in Herdr's own configuration folder, `~/.config/herdr-app/`.

## Layout

| Path | What |
|---|---|
| `config/` | Mirrors `~/.config/herdr-app/`: `settings.json`, `programs.json`, `themes/`, `layouts/sublingual-os.json`, `mods/` |
| `config/mods/sublingual-os/` | Our main mod: lands the operator in their deck, keeps the app's icon and command link right, the sidebar's footer and heading, the session runner (`session`) |
| `config/mods/sos-*` | Our smaller mods (pane header, menus, our copy of Herdr's tab bar) |
| `deploy` | Puts `config/` on this Mac, for development |
| `swatches` | Shows a theme's 16 colours in a plain shell |

## Develop

```
app/herdr/deploy ~/decks/<deck>     # back up, merge settings, copy themes/layout/mods, write the deck, check
tests/check                         # includes: JSON valid, every mod loads in Herdr
```

`deploy` merges `settings.json` and `programs.json` over the live files (our keys win; the person's others stay) and copies everything else whole. `keys.json` is never shipped: it's Herdr's whole shortcut table; the mod's `upkeep.sh` adds our `⌘T` section to it. Backups go to `~/decks/.sos/backups/`. The deck is written to `config/mods/sublingual-os/config.json` on the Mac, never in this repository.

The design, the technical reference on Herdr, the interface audit and the plan live in the sos-labs spec (`spec/04-projects/onboarding/06-experiments/install/app/herdr/`, `spec/09-releases/install-spike-plans/2026-12-13 - Sublingual OS Desktop App (Herdr) - Development Plan.md`).
