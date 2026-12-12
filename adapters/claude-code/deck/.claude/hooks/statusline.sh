#!/bin/bash
# Sublingual OS status line for Claude Code.
#
#   ◌── sublingual os ─ ●●○○○ 32% · +128 −14
#
# "◌── sublingual os" in the brand gradient (the app's --sos-brand-gradient:
# mauve, lavender, blue, sky, teal), one colour per character; how full the
# conversation is, its dots green, yellow, peach or red by how full (under 50,
# 50, 70, 85%); lines added (green) and removed (red) since the last save, new
# files counted, big numbers shortened, shown only when something changed.
# Everything else dim.
# True colour where the terminal has it, the nearest of 256 colours otherwise.

set -u

input="$(cat)"
DIR="$(printf '%s' "$input" | jq -r '.workspace.current_dir // .cwd // ""' 2>/dev/null)"
[ -n "$DIR" ] || DIR="$PWD"
PCT="$(printf '%s' "$input" | jq -r '.context_window.used_percentage // 0' 2>/dev/null)"
PCT="${PCT%%.*}"
case "$PCT" in ''|*[!0-9]*) PCT=0 ;; esac

# ── Colours ────────────────────────────────────────────────────────────────
TRUE_COLOUR=0
case "${COLORTERM:-}" in truecolor|24bit) TRUE_COLOUR=1 ;; esac
RESET=$'\033[0m'
DIM=$'\033[2m'

colour() { # r g b fallback-256
    if [ "$TRUE_COLOUR" = 1 ]; then printf '\033[38;2;%s;%s;%sm' "$1" "$2" "$3"
    else printf '\033[38;5;%sm' "$4"; fi
}

# The gradient's five stops, and the 256-colour stand-in for each.
STOPS_R=(203 180 137 137 148)
STOPS_G=(166 190 180 220 226)
STOPS_B=(247 254 250 235 213)
STOPS_256=(183 147 111 117 116)

# The colour at a point along the gradient: pos of total (0-based).
gradient_colour() { # pos total
    local pos="$1" total="$2" t seg f r g b k
    t=$(( total > 1 ? pos * 400 / (total - 1) : 0 ))   # 0..400, four segments
    seg=$(( t / 100 )); [ "$seg" -gt 3 ] && seg=3
    f=$(( t - seg * 100 ))
    r=$(( STOPS_R[seg] + (STOPS_R[seg + 1] - STOPS_R[seg]) * f / 100 ))
    g=$(( STOPS_G[seg] + (STOPS_G[seg + 1] - STOPS_G[seg]) * f / 100 ))
    b=$(( STOPS_B[seg] + (STOPS_B[seg + 1] - STOPS_B[seg]) * f / 100 ))
    k=$(( f < 50 ? seg : seg + 1 ))
    colour "$r" "$g" "$b" "${STOPS_256[k]}"
}

# The branded mark and name, one character per entry: bash 3.2 can split
# multi-byte characters (◌, ─) when slicing a string, so they're listed.
BRAND_CHARS=("◌" "─" "─" " " "s" "u" "b" "l" "i" "n" "g" "u" "a" "l" " " "o" "s")

brand() {
    local i n=${#BRAND_CHARS[@]} out=""
    for (( i = 0; i < n; i++ )); do
        if [ "${BRAND_CHARS[i]}" = " " ]; then out+=" "; continue; fi
        out+="$(gradient_colour "$i" "$n")${BRAND_CHARS[i]}"
    done
    printf '%s%s' "$out" "$RESET"
}

GREEN="$(colour 166 227 161 151)"
RED="$(colour 243 139 168 211)"

# ── How full the conversation is: five dots ────────────────────────────────
FILLED=$(( (PCT + 19) / 20 )); [ "$FILLED" -gt 5 ] && FILLED=5
# Safe, warning, danger: one colour for all the filled dots, by zone
# (the cutoffs of the sos-labs status line), in the brand's Catppuccin colours.
if   [ "$PCT" -ge 85 ]; then ZONE="$(colour 243 139 168 211)"   # red
elif [ "$PCT" -ge 70 ]; then ZONE="$(colour 250 179 135 216)"   # peach
elif [ "$PCT" -ge 50 ]; then ZONE="$(colour 249 226 175 223)"   # yellow
else                          ZONE="$(colour 166 227 161 151)"   # green
fi
DOTS=""
for (( i = 1; i <= 5; i++ )); do
    if [ "$i" -le "$FILLED" ]; then DOTS+="${ZONE}●${RESET}"
    else DOTS+="${DIM}○${RESET}"; fi
done

# ── Lines changed since the last save ──────────────────────────────────────
ADDED=0; REMOVED=0
if git -C "$DIR" rev-parse --is-inside-work-tree >/dev/null 2>&1; then
    while read -r a r _; do
        case "$a$r" in *[!0-9]*) continue ;; esac   # binary files show "-"
        ADDED=$(( ADDED + a )); REMOVED=$(( REMOVED + r ))
    done < <(git -C "$DIR" diff --numstat HEAD 2>/dev/null)
    while IFS= read -r -d '' f; do
        [ -f "$DIR/$f" ] || continue
        grep -Iq . "$DIR/$f" 2>/dev/null || continue   # text files only
        n="$(wc -l < "$DIR/$f" 2>/dev/null | tr -d ' ')"
        case "$n" in ''|*[!0-9]*) n=0 ;; esac
        ADDED=$(( ADDED + n ))
    done < <(git -C "$DIR" ls-files --others --exclude-standard -z 2>/dev/null)
fi

# Big numbers shortened: 12345 -> 12.3k, 1234567 -> 1.2M.
short() {
    local n="$1"
    if [ "$n" -ge 1000000 ]; then printf '%d.%dM' $(( n / 1000000 )) $(( n % 1000000 / 100000 ))
    elif [ "$n" -ge 10000 ]; then printf '%d.%dk' $(( n / 1000 )) $(( n % 1000 / 100 ))
    else printf '%d' "$n"; fi
}

CHANGES=""
if [ "$ADDED" -gt 0 ] || [ "$REMOVED" -gt 0 ]; then
    CHANGES=" ${DIM}·${RESET} ${GREEN}+$(short "$ADDED")${RESET} ${RED}−$(short "$REMOVED")${RESET}"
fi

printf '%s %s─%s %s %s%s%%%s%s\n' \
    "$(brand)" "$DIM" "$RESET" "$DOTS" "$DIM" "$PCT" "$RESET" "$CHANGES"
