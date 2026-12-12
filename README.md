# Sublingual OS Installer

One line to set up Sublingual OS on a Mac: the tools, Claude Code's settings for Sublingual OS, the Claude desktop app, and your deck, ending in your first session.

**Status: in development.** v0.1.0 is not released yet; there is nothing to install. When it is, the one-liner goes here, pinned to a release tag.

## Working on the installer

### What you need

- **Homebrew.**
- **shellcheck**, which checks shell scripts for mistakes: `brew install shellcheck`.
- **Tart**, which runs throwaway macOS virtual machines for testing (the bench, below):
  - `brew trust openai/tools`
  - `brew install --ignore-dependencies openai/tools/tart` (its networking helper, `softnet`, needs macOS 26; the bench doesn't use it)

### shellcheck: every shell file, before every commit

The installer is written for the bash every Mac ships (3.2, `#!/bin/bash`). Every shell file must pass shellcheck before it's committed:

```
shellcheck tests/bench
```

List every shell file in the repository on that line as they're added (`install.sh`, `sos`, the files in `lib/` and the stages). A warning is fixed, not silenced; if one truly doesn't apply, disable it on that line with a `# shellcheck disable=SCxxxx` comment saying why.

### The bench: testing on a clean Mac

Every test runs in a copy of a clean Mac, `sos-fresh-sequoia`, and the copy is thrown away afterwards. `sos-fresh-sequoia` is Tart's `macos-sequoia-vanilla` image with three conveniences undone, so it behaves like a new Mac: `sudo` asks for a password, Gatekeeper is on, and Apple's developer tools are missing.

```
tests/bench new test-1
tests/bench start test-1
tests/bench ssh test-1
tests/bench delete test-1
```

Inside a running copy, this repository is shared read-only at `"/Volumes/My Shared Files/installer"`. The password is `admin`. `tests/bench` on its own shows every command, including checkpoints (`save`) that let later tests skip the long installs.
