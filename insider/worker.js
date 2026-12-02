// Magic-word gate for the Insider site (Cloudflare Worker with static assets,
// the same setup as maxphotos.leitothemax.com).
//
// Every request runs through here before any file is served (run_worker_first). Without the
// cookie you get the "Say the magic word" page and nothing else. The right
// word sets a cookie for a year.
//
// The word lives only in Cloudflare, as the MAGIC_WORD secret of the Pages
// project (never in this repo, which is public):
//   cd insider && npx wrangler secret put MAGIC_WORD
// The cookie holds a hash of the word, so changing the secret signs everyone
// out. If MAGIC_WORD isn't set, nobody gets in.

const COOKIE = 'sb26_insider';
const YEAR = 60 * 60 * 24 * 365;

const norm = (w) => String(w || '').trim().toLowerCase();

async function tokenFor(word) {
  const data = new TextEncoder().encode('sketchbook26-insider:' + norm(word));
  const hash = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function readCookie(request, name) {
  for (const part of (request.headers.get('Cookie') || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return '';
}

// Only same-site paths, so the form can't be used to bounce people elsewhere.
const safePath = (p) => (typeof p === 'string' && p.startsWith('/') && !p.startsWith('//') && !p.startsWith('/\\') ? p : '/');

const esc = (s) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

function gate(back, wrong) {
  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="robots" content="noindex, nofollow">
  <title>sketchbook26 · insider</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=JetBrains+Mono&family=Schibsted+Grotesk:wght@400;700&display=swap">
  <style>
    :root { --bg: #111; --fg: #eee; --dim: #777; --line: #3a3a3a; --accent: #28e5b0; --bad: #ff6b5e; --sans: 'Schibsted Grotesk', system-ui, sans-serif; --mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; }
    * { box-sizing: border-box; }
    html, body { height: 100%; }
    body { margin: 0; display: grid; place-items: center; padding: 24px; background: var(--bg); color: var(--fg); font: 15px/1.5 var(--sans); }
    form { width: 100%; max-width: 360px; }
    small { display: block; color: var(--dim); font: 12px/1.5 var(--mono); text-transform: uppercase; letter-spacing: 0.04em; }
    h1 { margin: 8px 0 24px; font-size: 32px; font-weight: 700; letter-spacing: -0.02em; line-height: 1.15; }
    label { display: block; margin-bottom: 8px; color: var(--dim); font: 12px/1.5 var(--mono); }
    .row { display: flex; border: 1px dashed var(--line); }
    .row:focus-within { border-style: solid; border-color: var(--accent); }
    input { flex: 1; min-width: 0; padding: 12px; background: none; border: 0; outline: 0; color: var(--fg); font: 16px/1.5 var(--mono); }
    button { padding: 0 16px; background: var(--accent); border: 0; color: var(--bg); font: 700 15px/1 var(--sans); cursor: pointer; }
    button:focus-visible { outline: 2px solid var(--fg); outline-offset: -4px; }
    p.wrong { margin: 12px 0 0; color: var(--bad); font: 12px/1.5 var(--mono); }
  </style>
</head>
<body>
  <form method="post" action="/__magic">
    <small>sketchbook26 · insider</small>
    <h1>Say the magic word</h1>
    <label for="word">Magic word</label>
    <div class="row">
      <input id="word" name="word" type="password" autocomplete="current-password" autocapitalize="off" autocorrect="off" spellcheck="false" autofocus required>
      <button type="submit">Enter</button>
    </div>
    <input type="hidden" name="back" value="${esc(back)}">
    ${wrong ? '<p class="wrong" role="alert">That’s not it. Try again.</p>' : ''}
  </form>
</body>
</html>`;
  return new Response(html, {
    status: 401,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
  });
}

async function handle(request, env) {
  const url = new URL(request.url);
  const expected = env.MAGIC_WORD ? await tokenFor(env.MAGIC_WORD) : null;

  if (url.pathname === '/__magic' && request.method === 'POST') {
    const form = await request.formData().catch(() => null);
    const back = safePath(form && form.get('back'));
    if (expected && form && (await tokenFor(form.get('word'))) === expected) {
      return new Response(null, {
        status: 303,
        headers: {
          Location: back,
          'Set-Cookie': `${COOKIE}=${expected}; Max-Age=${YEAR}; Path=/; Secure; HttpOnly; SameSite=Lax`,
          'Cache-Control': 'no-store',
        },
      });
    }
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing a little
    return gate(back, true);
  }

  if (expected && readCookie(request, COOKIE) === expected) {
    const res = await env.ASSETS.fetch(request);
    const out = new Response(res.body, res);
    out.headers.set('X-Robots-Tag', 'noindex, nofollow');
    return out;
  }

  return gate(url.pathname + url.search, false);
}

export default { fetch: handle };
