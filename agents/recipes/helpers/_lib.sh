# Shared bits for the shell helpers — source it:  . "$(dirname "$0")/../_lib.sh"
# local.env (private, git-ignored), the run's work folder W, the API base. See agents/recipes/helper-scripts.md.
HELPERS="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HELPERS/../../.." && pwd)"
if [ -f "$HELPERS/local.env" ]; then set -a; . "$HELPERS/local.env"; set +a; fi
W="${W:-$ROOT/prototype/data/evidence/helpers/work}"; mkdir -p "$W"
API="${PROCOL_API:-https://sec-api.ag-ri.in/api}"
