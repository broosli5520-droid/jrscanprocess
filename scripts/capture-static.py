"""Builds a read-only design preview (no server needed): captures API responses from a
running local Worker into dist-static/snapshot.json. Used only for sharing a preview link.
Usage: (local worker running with seed data) python3 scripts/capture-static.py
"""
import json, urllib.request, http.cookiejar, os, sys
BASE = 'http://127.0.0.1:8787'
cj = http.cookiejar.CookieJar(); op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(cj))
def req(path, data=None, method=None, h=None):
    r = urllib.request.Request(BASE + path, data=json.dumps(data).encode() if data is not None else None, method=method or ('POST' if data is not None else 'GET'), headers={'Content-Type': 'application/json', **(h or {})})
    with op.open(r) as f: return json.loads(f.read())
login = req('/api/auth/login', {'email': os.environ.get('ADMIN_EMAIL', 'owner@example.com'), 'password': os.environ.get('ADMIN_PASSWORD', 'Strongpass123')})
out = {}
def grab(path):
    try: out[path] = req(path)
    except Exception as e: print('skip', path, e)
    return out.get(path)
# public
boot = grab('/api/public/bootstrap')
for k in ['home', 'about', 'services', 'portfolio', 'process', 'industries', 'gallery', 'resources', 'faq', 'request-quote', 'order', 'track-order', 'contact', 'privacy-policy', 'terms']: grab(f'/api/public/page/{k}')
for p in ['services', 'projects', 'faqs', 'testimonials', 'resources', 'gallery']: grab(f'/api/public/{p}')
for s in out['/api/public/services']: grab(f"/api/public/services/{s['slug']}")
for p in out['/api/public/projects']:
    d = grab(f"/api/public/projects/{p['slug']}")
    if d and d['gallery']: grab(f"/api/public/media-meta?ids={','.join(map(str, d['gallery']))}")
for r in out['/api/public/resources']: grab(f"/api/public/resources/{r['slug']}")
# admin (read-only preview)
out['/api/auth/status'] = {'setupNeeded': False, 'user': {'id': 1, 'name': 'Preview visitor', 'email': 'read-only preview', 'role': 'viewer'}, 'csrf': None}
grab('/api/admin/overview'); grab('/api/admin/orders?q=&status=&kind=&page=1')
for o in out['/api/admin/orders?q=&status=&kind=&page=1']['rows']: grab(f"/api/admin/orders/{o['id']}")
for e in ['services', 'service_categories', 'projects', 'faqs', 'testimonials', 'resources']:
    rows = grab(f'/api/admin/c/{e}')
    for r in rows or []: grab(f"/api/admin/c/{e}/{r['id']}")
grab('/api/admin/pages')
for p in out['/api/admin/pages']: grab(f"/api/admin/pages/{p['key']}")
med = grab('/api/admin/media?q=&folder=')
for m in med['rows']: grab(f"/api/admin/media/{m['id']}/usage")
grab('/api/admin/settings'); grab('/api/admin/audit')
media = {str(m['id']): m['r2_key'] for m in med['rows'] if m['r2_key'].startswith(('demo/', 'https://images.unsplash.com/'))}
os.makedirs('dist-static', exist_ok=True)
json.dump({'data': out, 'media': media}, open('dist-static/snapshot.json', 'w'), separators=(',', ':'))
print('captured', len(out), 'responses,', len(media), 'media')
