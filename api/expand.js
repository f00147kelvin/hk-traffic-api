// Vercel Serverless Function: Safe Google Maps short-link expander (CORS-enabled)
const ALLOWED_HOSTS = new Set([
  "maps.app.goo.gl",
  "goo.gl",
  "www.google.com",
  "google.com",
  "maps.google.com",
  "www.google.com.hk",
  "maps.google.com.hk",
]);

function setCors(res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "s-maxage=3600, stale-while-revalidate=86400");
}

function isAllowedUrl(raw) {
  try {
    const u = new URL(raw);
    return (u.protocol === "https:" || u.protocol === "http:") && ALLOWED_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export default async function handler(req, res) {
  setCors(res);
  if (req.method === "OPTIONS") {
    return res.status(204).end();
  }

  const rawInput = String(req.query.url || "").trim();
  if (!rawInput || !isAllowedUrl(rawInput)) {
    return res.status(400).json({ ok: false, error: "Invalid or unsupported Google Maps URL" });
  }

  try {
    let current = rawInput;
    for (let i = 0; i < 6; i++) {
      const resp = await fetch(current, {
        method: "GET",
        redirect: "manual",
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          "Accept-Language": "zh-HK,zh;q=0.9,en;q=0.8",
        },
      });

      const loc = resp.headers.get("location");
      if (loc && resp.status >= 300 && resp.status < 400) {
        const nextUrl = new URL(loc, current).toString();
        if (!isAllowedUrl(nextUrl)) {
          break;
        }
        current = nextUrl;
        if (/\/maps\/dir\//i.test(current)) {
          break;
        }
        continue;
      }

      // If final HTML contains canonical / og:url with /maps/dir/, extract it
      if (!/\/maps\/dir\//i.test(current)) {
        const html = await resp.text();
        const m = html.match(/https:\/\/www\.google\.[^"'\s\\]+\/maps\/dir\/[^"'\s\\]+/i);
        if (m) {
          current = m[0].replace(/&amp;/g, "&");
        }
      }
      break;
    }

    let cleanUrl = current;
    try {
      const u = new URL(current);
      if (/\/maps\/dir\//i.test(u.pathname)) {
        cleanUrl = `${u.origin}${u.pathname}`;
      }
    } catch {}

    return res.status(200).json({
      ok: true,
      expanded_url: current,
      clean_url: cleanUrl,
    });
  } catch (err) {
    return res.status(502).json({ ok: false, error: String(err && err.message ? err.message : err) });
  }
}
