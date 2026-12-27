import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { url as accountsUrl } from "./src/account/dexo-account-config.js";
import { PAGES } from "./src/data/pages";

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
      for (const { path, title, description } of PAGES) {
        const page = html
          .replace(/<title>.*?<\/title>/, () => `<title>${title}</title>`)
          .replace(/(<meta name="description" content=")[^"]*/, (_, tag) => tag + description);
        writeFileSync(resolve(dist, `${path.slice(1)}.html`), page);
      }
      copyFileSync(index, resolve(dist, "404.html"));
    },
  };
}

export default defineConfig({
  base: "/",
  plugins: [react(), injectCspOnBuild(), pageFiles()],
});
