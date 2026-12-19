#!/usr/bin/env bash
# The throwaway test backend for the iOS journey, on the same Mac as the simulator (ios-journey.yml runs it in the
# background while the app builds). Docker through Colima; only the Supabase services the app needs; then the
# website. Writes backend.ready (and backend.env) when everything answers, or backend.failed.
set -Eeuo pipefail
trap 'touch backend.failed' ERR
t0=$(date +%s); el() { echo "[$(( $(date +%s) - t0 ))s] $*"; }
export HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_INSTALL_CLEANUP=1
el "installing Colima and Docker"; brew install colima docker >/dev/null 2>&1
el "starting Colima"; colima start --cpu 2 --memory 4 --disk 30   # leave room for the simulator: 3 CPUs and 8 GB starved the runner (lost communication, 18 Dec) >/dev/null 2>&1
el "starting Supabase"
X=studio,imgproxy,edge-runtime,logflare,vector,supavisor,postgres-meta
# Its built-in health check gives up on live updates (realtime) on this slower machine; we wait for it ourselves.
supabase start -x $X --ignore-health-check
supabase status -o env > .sb.env; set -a; . ./.sb.env; set +a
for i in $(seq 1 90); do [ "$(curl -s -o /dev/null -w '%{http_code}' "$API_URL/auth/v1/health" -H "apikey: $ANON_KEY")" = 200 ] && break; sleep 5; done
el "sign-in service up"
for i in $(seq 1 120); do docker ps --format '{{.Names}} {{.Status}}' | grep -q 'realtime.*(healthy)' && break; sleep 5; done
docker ps --format '{{.Names}} {{.Status}}'
docker ps --format '{{.Names}} {{.Status}}' | grep -q 'realtime.*(healthy)' || { el "live updates never became healthy"; touch backend.failed; exit 1; }
el "live updates healthy"
[ "$ANON_KEY" = "$(node -e "console.log(require('./scripts/local-keys.json').anon)")" ] || { el "local key differs from the one built into the app"; touch backend.failed; exit 1; }
docker exec supabase_db_offday-test psql -U postgres -v ON_ERROR_STOP=1 -c "create or replace function public.on_notification_push() returns trigger language plpgsql as \$\$ begin return new; end \$\$;" >/dev/null
el "building the website"
NEXT_PUBLIC_SUPABASE_URL=$API_URL NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=$ANON_KEY NEXT_PUBLIC_SITE_URL=http://127.0.0.1:3000 \
  npx next build > next-build.log 2>&1 || { tail -40 next-build.log; touch backend.failed; exit 1; }
nohup npx next start -p 3000 > next.log 2>&1 &
for i in $(seq 1 60); do curl -s -o /dev/null http://127.0.0.1:3000/login && break; sleep 2; done
{ echo "SUPABASE_URL=$API_URL"; echo "SUPABASE_ANON_KEY=$ANON_KEY"; echo "SUPABASE_SERVICE_ROLE_KEY=$SERVICE_ROLE_KEY"; echo "MAILPIT_URL=${INBUCKET_URL:-http://127.0.0.1:54324}"; } > backend.env
el "backend ready"; touch backend.ready
