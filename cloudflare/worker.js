// Cloudflare static assets ignore Range requests (always a 200 with the whole file), and iOS Safari
// will not play a video without 206 partial responses. This Worker runs only for *.mp4 (see
// run_worker_first in wrangler.jsonc): it fetches the asset and streams back just the asked-for bytes.
import SIZES from './sizes.json';   // replaced with the real video sizes by deploy-pages.mjs

// ---------------------------------------------------------------------------------------------------
// Invite-only browser version: the front page ('/', '/index.html' - see _routes.json) is served only to
// browsers holding an invite cookie. An invite link (/?invite=CODE) sets it for a year. Codes live in the
// Pages secret INVITE_CODES (comma-separated; change them to revoke). Setting BROWSER_PAUSED=1 shows
// everyone a "temporarily at capacity" page instead. Every other file stays a plain (free) static asset.
// ---------------------------------------------------------------------------------------------------
const COOKIE = 'sr_invite';
const SITE = 'https://vickey-entertainment.pages.dev';

async function tokenFor(code) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('sudeshans-roar:' + code.trim().toLowerCase()));
  return [...new Uint8Array(d)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('');
}
async function validTokens(env) {
  const codes = String(env.INVITE_CODES || '').split(',').map((c) => c.trim()).filter(Boolean);
  return Promise.all(codes.map(tokenFor));
}
function cookieOf(req, name) {
  const m = (req.headers.get('Cookie') || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)'));
  return m ? m[1] : '';
}
function page(kind, status) {
  const busy = kind === 'busy';
  const bad = kind === 'bad';
  const title = busy ? 'Temporarily at capacity' : 'Private beta: invite only';
  const body = busy
    ? `<p>The browser version of Sudeshans Roar is busy right now, so we've paused new sessions for a little while to keep the game smooth for everyone already playing.</p>
       <p>Please try again a bit later. In the meantime, the full game is free to download for Windows and macOS.</p>`
    : `<p>The browser version of Sudeshans Roar is in private beta and open by invitation only.</p>
       <p>If you received an invite link, open it directly, or enter your invite code below. Everyone can download the full game for Windows and macOS.</p>
       <form method="get" action="/" autocomplete="off">
         <input name="invite" placeholder="Invite code" aria-label="Invite code" required maxlength="64" />
         <button type="submit">Enter</button>
       </form>
       ${bad ? '<p class="err">That invite code isn’t valid. Please check it and try again.</p>' : ''}`;
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Sudeshans Roar — ${title}</title>
<style>
*{box-sizing:border-box}
html,body{margin:0;min-height:100%;background:#0b0a0d;color:#efe6d2;font:17px/1.6 system-ui,-apple-system,'Segoe UI',Roboto,Arial,sans-serif}
body{min-height:100vh;display:grid;place-items:center;padding:24px;box-sizing:border-box;
background:linear-gradient(180deg,rgba(11,10,13,.7),rgba(11,10,13,.94)),url('/assets/title_art.webp') center/cover no-repeat fixed}
.card{max-width:560px;width:100%;padding:clamp(24px,5vw,34px) clamp(18px,5vw,30px);border-radius:18px;background:rgba(14,12,17,.86);border:1px solid rgba(242,179,61,.25);box-shadow:0 30px 80px rgba(0,0,0,.6);text-align:center}
.k{margin:0 0 8px;color:#f2b33d;font-size:12px;letter-spacing:5px;text-transform:uppercase;font-weight:700}
h1{margin:0 0 16px;font:clamp(30px,6vw,44px)/1.05 Impact,'Arial Black',sans-serif;letter-spacing:2px;text-transform:uppercase}
p{margin:0 0 14px;color:#d8cfbd}
form{display:flex;gap:10px;margin:20px 0 6px}
input{flex:1;min-width:0;padding:13px 14px;border-radius:10px;border:1px solid rgba(255,255,255,.2);background:#141218;color:#fff;font:inherit}
button,.btn{padding:13px 20px;border:0;border-radius:10px;cursor:pointer;color:#fff;font:16px/1 Impact,'Arial Black',sans-serif;letter-spacing:2px;text-transform:uppercase;text-decoration:none;
background:linear-gradient(135deg,#e8432f,#d4301f 45%,#7a0f12);box-shadow:0 8px 24px rgba(212,48,31,.4)}
.btn{display:inline-block;margin-top:10px;background:linear-gradient(135deg,#ffd27a,#f2b33d 45%,#b8892e);color:#1a1006}
.err{color:#ff8a73}
</style></head><body><main class="card">
<p class="k">Sudeshans Roar · Browser edition</p><h1>${title}</h1>${body}
<a class="btn" href="${SITE}/sudeshans-roar/#download">Download the game</a>
</main></body></html>`;
  const h = { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' };
  if (busy) h['Retry-After'] = '1800';
  return new Response(html, { status, headers: h });
}

async function gate(req, env) {
  const url = new URL(req.url);
  if (String(env.BROWSER_PAUSED || '') === '1') return page('busy', 503);
  const tokens = await validTokens(env);
  const code = url.searchParams.get('invite');
  if (code !== null) {
    const t = await tokenFor(code);
    if (!tokens.includes(t)) return page('bad', 403);
    url.searchParams.delete('invite');
    return new Response(null, { status: 302, headers: {
      Location: url.pathname === '/index.html' ? '/' + url.search : url.pathname + url.search,
      'Set-Cookie': `${COOKIE}=${t}; Max-Age=31536000; Path=/; Secure; HttpOnly; SameSite=Lax`,
      'Cache-Control': 'no-store'
    } });
  }
  if (!tokens.includes(cookieOf(req, COOKIE))) return page('invite', 403);
  const res = await env.ASSETS.fetch(req);
  const out = new Response(res.body, res);
  out.headers.set('Cache-Control', 'private, no-cache');
  out.headers.set('Vary', 'Cookie');
  return out;
}

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (path === '/' || path === '/index.html') return gate(req, env);
    const range = req.headers.get('Range');
    const fwd = new Headers(req.headers);
    if (range) { fwd.delete('Range'); fwd.delete('If-None-Match'); fwd.delete('If-Modified-Since'); fwd.delete('If-Range'); }
    const res = await env.ASSETS.fetch(new Request(req.url, { method: 'GET', headers: fwd }));
    const head = req.method === 'HEAD';
    const out = new Headers(res.headers);
    out.set('Accept-Ranges', 'bytes');
    const size = Number(res.headers.get('Content-Length')) || SIZES[decodeURIComponent(new URL(req.url).pathname)] || 0;
    const m = range && res.status === 200 && size ? /^bytes=(\d*)-(\d*)$/.exec(range.trim()) : null;
    if (!m || (m[1] === '' && m[2] === '')) {
      if (head && res.body) res.body.cancel();
      return new Response(head ? null : res.body, { status: res.status, headers: out });
    }
    let start, end;
    if (m[1] === '') { start = Math.max(0, size - Number(m[2])); end = size - 1; }
    else { start = Number(m[1]); end = m[2] === '' ? size - 1 : Math.min(Number(m[2]), size - 1); }
    if (start >= size || start > end) {
      res.body.cancel();
      return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
    }
    const len = end - start + 1;
    out.set('Content-Range', `bytes ${start}-${end}/${size}`);
    out.set('Content-Length', String(len));
    if (head) { res.body.cancel(); return new Response(null, { status: 206, headers: out }); }
    let pos = 0;
    const slicer = new TransformStream({
      transform(chunk, ctl) {
        const s = pos; pos += chunk.byteLength;
        if (pos > start && s <= end) ctl.enqueue(chunk.subarray(Math.max(0, start - s), Math.min(chunk.byteLength, end + 1 - s)));
        if (pos > end) ctl.terminate();   // stop reading the rest of the file
      },
    });
    const { readable, writable } = new FixedLengthStream(len);
    res.body.pipeThrough(slicer).pipeTo(writable).catch(() => {});
    return new Response(readable, { status: 206, headers: out });
  },
};
