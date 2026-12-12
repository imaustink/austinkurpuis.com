// Local preview of public/ with live reload. No dependencies.
//   npm run dev            → http://localhost:4000
//   PORT=5000 npm run dev  → another port
// A CSS change swaps the stylesheet in place; anything else reloads the page.

import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { watch } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../public/", import.meta.url));
const PORT = Number(process.env.PORT) || 4000;

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".json": "application/json",
  ".txt": "text/plain; charset=utf-8",
};

const CLIENT = `<script>
(() => {
  const es = new EventSource("/__reload");
  es.onmessage = (e) => {
    if (e.data !== "css") return location.reload();
    for (const l of document.querySelectorAll('link[rel="stylesheet"]')) {
      const u = new URL(l.href);
      if (u.origin !== location.origin) continue;
      u.searchParams.set("v", Date.now());
      l.href = u;
    }
  };
})();
</script>`;

const clients = new Set();

async function resolve(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath.split("?")[0]));
  let file = join(ROOT, clean);
  if (!(file + sep).startsWith(ROOT)) return null;   // stay inside public/
  try {
    if ((await stat(file)).isDirectory()) file = join(file, "index.html");
    await stat(file);
    return file;
  } catch {
    return null;
  }
}

async function send(res, file, status = 200) {
  const type = TYPES[extname(file)] || "application/octet-stream";
  let body = await readFile(file);
  if (type.startsWith("text/html")) body = body.toString().replace("</body>", `${CLIENT}\n</body>`);
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(body);
}

const server = createServer(async (req, res) => {
  if (req.url === "/__reload") {
    res.writeHead(200, { "Content-Type": "text/event-stream", "Cache-Control": "no-store", Connection: "keep-alive" });
    res.write(": connected\n\n");
    clients.add(res);
    req.on("close", () => clients.delete(res));
    return;
  }
  // like GitHub Pages: /projects → /projects/
  if (!extname(req.url.split("?")[0]) && !req.url.split("?")[0].endsWith("/")) {
    const file = await resolve(req.url);
    if (file && file.endsWith(`${sep}index.html`)) {
      res.writeHead(301, { Location: req.url.replace(/(\?|$)/, "/$1") });
      return res.end();
    }
  }
  const file = await resolve(req.url);
  if (file) return send(res, file);
  send(res, join(ROOT, "404.html"), 404).catch(() => { res.writeHead(404); res.end("Not found"); });
});

let timer, cssOnly = true;
watch(ROOT, { recursive: true }, (_event, name) => {
  if (!name || name.split(sep).some((p) => p.startsWith("."))) return;
  if (extname(name) !== ".css") cssOnly = false;
  clearTimeout(timer);
  timer = setTimeout(() => {
    const msg = cssOnly ? "css" : "reload";
    cssOnly = true;
    for (const c of clients) c.write(`data: ${msg}\n\n`);
    console.log(`${new Date().toLocaleTimeString()}  ${msg === "css" ? "css updated" : "reloaded"} (${name})`);
  }, 60);
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Previewing public/ at http://localhost:${PORT}  (live reload on)`);
});
