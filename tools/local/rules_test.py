"""Teste les règles d'accès de la base des applis d'Owen sur un PocketBase local."""
import json, secrets, sys, time, urllib.request, urllib.error

B = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8091/api'
ok_count = fail_count = 0


def req(method, path, body=None, token=None):
    data = json.dumps(body).encode() if body is not None else None
    r = urllib.request.Request(B + path, data=data, method=method)
    r.add_header('Content-Type', 'application/json')
    if token:
        r.add_header('Authorization', token)
    try:
        with urllib.request.urlopen(r) as resp:
            return resp.status, json.loads(resp.read() or b'{}')
    except urllib.error.HTTPError as e:
        return e.code, json.loads(e.read() or b'{}')


def check(label, cond):
    global ok_count, fail_count
    if cond:
        ok_count += 1
        print('  ok  ', label)
    else:
        fail_count += 1
        print('  FAIL', label)


def login(coll, email, pw):
    time.sleep(2)  # limite anti-essais : 2 connexions / 3 s par IP
    s, d = req('POST', f'/collections/{coll}/auth-with-password', {'identity': email, 'password': pw})
    return d.get('token')


SU = login('_superusers', 'test@local.test', 'testtest1234')
users = {}
for n in ['mom', 'dad', 'eve']:
    pw = n * 3 + '1234'
    s, d = req('POST', '/collections/users/records', {'email': f'{n}@local.test', 'password': pw, 'passwordConfirm': pw, 'name': n, 'verified': True}, SU)
    if s != 200:
        s, d = req('GET', f'/collections/users/records?filter=(email="{n}@local.test")', None, SU)
        d = d['items'][0]
    users[n] = d['id']
pw = secrets.token_urlsafe(24)
s, kid = req('POST', '/collections/children/records', {'name': 'Owen', 'avatar': '🦊', 'editors': [users['mom']], 'viewers': [users['dad']], 'password': pw, 'passwordConfirm': pw}, SU)
check('superuser crée Owen', s == 200)
KID = kid['id']

MOM = login('users', 'mom@local.test', 'mommommom1234')
DAD = login('users', 'dad@local.test', 'daddaddad1234')
EVE = login('users', 'eve@local.test', 'eveeveeve1234')
check('les parents se connectent', MOM and DAD and EVE)

s, d = req('POST', '/collections/users/auth-with-password', {'identity': 'mom@local.test', 'password': 'faux'})
codes = [req('POST', '/collections/users/auth-with-password', {'identity': 'mom@local.test', 'password': 'faux'})[0] for _ in range(4)]
check('essais de mot de passe en rafale bloqués (429)', 429 in codes)
time.sleep(3)
print('Inscription et connexion enfant')
s, _ = req('POST', '/collections/users/records', {'email': 'x@local.test', 'password': 'xxxxxxxx1234', 'passwordConfirm': 'xxxxxxxx1234'})
check('inscription publique refusée', s != 200)
s, _ = req('POST', '/collections/children/auth-with-password', {'identity': 'Owen', 'password': pw})
check('connexion enfant par mot de passe refusée', s != 200)

print('Relier un appareil')
s, d = req('POST', '/owen/link', {'child': KID})
check('sans compte : refusé', s == 401)
s, d = req('POST', '/owen/link', {'child': KID}, EVE)
check('parent non relié : refusé', s == 403)
s, d = req('POST', '/owen/link', {'child': KID}, DAD)
check('papa (lecteur) peut relier un appareil', s == 200 and d.get('token'))
s, d = req('POST', '/owen/link', {'child': KID}, MOM)
check('maman peut relier un appareil', s == 200 and d['child']['name'] == 'Owen')
KT = d['token']

print('Sauvegardes')
s, rec = req('POST', '/collections/saves/records', {'child': KID, 'app': 'francais', 'data': {'stars': 5}}, KT)
check('Owen crée sa sauvegarde', s == 200)
SID = rec.get('id')
s, _ = req('POST', '/collections/saves/records', {'child': KID, 'app': 'francais', 'data': {}}, KT)
check('pas de doublon (enfant, appli)', s != 200)
s, _ = req('POST', '/collections/saves/records', {'child': KID, 'app': 'maths', 'data': {}, 'settings': {'x': 1}}, KT)
check('Owen ne peut pas créer avec des réglages', s != 200)
s, _ = req('PATCH', f'/collections/saves/records/{SID}', {'data': {'stars': 9}, 'rev': 1}, KT)
check('Owen met à jour sa progression', s == 200)
s, _ = req('PATCH', f'/collections/saves/records/{SID}', {'data': {'stars': 8}, 'rev': 1}, KT)
check('version dépassée refusée (409)', s == 409)
s, _ = req('PATCH', f'/collections/saves/records/{SID}', {'settings': {'units': {}}}, KT)
check('Owen ne peut pas changer les réglages', s != 200)
s, _ = req('PATCH', f'/collections/saves/records/{SID}', {'child': users['eve']}, KT)
check('Owen ne peut pas changer de propriétaire', s != 200)
s, _ = req('PATCH', f'/collections/saves/records/{SID}', {'settings': {'questionsPerSession': 5}}, MOM)
check('maman change les réglages', s == 200)
s, _ = req('PATCH', f'/collections/saves/records/{SID}', {'settings': {'questionsPerSession': 20}}, DAD)
check('papa ne peut pas changer les réglages', s != 200)
s, _ = req('PATCH', f'/collections/saves/records/{SID}', {'data': {'stars': 0}, 'rev': 2}, DAD)
check('papa ne peut pas changer la progression', s != 200)
s, d = req('GET', f'/collections/saves/records?filter=(child="{KID}")', None, DAD)
check('papa voit la progression', s == 200 and d['totalItems'] == 1 and d['items'][0]['settings']['questionsPerSession'] == 5)
s, d = req('GET', '/collections/saves/records', None, EVE)
check('une inconnue ne voit rien', s == 200 and d['totalItems'] == 0)
s, d = req('GET', '/collections/saves/records', None, None)
check('un visiteur anonyme ne voit rien', d.get('totalItems', 0) == 0)
s, d = req('GET', f'/collections/saves/records/{SID}', None, EVE)
check('une inconnue ne peut pas lire par id', s == 404)
s, _ = req('DELETE', f'/collections/saves/records/{SID}', None, MOM)
check('suppression interdite via l’API', s != 204)
s, d = req('GET', '/collections/children/records', None, EVE)
check('une inconnue ne voit pas les enfants', d.get('totalItems', 0) == 0)
s, d = req('GET', '/collections/children/records', None, DAD)
check('papa voit Owen', d.get('totalItems') == 1)
s, _ = req('PATCH', f'/collections/children/records/{KID}', {'viewers': [users['eve']]}, MOM)
check('personne ne modifie un profil enfant via l’API', s != 200)
s, d = req('GET', '/collections/users/records', None, DAD)
check('papa ne voit que son propre compte', d.get('totalItems') == 1)

print('Déconnecter tous les appareils')
s, _ = req('POST', '/owen/revoke', {'child': KID}, DAD)
check('papa ne peut pas', s == 403)
s, _ = req('POST', '/owen/revoke', {'child': KID}, MOM)
check('maman peut', s == 200)
s, _ = req('PATCH', f'/collections/saves/records/{SID}', {'data': {'stars': 1}, 'rev': 2}, KT)
check('l’ancien jeton ne marche plus', s != 200)

print(f'\n{ok_count} ok, {fail_count} échec(s)')
sys.exit(1 if fail_count else 0)
