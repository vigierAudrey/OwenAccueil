#!/bin/bash
# Lance un PocketBase LOCAL de test (port 8091) avec l'accueil et les 3 applis, base neuve,
# parents de test (mom@local.test / dad@local.test) et import des sauvegardes passées en argument.
#   tools/local/run.sh ../exportAppOwen/*.json
#   python3 tools/local/rules_test.py   # règles d'accès (sur une base sans enfant : relancer run.sh sans fichiers)
#   python3 tools/local/race_test.py    # envois simultanés
#   node tools/local/e2e.mjs            # deux appareils dans Chromium (Playwright)
# Le binaire pocketbase et les fichiers de test vont dans /tmp/owen-pb (jamais dans Git).
set -e
FILES=(); for f in "$@"; do FILES+=("$(realpath "$f")"); done
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"; DEV="$(dirname "$ROOT")"; W=/tmp/owen-pb; V=0.40.6
mkdir -p $W && cd $W
[ -x pocketbase ] || { curl -sLO https://github.com/pocketbase/pocketbase/releases/download/v$V/pocketbase_${V}_linux_amd64.zip && unzip -oq pocketbase_${V}_linux_amd64.zip pocketbase; }
[ -f pb.pid ] && kill "$(cat pb.pid)" 2>/dev/null || true; sleep 1
rm -rf data www && cp -r "$ROOT/www" www
for a in FrancaisOwen:FrançaisOwen MathsOwen:MathsOwen AnglaisOwen:AnglaisOwen; do
  mkdir -p www/${a%%:*}; (cd "$DEV/${a##*:}" && git ls-files -co --exclude-standard | tar -cf - -T -) | tar -xf - -C www/${a%%:*}
done
./pocketbase migrate up --dir=data --migrationsDir="$ROOT/pb_migrations" >/dev/null
./pocketbase superuser upsert test@local.test 'testtest1234' --dir=data >/dev/null
./pocketbase serve --http=127.0.0.1:8091 --dir=data --publicDir=www --migrationsDir="$ROOT/pb_migrations" --hooksDir="$ROOT/pb_hooks" > serve.log 2>&1 &
echo $! > pb.pid
for i in $(seq 1 20); do curl -s 127.0.0.1:8091/api/health >/dev/null && break; sleep 0.5; done
[ ${#FILES[@]} -eq 0 ] && { echo "PocketBase local : http://127.0.0.1:8091 (base vide)"; exit 0; }
python3 - <<'PY'
import json,urllib.request
B='http://127.0.0.1:8091/api'
def req(m,p,b=None,t=None):
    r=urllib.request.Request(B+p,data=json.dumps(b).encode() if b else None,method=m); r.add_header('Content-Type','application/json')
    if t: r.add_header('Authorization',t)
    return json.loads(urllib.request.urlopen(r).read())
su=req('POST','/collections/_superusers/auth-with-password',{'identity':'test@local.test','password':'testtest1234'})['token']
for n,name in [('mom','Maman'),('dad','Papa')]:
    pw=n*3+'1234'; req('POST','/collections/users/records',{'email':f'{n}@local.test','password':pw,'passwordConfirm':pw,'name':name,'verified':True},su)
PY
sleep 3
PB_EMAIL=test@local.test PB_PASSWORD=testtest1234 python3 "$ROOT/tools/import-saves.py" --api http://127.0.0.1:8091/api --name Owen --avatar 🦊 --editor mom@local.test --viewer dad@local.test "${FILES[@]}"
echo "PocketBase local : http://127.0.0.1:8091"
