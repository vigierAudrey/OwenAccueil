"""Importe des sauvegardes exportées depuis les applis (espace parents → Exporter) sur le serveur.

Crée le profil de l'enfant s'il n'existe pas, puis une sauvegarde par appli (progression + réglages).
Une sauvegarde déjà présente sur le serveur n'est remplacée qu'avec --force.

    python3 tools/import-saves.py --api https://owen.blobsurf.com/api --name Owen --avatar 🦊 \\
        francais-owen-2026-12-14.json maths-owen-2026-12-14.json anglais-owen-2026-12-14.json

Identifiants superuser : variables d'environnement PB_EMAIL et PB_PASSWORD (jamais en argument).
"""
import argparse, json, os, re, secrets, sys, urllib.error, urllib.request

APP_OF = {'francais': 'francais', 'maths': 'maths', 'anglais': 'anglais'}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--api', required=True)
    ap.add_argument('--name', required=True)
    ap.add_argument('--avatar', default='')
    ap.add_argument('--force', action='store_true')
    ap.add_argument('--editor', action='append', help='e-mail d’un parent qui modifie les réglages')
    ap.add_argument('--viewer', action='append', help='e-mail d’un parent en lecture seule')
    ap.add_argument('files', nargs='*')
    args = ap.parse_args()

    def req(method, path, body=None, token=None):
        r = urllib.request.Request(args.api + path, data=json.dumps(body).encode() if body is not None else None, method=method)
        r.add_header('Content-Type', 'application/json')
        if token:
            r.add_header('Authorization', token)
        try:
            with urllib.request.urlopen(r) as resp:
                return json.loads(resp.read() or b'{}')
        except urllib.error.HTTPError as e:
            sys.exit(f'Erreur {e.code} sur {method} {path} : {e.read().decode()[:300]}')

    su = req('POST', '/collections/_superusers/auth-with-password', {'identity': os.environ['PB_EMAIL'], 'password': os.environ['PB_PASSWORD']})['token']

    kids = req('GET', f'/collections/children/records?filter=(name="{args.name}")', None, su)['items']
    if kids:
        kid = kids[0]
        print(f'Profil existant : {kid["name"]} ({kid["id"]})')
    else:
        pw = secrets.token_urlsafe(32)  # jamais utilisé : on ne se connecte pas en tant qu'enfant par mot de passe
        kid = req('POST', '/collections/children/records', {'name': args.name, 'avatar': args.avatar, 'password': pw, 'passwordConfirm': pw}, su)
        print(f'Profil créé : {kid["name"]} ({kid["id"]})')

    # Parents : editors (modifient les réglages) et viewers (consultent).
    rel = {}
    for field, emails in [('editors', args.editor), ('viewers', args.viewer)]:
        if emails:
            ids = []
            for email in emails:
                found = req('GET', f'/collections/users/records?filter=(email="{email}")', None, su)['items']
                if not found:
                    sys.exit(f'Compte parent introuvable : {email} (le créer d’abord dans l’admin)')
                ids.append(found[0]['id'])
            rel[field] = ids
    if rel:
        req('PATCH', f'/collections/children/records/{kid["id"]}', rel, su)
        print('Parents reliés :', ', '.join(f'{k}={len(v)}' for k, v in rel.items()))

    for path in args.files:
        m = re.match(r'(francais|maths|anglais)-', os.path.basename(path))
        if not m:
            sys.exit(f'Nom de fichier inattendu : {path}')
        app = APP_OF[m.group(1)]
        state = json.load(open(path, encoding='utf-8'))
        settings = state.pop('settings')
        existing = req('GET', f'/collections/saves/records?filter=(child="{kid["id"]}"%26%26app="{app}")', None, su)['items']
        if existing and not args.force:
            print(f'  {app} : déjà sur le serveur, ignorée (--force pour remplacer)')
            continue
        body = {'child': kid['id'], 'app': app, 'data': state, 'settings': settings}
        if existing:
            body['rev'] = (existing[0].get('rev') or 0) + 1
            req('PATCH', f'/collections/saves/records/{existing[0]["id"]}', body, su)
        else:
            req('POST', '/collections/saves/records', body, su)
        print(f'  {app} : ⭐ {state.get("stars", 0)}, {len(state.get("progress", {}))} éléments, {len(state.get("history", []))} séances')
    print(kid['id'])


main()
