"""End-to-end tests against a running local Worker (npm run preview).
Checks every public route at several widths (status, H1, console errors, horizontal overflow),
then the full order → tracking → admin flow. Screenshots go to tests/e2e/shots.
Env: BASE (default http://127.0.0.1:8787), ADMIN_EMAIL, ADMIN_PASSWORD.
"""
import asyncio, os, re, sys, json
from playwright.async_api import async_playwright

BASE = os.environ.get('BASE', 'http://127.0.0.1:8787')
EMAIL = os.environ.get('ADMIN_EMAIL', 'owner@example.com'); PASSWORD = os.environ.get('ADMIN_PASSWORD', 'Strongpass123')
SHOTS = os.path.join(os.path.dirname(__file__), 'shots'); os.makedirs(SHOTS, exist_ok=True)
ROUTES = ['/', '/about', '/services', '/services/colour-separation', '/portfolio', '/process', '/industries', '/gallery',
          '/resources', '/resources/preparing-print-ready-files', '/faq', '/request-quote', '/order', '/track-order', '/contact', '/privacy-policy', '/terms', '/does-not-exist']
WIDTHS = [int(w) for w in os.environ.get('WIDTHS', '320,390,768,1024,1440').split(',')]
fails = []
def check(cond, msg):
    print(('  ok   ' if cond else '  FAIL ') + msg)
    if not cond: fails.append(msg)

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        # ---------- public routes ----------
        for w in WIDTHS:
            ctx = await b.new_context(viewport={'width': w, 'height': 900 if w > 500 else 800}, reduced_motion='reduce' if os.environ.get('REDUCED') else 'no-preference')
            pg = await ctx.new_page(); errs = []
            pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'favicon' not in m.text and '404' not in m.text else None)
            print(f'\n== width {w}')
            for r in ROUTES:
                errs.clear(); res = await pg.goto(BASE + r, wait_until='networkidle')
                await pg.wait_for_timeout(700)
                want = 404 if r == '/does-not-exist' else 200
                check(res.status == want, f'{w} {r} status {res.status}')
                h1 = await pg.locator('h1').count(); check(h1 >= 1, f'{w} {r} has an h1 ({h1})')
                ov = await pg.evaluate('document.documentElement.scrollWidth - document.documentElement.clientWidth')
                check(ov <= 1, f'{w} {r} no horizontal overflow ({ov}px)')
                check(not errs, f'{w} {r} no console errors {errs[:2]}')
                if w in (390, 1440):
                    await pg.evaluate('document.querySelectorAll(".rv,.rv-mask,.lm").forEach(e=>e.classList.add("in"))'); await pg.wait_for_timeout(400)
                    await pg.screenshot(path=f'{SHOTS}/{w}{r.replace("/", "_") or "_home"}.png', full_page=r != '/')
            await ctx.close()

        # ---------- SEO ----------
        pg = await b.new_page()
        html = await (await pg.request.get(BASE + '/services/ctp-plate-making')).text()
        check('<title>CTP Plate Making in Lahore' in html, 'service page title injected server-side')
        check('"@type":"Service"' in html and 'BreadcrumbList' in html, 'structured data present')
        sm = await (await pg.request.get(BASE + '/sitemap.xml')).text(); check('/services/ctp-plate-making' in sm, 'sitemap lists services')
        rb = await (await pg.request.get(BASE + '/robots.txt')).text(); check('Disallow: /admin' in rb, 'robots.txt blocks admin')

        # ---------- quote flow ----------
        ctx = await b.new_context(viewport={'width': 1280, 'height': 900}); pg = await ctx.new_page()
        await pg.goto(BASE + '/request-quote?service=colour-separation', wait_until='networkidle')
        check(await pg.locator('.chip[aria-pressed=true]').count() == 1, 'service from link is preselected')
        await pg.get_by_role('button', name='Packaging Design', exact=True).click()
        check(await pg.locator('.chip[aria-pressed=true]').count() == 2, 'second service picked with one tap')
        open('/tmp/art.pdf', 'wb').write(b'%PDF-1.4\n% test artwork\n')
        await pg.set_input_files('.drop input[type=file]', '/tmp/art.pdf'); await pg.wait_for_selector('.ups .ok', timeout=10000)
        check(True, 'artwork uploaded')
        open('/tmp/evil.pdf', 'wb').write(b'MZ\x90\x00 not a pdf')
        await pg.set_input_files('.drop input[type=file]', '/tmp/evil.pdf'); await pg.wait_for_selector('.ups .err', timeout=10000)
        check(True, 'fake PDF rejected by server')
        await pg.get_by_role('button', name='Remove evil.pdf').click()
        await pg.get_by_role('button', name='Send order on WhatsApp').click()
        check(await pg.locator('.err').count() > 0, 'empty contact details blocked')
        await pg.get_by_label('Name *').fill('Test Customer'); await pg.get_by_label('Phone / WhatsApp *').fill('+92 300 1234567')
        await pg.get_by_role('button', name='Send order on WhatsApp').click()
        await pg.wait_for_selector('.codes', timeout=10000)
        ref = (await pg.locator('.codes dd').nth(0).inner_text()).strip(); code = (await pg.locator('.codes dd').nth(1).inner_text()).strip()
        check(re.match(r'^JR-\d{6}-[A-Z0-9]{5}$', ref) is not None, f'reference generated {ref}')
        await pg.screenshot(path=f'{SHOTS}/flow_quote_done.png', full_page=True)

        # ---------- tracking ----------
        await pg.goto(BASE + '/track-order'); await pg.get_by_label('Reference number').fill(ref); await pg.get_by_label('Private tracking code').fill('WRONGCODE')
        await pg.get_by_role('button', name='Check status').click(); await pg.wait_for_selector('.trk-f .err'); check(True, 'wrong tracking code rejected')
        await pg.get_by_label('Private tracking code').fill(code); await pg.get_by_role('button', name='Check status').click(); await pg.wait_for_selector('.trk-r')
        check('New Inquiry' in await pg.locator('.trk-r h2').inner_text(), 'tracking shows status')

        # ---------- admin ----------
        await pg.goto(BASE + '/admin'); await pg.get_by_label('Email').fill(EMAIL); await pg.get_by_label('Password').fill(PASSWORD); await pg.get_by_role('button', name='Sign in').click()
        await pg.wait_for_selector('.kpis'); check(True, 'admin login'); await pg.screenshot(path=f'{SHOTS}/admin_overview.png', full_page=True)
        await pg.goto(BASE + '/admin/orders'); await pg.get_by_role('link', name=ref).click(); await pg.wait_for_selector('text=Status & quotation')
        t0 = await (await pg.request.post(BASE + '/api/public/track', data={'ref': ref, 'code': code})).json(); check(t0['status'] == 'Under Review', 'automation: opened inquiry moves to Under Review')
        await pg.locator('select').first.select_option('Quotation Sent'); await pg.get_by_label('Quotation amount (PKR)').fill('18500'); await pg.get_by_role('button', name='Save changes').click()
        await pg.wait_for_selector('.atoast'); check(await pg.locator('.files a').count() == 1, 'attachment listed with signed link')
        async with pg.expect_download() as dl: await pg.locator('.files a').first.click()
        d = await dl.value; check(d.suggested_filename == 'art.pdf', 'attachment downloads for signed-in admin')
        await pg.screenshot(path=f'{SHOTS}/admin_order.png', full_page=True)
        # tracking reflects quotation
        t = await (await pg.request.post(BASE + '/api/public/track', data={'ref': ref, 'code': code})).json()
        check(t['status'] == 'Quotation Sent' and t['quote_amount'] == 18500, 'customer sees quotation on tracking')
        # services CRUD
        await pg.goto(BASE + '/admin/c/services/new'); await pg.get_by_label('Service title *').fill('Test Embossing Dies'); await pg.get_by_role('button', name='Save').click()
        await pg.wait_for_url(re.compile(r'/admin/c/services/\d+$')); check(True, 'service created without code')
        r = await pg.request.get(BASE + '/services/test-embossing-dies'); check(r.status == 200, 'new service page is live')
        # page builder: edit hero headline in draft, preview, publish
        await pg.goto(BASE + '/admin/pages/home'); await pg.wait_for_selector('.pb-list')
        await pg.locator('.pb-sel').first.click(); await pg.get_by_label('Headline').fill('Precision in every detail. Test.')
        await pg.get_by_role('button', name='Save draft').click(); await pg.wait_for_selector('.atoast')
        live = await (await pg.request.get(BASE + '/api/public/page/home')).json()
        check(live['content']['sections'][0]['data']['title'] == 'Precision in every detail.', 'draft not visible on live site')
        await pg.screenshot(path=f'{SHOTS}/admin_pagebuilder.png')
        await pg.get_by_role('button', name='Publish').click(); await pg.wait_for_timeout(800)
        live = await (await pg.request.get(BASE + '/api/public/page/home')).json()
        check(live['content']['sections'][0]['data']['title'].endswith('Test.'), 'published change is live')
        await pg.reload(); await pg.get_by_role('button', name='Restore to draft').first.click(); await pg.wait_for_timeout(500); await pg.get_by_role('button', name='Publish').click(); await pg.wait_for_timeout(800)
        live = await (await pg.request.get(BASE + '/api/public/page/home')).json()
        check(live['content']['sections'][0]['data']['title'] == 'Precision in every detail.', 'revision restored')
        # settings: whatsapp number validation + save
        await pg.goto(BASE + '/admin/settings'); await pg.get_by_label('WhatsApp number').fill('123'); await pg.get_by_role('button', name='Save settings').click(); await pg.wait_for_selector('.aerr'); check(True, 'invalid WhatsApp number rejected')
        await pg.get_by_label('WhatsApp number').fill('923001234567'); await pg.get_by_role('button', name='Save settings').click(); await pg.wait_for_selector('.atoast')
        bs = await (await pg.request.get(BASE + '/api/public/bootstrap')).json(); check(bs['settings']['whatsapp']['number'] == '923001234567', 'WhatsApp number editable from dashboard')
        # media upload
        await pg.goto(BASE + '/admin/media'); await pg.wait_for_selector('.mlib', state='attached'); await pg.wait_for_timeout(800); n0 = await pg.locator('.mlib button').count()
        await pg.set_input_files('label.abtn input[type=file]', os.path.join(os.path.dirname(__file__), '..', '..', 'public', 'favicon.webp')); await pg.wait_for_timeout(1500)
        check(await pg.locator('.mlib button').count() == n0 + 1, 'media upload')
        # security
        anon = await b.new_context(); ap = await anon.new_page()
        r = await ap.request.get(BASE + '/api/admin/orders'); check(r.status == 401, 'admin API requires sign-in')
        r = await ap.request.get(BASE + '/files/1?exp=9999999999&sig=forged'); check(r.status == 403, 'forged file link refused')
        r = await pg.request.patch(BASE + '/api/admin/orders/1', data={'status': 'Completed'}); check(r.status == 403, 'state change without CSRF header refused')
        await anon.close(); await ctx.close(); await b.close()
    print(f'\n{len(fails)} failure(s)'); [print(' -', f) for f in fails]; sys.exit(1 if fails else 0)

asyncio.run(main())
