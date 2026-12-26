// Puts the next player's name in the preview of a shared link.
//
//   /turn/2-bone-en/          a file, served without running this
//   /turn/2-bone-en/Yuki/     the same page, titled "Yuki's turn"
//
// Cloudflare only runs this for addresses that match no file in public/. It
// keeps nothing. The game itself is after the #, which is never sent here.
const escape = (s) => s.replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');

/** The name in the address, or '' if it is not one the game could have put there. */
function nameFrom(part) {
  let name;
  try { name = decodeURIComponent(part); } catch { return ''; }
  // No control characters, nor any that change the direction of the text around them.
  name = name.replace(/[\p{Cc}\u202a-\u202e\u2066-\u2069]/gu, '').trim();
  return name.length <= 14 ? name : '';   // as long as the field in the game allows
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url), [, folder, part] = url.pathname.match(/^\/turn\/([\w-]+)\/([^/]+)\/?$/) || [];
    if (!folder) return env.ASSETS.fetch(request);   // not found
    const page = await env.ASSETS.fetch(new URL(`/turn/${folder}/`, url));
    if (!page.ok) return page;
    let html = await page.text();
    const name = nameFrom(part), title = html.match(/<title>(.*?)<\/title>/)[1], named = html.match(/ data-named="(.*?)"/);
    if (name && named) html = html.replaceAll(title, () => named[1].replace('{name}', () => escape(name)));
    return new Response(html.replaceAll('../../', '/'), {
      headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-robots-tag': 'noindex' },
    });
  },
};
