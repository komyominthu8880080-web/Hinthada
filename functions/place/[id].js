// Cloudflare Pages Function: /place/{id}
// Facebook / Telegram / Viber မှာ Share ရင် သက်ဆိုင်ရာ နာမည်နဲ့ ပုံပေါ်စေရန်
export async function onRequestGet(context) {
  const { params, env, request } = context;
  const id = params.id;
  const url = new URL(request.url);
  const origin = url.origin;

  const dbUrl = env.FIREBASE_DB_URL; // Cloudflare Environment Variable
  let title = "Hinthada - ဟင်္သာတမြို့ Portal";
  let desc = "ဟင်္သာတမြို့တွင်း လမ်းညွှန်၊ ဈေးဝယ်၊ သတင်းနှင့် ခရီးသွားလမ်းညွှန်";
  let image = `${origin}/icons/icon-512.png`;

  if (dbUrl && id) {
    try {
      let res = await fetch(`${dbUrl}/listings/${id}.json`);
      let item = await res.json();
      if (!item) {
        res = await fetch(`${dbUrl}/products/${id}.json`);
        item = await res.json();
      }
      if (item) {
        title = item.name_mm ? `${item.name_mm} | Hinthada Portal` : title;
        desc = item.address || item.description || desc;
        if (item.image_url) image = item.image_url;
      }
    } catch (_) {}
  }

  const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  const html = `<!DOCTYPE html>
<html lang="my">
<head>
  <meta charset="UTF-8" />
  <title>${esc(title)}</title>
  <meta property="og:type" content="website" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(desc)}" />
  <meta property="og:image" content="${esc(image)}" />
  <meta property="og:url" content="${esc(url.href)}" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta http-equiv="refresh" content="0;url=/#item=${encodeURIComponent(id)}" />
</head>
<body>
  <p>Redirecting to ${esc(title)}...</p>
  <script>window.location.replace("/#item=${encodeURIComponent(id)}");</script>
</body>
</html>`;

  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8" }
  });
}
