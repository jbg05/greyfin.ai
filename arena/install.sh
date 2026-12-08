#!/bin/sh
# The Greyfin SDK and MCP server into ~/.greyfin, from the Arena that served this file.
#   export GREYFIN_API_KEY=gfk_...   (your key, from the Arena's Connect page)
#   curl -fsSL <the Arena's address>/install.sh | sh
set -eu
: "${GREYFIN_API_KEY:?set GREYFIN_API_KEY to your key first}"
echo "Your key is used under the Greyfin Arena Terms of Use, version 2026-12-07b: https://greyfin.ai/arena/terms.txt"
BASE="${GREYFIN_BASE_URL:-__BASE__}"
umask 077
mkdir -p "$HOME/.greyfin" && cd "$HOME/.greyfin"
# the key goes to curl in a file, not on its command line, where other users' `ps` could read it
trap 'rm -f "$HOME/.greyfin/.auth"' EXIT
printf 'Authorization: Bearer %s\n' "$GREYFIN_API_KEY" > .auth
curl -fsS -H @.auth "$BASE/sdk/greyfin.zip" -o greyfin.zip; rm -f .auth
python3 -m zipfile -e greyfin.zip sdk  # python3 is all it needs: no unzip
python3 -m venv venv
venv/bin/pip install -q -r sdk/requirements.txt
# the SDK on the venv's path, so ~/.greyfin/venv/bin/python can `import greyfin` as it is
venv/bin/python -c 'import os, sysconfig; open(os.path.join(sysconfig.get_paths()["purelib"], "greyfin.pth"), "w").write(os.path.expanduser("~/.greyfin/sdk") + "\n")'
rm -f key && printf '%s' "$GREYFIN_API_KEY" > key && chmod 600 key
echo "Greyfin SDK and MCP server in ~/.greyfin; key in ~/.greyfin/key"
