# Sublingual OS Installer

One line to set up Sublingual OS on a Mac: the tools, Claude Code, the Claude desktop app and the Sublingual OS app, and your thinking system (your key, the skills, your deck, set up for Sublingual OS). It ends with "Installation complete. Open Sublingual OS to continue."

## Install

Open Terminal (Applications → Utilities → Terminal), paste this line, and press Return:

```
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/wearesublingual/sublingual-os-installer/v0.1.4/install.sh)"
```

It takes about 15 minutes, most of it downloading. It asks for three things: your computer password (once), whether you want remote sessions, and your Sublingual key.

**Have ready:** a Mac with Apple silicon (M1 or later) and macOS 14 (Sonoma) or later and about 10 GB free; an administrator account and its password; a paid Claude plan; your Sublingual key; the Mac plugged in and on the internet. Company-managed Macs aren't supported yet.

**Read it before you run it.** [`install.sh`](install.sh) is short: it downloads this release (`v0.1.4`) into `~/decks/.sos/sos/` and runs [`sos`](sos), the installer itself. Every word it shows is in [`copy.txt`](copy.txt). Running it again is always safe: it checks each step and skips what's done.

## Update

In a Sublingual OS session, type:

```
! sos update
```

It gets the newest release and runs it over what you have: your notes and sessions stay as they are. It asks nothing (your key is already in the Mac's keychain), and its last line says how it went. If it says it needs Terminal, open Terminal and run `~/.local/bin/sos update` instead.

**The first update from v0.1.3 or earlier** is the one-line command above, once, in Terminal: those versions don't have `sos update` yet. After that, `! sos update` is enough.

## What it changes on your computer

- **Homebrew,** if it isn't there (Apple's command-line tools come with it), and one line in `~/.zprofile` so new Terminal windows find it.
- **The tools in [`base/mac/Brewfile`](base/mac/Brewfile),** only those missing; **Claude Code** by Anthropic's own installer; **markitdown**; a speech model (574 MB, checked by its fingerprint).
- **The Claude desktop app,** only if it isn't in Applications.
- **The Sublingual OS app,** in Applications (for every user, beside the Claude app), only if it isn't there: [Herdr](https://herdr.dev), renamed and wearing Sublingual OS's look ([`app/herdr/`](app/herdr/)), checked as signed by Herdr. With it, Herdr's background service (in `~/.local/bin` and `~/.local/share/herdr-core/`) and Herdr's settings folder, `~/.config/herdr-app/`, set up for Sublingual OS.
- **`~/decks/`**, with your deck in it, and **`~/decks/.sos/`** (the installer, the skills, the speech model, the log and a short record of what it installed); and **`~/.local/bin/sos`**, the short name `sos update` runs by.
- **Your Sublingual key,** in the Mac's keychain (never in a file or the log).
- **In `~/.claude/settings.json`** (backed up first, nothing of yours removed): the folders your agent may use outside your deck (Downloads, the Trash and its tools' own folders), and remote sessions, only if you say yes.
- **Inside your deck:** its `.claude/` settings, skills and hooks, and its `.gitignore`, saved in one commit by Sublingual OS.

Nothing else: no power settings, no other apps.

## See what it would do

```
curl -fsSL https://raw.githubusercontent.com/wearesublingual/sublingual-os-installer/v0.1.4/install.sh -o install.sh
/bin/bash install.sh --dry-run
```

It checks your computer and shows the plan, then stops. The only change is the installer itself, downloaded into `~/decks/.sos/sos/`.

## Working on the installer

### What you need

- **Homebrew.**
- **shellcheck**, which checks shell scripts for mistakes: `brew install shellcheck`.
- **Tart**, which runs throwaway macOS virtual machines for testing (the bench, below):
  - `brew trust openai/tools`
  - `brew install --ignore-dependencies openai/tools/tart` (its networking helper, `softnet`, needs macOS 26; the bench doesn't use it)

### Before every commit: `tests/check`

```
tests/check
```

About ten seconds, on this Mac, nothing changed (the whole run gets a throwaway home folder; only Herdr's mod checker and the installed app are read from the real one): shellcheck on every shell file, `copy.txt` against the code both ways, the guard's cases, the stall rule, a dry run, the preflight's stops, and the Sublingual OS app's files and signature check. The installer is written for the bash every Mac ships (3.2, `#!/bin/bash`): a shellcheck warning is fixed, not silenced; if one truly doesn't apply, disable it on that line with a comment saying why.

Every word the installer shows is in `copy.txt`; technical detail goes to the log (`~/decks/.sos/install.log`).

### The bench: testing on a clean Mac

Every test runs in a copy of a clean Mac, `sos-fresh-sequoia`, and the copy is thrown away afterwards. `sos-fresh-sequoia` is Tart's `macos-sequoia-vanilla` image with three conveniences undone, so it behaves like a new Mac: `sudo` asks for a password, Gatekeeper is on, and Apple's developer tools are missing.

The other supported macOS versions have clean Macs of their own, prepared the same way: `sos-fresh-tahoe` and `sos-fresh-golden-gate` (on a Golden Gate host, since a VM can't run a newer macOS than its host). Choose one with `SOS_BENCH_FRESH=sos-fresh-tahoe tests/bench new test-1`. The bench never runs or deletes a clean Mac or a checkpoint (`after-…`), only copies.

```
tests/bench new test-1
tests/bench start test-1
tests/bench ssh test-1
tests/bench delete test-1
```

Inside a running copy, this repository is shared read-only at `"/Volumes/My Shared Files/installer"`. `tests/bench` on its own shows every command, including checkpoints (`save`) that let later tests skip the long installs (`after-homebrew`, `after-tools`, and `after-app`: everything up to the Sublingual OS app, for testing it in about a minute).

- **Save a copy as a checkpoint with `tests/bench keep test-1 after-<stage>`:** it saves, confirms the checkpoint is on the bench, and only then deletes the copy. Never chain `save` and `delete` by hand.
- `tests/bench ssh test-1 CMD` runs a command inside (no password to type); `tests/bench watch test-1` runs the installer in Terminal inside the copy's window, to watch it.
- `tests/drive` answers the installer like a person (the plan's Return, the remote-sessions question, the password, the key from a file); run it inside a copy.
- **Turn any VPN off first:** with one on, the copy's downloads from GitHub crawl.
- **Restart the copy after changing the code** (`stop`, then `start`): the shared folder can keep showing an older file.
- A copy's keychain is locked over ssh; `security unlock-keychain` unlocks it, as a desktop login does (`tests/drive` does this itself).
- **A file written into a copy just before it stops can come back empty:** write it after `start`, and `sync`.
