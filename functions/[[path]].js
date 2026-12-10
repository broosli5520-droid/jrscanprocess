// Same-origin API bridge for Pages. Existing Worker retains D1, authentication and cron.
const BACKEND = 'https://jrscanprocess.broosli5520.workers.dev';
export async function onRequest({request, env}) {
  const incoming = new URL(request.url);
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
