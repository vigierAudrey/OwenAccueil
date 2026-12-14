#!/bin/sh
# Met le serveur à jour avec ce qui est publié sur GitHub (branche main).
# Lancé par cron toutes les 2 minutes :
#   */2 * * * * /home/audrey/owen-app/deploy/update.sh
# Les copies du serveur ne sont jamais modifiées à la main : on s'aligne sur GitHub.

set -u
cd "$(dirname "$0")/.." || exit 1
LOG=logs/update.log
mkdir -p logs www

sync() { # dossier
  git -C "$1" fetch -q origin main 2>>"$LOG" || return
  [ "$(git -C "$1" rev-parse HEAD)" = "$(git -C "$1" rev-parse origin/main)" ] && return
  git -C "$1" reset -q --hard origin/main && echo "$(date '+%F %T') $1 -> $(git -C "$1" log -1 --format='%h %s')" >>"$LOG"
}

sync .
for app in FrancaisOwen MathsOwen AnglaisOwen; do
  if [ -d "www/$app/.git" ]; then
    sync "www/$app"
  else
    git clone -q "https://github.com/vigierAudrey/$app.git" "www/$app" 2>>"$LOG" &&
      echo "$(date '+%F %T') www/$app clonée" >>"$LOG"
  fi
done

# Le journal ne grossit pas indéfiniment.
[ "$(wc -l <"$LOG")" -gt 2000 ] && tail -n 500 "$LOG" >"$LOG.tmp" && mv "$LOG.tmp" "$LOG"
exit 0
