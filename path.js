// Same-origin API bridge for Pages. Existing Worker retains D1, authentication and cron.
const BACKEND = 'https://jrscanprocess.broosli5520.workers.dev';
// One-tap Google review: /go/review opens Google's "write a review" box using the business's Maps link.
async function reviewRedirect(env) {
  let st = {};
  try { const b = await (await fetch(BACKEND + '/api/public/bootstrap')).json(); st = b.settings || {}; } catch {}
  const r = st.reviews || {};
  if (r.place_id) return Response.redirect('https://search.google.com/local/writereview?placeid=' + encodeURIComponent(r.place_id), 302);
  if (/^https:\/\//.test(r.write_url || '')) return Response.redirect(r.write_url, 302);
  const src = r.read_url || (st.contact && st.contact.map_url) || '';
  if (!/^https:\/\//.test(src)) return Response.redirect('https://www.google.com/maps/search/JR+Scan+Process+Lahore', 302);
  let u = src;
  try {
    for (let i = 0; i < 4 && /(maps\.app\.goo\.gl|goo\.gl|g\.co|g\.page)\//.test(u) && !/0x[0-9a-f]+:0x[0-9a-f]+/i.test(u); i++) {
      const res = await fetch(u, { redirect: 'manual', headers: { 'User-Agent': 'Mozilla/5.0' } }); const loc = res.headers.get('location'); if (!loc) break; u = new URL(loc, u).toString();
    }
  } catch {}
  const d = decodeURIComponent(u);
  const pid = d.match(/(?:place_id|placeid)[=:](ChI[A-Za-z0-9_-]+)/);
  if (pid) return Response.redirect('https://search.google.com/local/writereview?placeid=' + pid[1], 302);
  const ft = d.match(/(0x[0-9a-f]+:0x[0-9a-f]+)/i);
  if (ft) return Response.redirect('https://www.google.com/maps/place/data=!4m3!3m2!1s' + ft[1] + '!12e1', 302); // !12e1 opens the review box
  return Response.redirect(src, 302);
}

export async function onRequest({request, env}) {
  const incoming = new URL(request.url);
  if (incoming.pathname === '/go/review') return reviewRedirect(env);
  const target = new URL(BACKEND);
  target.pathname = incoming.pathname;
  target.search = incoming.search;
  const headers = new Headers(request.headers);
  headers.delete('host');
  // Never follow redirects with customer credentials; return them to the browser.
  const upstream = new Request(target, {method: request.method, headers,
    body: ['GET','HEAD'].includes(request.method) ? undefined : request.body, duplex: 'half', redirect: 'manual'});
  try {
    const response = await (env.BACKEND ? env.BACKEND.fetch(upstream) : fetch(upstream));
    const result = new Response(response.body, response);
    const location = result.headers.get('location');
    if (location) {
      const dest = new URL(location, target);
      if (dest.origin === target.origin) result.headers.set('location', dest.pathname + dest.search + dest.hash);
    }
    if (incoming.pathname.startsWith('/api/') && !incoming.pathname.startsWith('/api/public/')) result.headers.set('cache-control','no-store');
    return result;
  } catch {
    return Response.json({error:'Backend unavailable. Please try again shortly.'},{status:502,headers:{'cache-control':'no-store'}});
  }
}
