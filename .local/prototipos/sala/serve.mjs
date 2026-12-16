import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname } from "node:path";
const raiz = join(import.meta.dirname, "dist");
createServer(async (q, r) => {
  let p = decodeURIComponent(new URL(q.url, "http://x").pathname);
  if (p.endsWith("/")) p += "index.html";
  try { const b = await readFile(join(raiz, p)); r.writeHead(200, { "content-type": extname(p) === ".html" ? "text/html; charset=utf-8" : "application/octet-stream", "cache-control": "no-store" }); r.end(b); }
  catch { r.writeHead(404); r.end("nada"); }
}).listen(4817, () => console.log("http://localhost:4817/"));
