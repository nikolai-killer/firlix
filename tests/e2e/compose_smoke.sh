#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

: "${E2E_OPERATOR_USERNAME:?Export E2E_OPERATOR_USERNAME before running the smoke check}"
: "${E2E_OPERATOR_PASSWORD:?Export E2E_OPERATOR_PASSWORD before running the smoke check}"
PUBLIC_FRONTEND_URL="${PUBLIC_FRONTEND_URL:-http://localhost:8080}"
PUBLIC_API_URL="${PUBLIC_API_URL:-http://localhost:8000}"

COMPOSE=(docker compose)
WORK_DIR="$(mktemp -d)"
stack_started=0
cleanup() {
  # Deliberately do not pass -v: the named PostgreSQL volume must survive.
  if [[ "$stack_started" == 1 ]]; then
    "${COMPOSE[@]}" down
  fi
  rm -rf "$WORK_DIR"
}
trap cleanup EXIT

"${COMPOSE[@]}" config --quiet
stack_started=1
"${COMPOSE[@]}" up --build -d

ready=0
for _ in $(seq 1 60); do
  if curl --fail --silent "$PUBLIC_API_URL/api/v1/health/ready" >/dev/null; then
    ready=1
    break
  fi
  sleep 2
done
if [[ "$ready" != 1 ]]; then
  printf 'API did not become ready.\n' >&2
  exit 1
fi

login_body="$(E2E_OPERATOR_USERNAME="$E2E_OPERATOR_USERNAME" E2E_OPERATOR_PASSWORD="$E2E_OPERATOR_PASSWORD" python3 -I -c 'import json,os; print(json.dumps({"username": os.environ["E2E_OPERATOR_USERNAME"], "password": os.environ["E2E_OPERATOR_PASSWORD"]}))')"
login_response="$(curl --fail --silent --show-error \
  --cookie-jar "$WORK_DIR/cookies.txt" \
  -H "Origin: $PUBLIC_FRONTEND_URL" \
  -H 'Content-Type: application/json' \
  --data "$login_body" \
  "$PUBLIC_API_URL/api/v1/auth/login")"
csrf_token="$(printf '%s' "$login_response" | python3 -I -c 'import json,sys; print(json.load(sys.stdin)["csrfToken"])')"
session_name="Compose persistence check $(date +%s)"
session_body="$(SESSION_NAME="$session_name" python3 -I -c 'import json,os; print(json.dumps({"name": os.environ["SESSION_NAME"]}))')"
created_session="$(curl --fail --silent --show-error \
  --cookie "$WORK_DIR/cookies.txt" \
  -H "Origin: $PUBLIC_FRONTEND_URL" \
  -H "X-CSRF-Token: $csrf_token" \
  -H 'Content-Type: application/json' \
  --data "$session_body" \
  "$PUBLIC_API_URL/api/v1/sessions")"
session_id="$(printf '%s' "$created_session" | python3 -I -c 'import json,sys; print(json.load(sys.stdin)["id"])')"

"${COMPOSE[@]}" restart api
ready=0
for _ in $(seq 1 60); do
  if curl --fail --silent "$PUBLIC_API_URL/api/v1/health/ready" >/dev/null; then
    ready=1
    break
  fi
  sleep 2
done
if [[ "$ready" != 1 ]]; then
  printf 'API did not become ready after restart.\n' >&2
  exit 1
fi

sessions="$(curl --fail --silent --show-error \
  --cookie "$WORK_DIR/cookies.txt" \
  -H "Origin: $PUBLIC_FRONTEND_URL" \
  "$PUBLIC_API_URL/api/v1/sessions")"
printf '%s' "$sessions" | EXPECTED_SESSION_ID="$session_id" python3 -I -c '
import json, os, sys
expected = os.environ["EXPECTED_SESSION_ID"]
items = json.load(sys.stdin)
assert any(item["id"] == expected for item in items), "session did not persist after API restart"
'
printf 'Compose smoke check passed; session %s survived an API restart.\n' "$session_id"
