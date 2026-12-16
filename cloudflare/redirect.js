// The game moved from the workers.dev address to Cloudflare Pages: send old links there (same path).
export default {
  fetch(req) {
    const u = new URL(req.url);
    return Response.redirect('https://sudeshans-roar.pages.dev' + u.pathname + u.search, 301);
  },
};
