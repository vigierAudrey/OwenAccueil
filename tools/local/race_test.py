"""20 envois simultanés avec la même version : un seul doit passer."""
import json, sys, threading, urllib.request, urllib.error
B = 'http://127.0.0.1:8091/api'
def req(m, p, b=None, t=None):
    r = urllib.request.Request(B + p, data=json.dumps(b).encode() if b is not None else None, method=m)
    r.add_header('Content-Type', 'application/json')
    if t: r.add_header('Authorization', t)
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read())
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b'{}')
su = req('POST', '/collections/_superusers/auth-with-password', {'identity': 'test@local.test', 'password': 'testtest1234'})[1]['token']
rec = req('GET', '/collections/saves/records?filter=(app="anglais")', None, su)[1]['items'][0]
rev = rec.get('rev') or 0
codes = []
def go(i):
    codes.append(req('PATCH', f'/collections/saves/records/{rec["id"]}', {'data': {**rec['data'], 'stars': 1000 + i}, 'rev': rev + 1}, su)[0])
ts = [threading.Thread(target=go, args=(i,)) for i in range(20)]
[t.start() for t in ts]; [t.join() for t in ts]
print('codes:', sorted(codes))
print('un seul succès' if codes.count(200) == 1 and codes.count(409) == 19 else 'ÉCHEC')
