#!/bin/sh
# Rebuild every realm diorama from the owner's paintings, and copy the Drifter pieces.
# Output is private and gitignored (apps/screen/public/realms/). Usage: build_realms.sh [zone ...]
set -e
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
PY="$HOME/Developer/echoes-tools/depth/.venv/bin/python"
CACHE="$HOME/Developer/echoes-3d/realms"
OUT="$ROOT/apps/screen/public/realms"
mkdir -p "$OUT/drifters"
build() { # zone cache-name painting
  zone="$1"; depth="$CACHE/$2_depth"; src="$ROOT/references/$3"
  mkdir -p "$(dirname "$depth")"
  [ -f "$depth.npy" ] || "$PY" "$HOME/Developer/echoes-tools/depth/run_depth.py" "$src" "$depth"
  "$PY" -I "$ROOT/tools/art/build_diorama.py" "$src" "$depth.npy" "$OUT/$zone"
}
want() { [ $# -eq 0 ] || [ -n "$(echo " $ZONES " | grep " $1 ")" ]; }
ZONES="$*"
want forest-falls && build forest-falls forest/falls "forest/Enchanted Forest Bridge and Waterfalls.png"
want forest-pond && build forest-pond forest/pond "forest/Sunlit Woodland Pond with Lilies.png"
want kingdom-city && build kingdom-city kingdom/city "underwater/Enchanted Underwater Crystal City.png"
want kingdom-ruins && build kingdom-ruins kingdom/ruins "underwater/Enchanted Underwater Ruins.png"
want heart && build heart heart/shrine "heart/Floating Crystal Heart Shrine.png"
cp "$ROOT"/apps/world-unity/Assets/_Game/Resources/Drifters/*.png "$OUT/drifters/"
