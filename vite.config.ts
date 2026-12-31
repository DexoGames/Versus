import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { url as accountsUrl } from "./src/account/dexo-account-config.js";
import { PAGES, SITE } from "./src/data/pages";

// Same strict CSP as the portfolio site, extended with the room server that
// online play talks to and the Supabase project behind dexo.games accounts.
const csp = (rooms: string) =>
  "default-src 'self'; " +
  "script-src 'self' 'unsafe-inline'; " +
  "style-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com; " +
  "font-src 'self' https://cdnjs.cloudflare.com; " +
  "img-src 'self' data: https:; " +
  `connect-src 'self' ${rooms} ${accountsUrl};`;

function injectCspOnBuild(): Plugin {
  let rooms = "";
  return {
    name: "inject-csp-on-build",
    apply: "build",
    configResolved({ env }) {
      rooms = (env.VITE_ROOMS_URL ?? "").replace(/^http/, "ws");
    },
    transformIndexHtml(html) {
      return html.replace(
        "</title>",
        `</title>\n    <meta http-equiv="Content-Security-Policy" content="${csp(rooms)}">`,
      );
    },
  };
}

// GitHub Pages serves /gridlock from gridlock.html, so every page gets its own
// copy of the built index.html. Without one it still loads through 404.html, but
// as a "not found" that search engines and link previews ignore.
function pageFiles(): Plugin {
  return {
    name: "page-files",
    apply: "build",
    closeBundle() {
      const dist = resolve(__dirname, "dist");
      const index = resolve(dist, "index.html");
      if (!existsSync(index)) return;
      const html = readFileSync(index, "utf8");
      const swap = (page: string, tag: RegExp, value: string) => {
        if (!tag.test(page)) throw new Error(`Could not find ${tag} in the built HTML.`);
        return page.replace(tag, (_, before) => before + value);
      };
      for (const { path, name, title, description, listed, image, alt } of PAGES) {
        const url = SITE + path;
        let page = swap(html, /(<title>)[^<]*/, title);
        page = swap(page, /(<meta name="description" content=")[^"]*/, description);
        page = swap(page, /(<link rel="canonical" href=")[^"]*/, url.replace("/join/", "/"));
        // An invite only works with its room code, and some apps open og:url in place of the link they were given.
        if (path.startsWith("/join/")) page = page.replace(/\s*<meta property="og:url"[^>]*>/, "");
        else page = swap(page, /(<meta property="og:url" content=")[^"]*/, url);
        page = swap(page, /(<meta property="og:title" content=")[^"]*/, title);
        page = swap(page, /(<meta property="og:description" content=")[^"]*/, description);
        page = swap(page, /(<meta property="og:image" content=")[^"]*/, SITE + image);
        page = swap(page, /(<meta property="og:image:alt" content=")[^"]*/, alt);
        page = page.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/, (_, open, json, close) => {
          if (!listed) return "";
          const game = JSON.parse(json)["@graph"][1];
          return open + JSON.stringify({ "@context": "https://schema.org", ...game, name, url, description, image: SITE + image }) + close;
        });
        page = swap(page, /(<noscript>\s*<h1>)[^<]*/, name);
        page = swap(page, /(<noscript>\s*<h1>[^<]*<\/h1>\s*<p>)[^<]*/, description);
        const file = resolve(dist, `${path.slice(1)}.html`);
        mkdirSync(dirname(file), { recursive: true });
        writeFileSync(file, page);
      }
      const urls = [`${SITE}/`, ...PAGES.filter((p) => p.listed).map((p) => SITE + p.path)];
      writeFileSync(
        resolve(dist, "sitemap.xml"),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map((u) => `  <url><loc>${u}</loc></url>`).join("\n")}\n</urlset>\n`,
      );
      copyFileSync(index, resolve(dist, "404.html"));
    },
  };
}

export default defineConfig({
  base: "/",
  plugins: [react(), injectCspOnBuild(), pageFiles()],
});
