# Sublingual OS Installer

One line to set up Sublingual OS on a Mac: the tools, Claude Code and the Claude desktop app, and your thinking system (your key, the skills, your deck, set up for Sublingual OS). It ends with "Installation complete. Open Claude Code to continue."

**Status: in development.** v0.1.0 is not released yet; there is nothing to install. When it is, the one-liner goes here, pinned to a release tag.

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

About ten seconds, on this Mac, nothing changed: shellcheck on every shell file, `copy.txt` against the code both ways, the guard's cases, the stall rule, a dry run, and the preflight's stops. The installer is written for the bash every Mac ships (3.2, `#!/bin/bash`): a shellcheck warning is fixed, not silenced; if one truly doesn't apply, disable it on that line with a comment saying why.

Every word the installer shows is in `copy.txt`; technical detail goes to the log (`~/decks/.sos/install.log`).

### The bench: testing on a clean Mac

Every test runs in a copy of a clean Mac, `sos-fresh-sequoia`, and the copy is thrown away afterwards. `sos-fresh-sequoia` is Tart's `macos-sequoia-vanilla` image with three conveniences undone, so it behaves like a new Mac: `sudo` asks for a password, Gatekeeper is on, and Apple's developer tools are missing.

```
tests/bench new test-1
tests/bench start test-1
tests/bench ssh test-1
tests/bench delete test-1
```

Inside a running copy, this repository is shared read-only at `"/Volumes/My Shared Files/installer"`. `tests/bench` on its own shows every command, including checkpoints (`save`) that let later tests skip the long installs (`after-homebrew`, `after-tools`).

- `tests/bench ssh test-1 CMD` runs a command inside (no password to type); `tests/bench watch test-1` runs the installer in Terminal inside the copy's window, to watch it.
- `tests/drive` answers the installer like a person (the plan's Return, the phone question, the password, the key from a file); run it inside a copy.
- **Turn any VPN off first:** with one on, the copy's downloads from GitHub crawl.
- **Restart the copy after changing the code** (`stop`, then `start`): the shared folder can keep showing an older file.
- A copy's keychain is locked over ssh; `security unlock-keychain` unlocks it, as a desktop login does.
