import { authorizeApi } from "@/lib/security/api-auth";
import { NextResponse } from "next/server";
import { portraitImageURL } from "@/modules/enrichment/domain/artist-portrait";

/**
 * Espelha capas dos provedores na mesma origem.
 * Sem isto o canvas fica "tainted" e a extração de cor é impossível.
 *
 * O parâmetro vem do cliente e a resposta sai no endereço do app, então é
 * fechado dos dois lados: só o caminho das capas de cada fonte, cada
 * redirecionamento conferido de novo, e só imagem de verdade na volta. O
 * archive.org guarda arquivo de qualquer um: dele, só passa o item de capa
 * que o Cover Art Archive aponta (`mbid-…`).
 */
const CAPA_DO_ARQUIVO = /^\/(release|release-group)\/[a-zA-Z0-9-]+\/(front|back|\d+)(-(250|500|1200))?(\.(jpg|jpeg|png|gif))?$/;
const ITEM_DO_ARQUIVO = /^\/(download|\d+\/items)\/mbid-[a-zA-Z0-9-]+\/[^/]+$/;
const LASTFM = new Set(["lastfm-img.freetls.fastly.net", "lastfm.freetls.fastly.net"]);
const IMAGENS = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif", "image/avif"]);
const SPOTIFY_HOST = "i.scdn.co";

/** Quanto esperar a fonte. O Cover Art Archive redireciona duas vezes até um espelho do archive.org e passa de 8 s em umas capas; a 1ª vez que falha, o encarte não aparece. */
const PRAZO_MS = 8_000;
const PRAZO_ARQUIVO_MS = 20_000;
const MAX_SALTOS = 4;
/** Uma capa grande do arquivo tem poucos MB; mais que isso não é capa. */
const MAX_BYTES = 25 * 1024 * 1024;

const doArquivo = (url: URL) => url.hostname === "coverartarchive.org" || url.hostname === "archive.org" || url.hostname.endsWith(".archive.org");

function isAllowed(url: URL): boolean {
  if (url.protocol !== "https:" || url.port || url.username || url.password) return false;
  const { hostname, pathname } = url;
  // um %2F ou %5C escondido no caminho pode virar outra pasta do lado de lá
  if (/%(2f|5c|2e)/i.test(pathname)) return false;
  if (hostname === SPOTIFY_HOST) return /^\/image\/[a-zA-Z0-9]+$/.test(pathname);
  if (LASTFM.has(hostname)) return pathname.startsWith("/i/");
  if (hostname === "coverartarchive.org") return CAPA_DO_ARQUIVO.test(pathname);
  if (hostname === "archive.org" || hostname.endsWith(".archive.org")) return ITEM_DO_ARQUIVO.test(pathname);
  // *.mzstatic.com é o CDN de artwork da Apple, usado pelas capas do iTunes
  return hostname.endsWith(".mzstatic.com");
}

/** Busca a imagem conferindo cada salto; null quando a fonte manda pra fora da lista. */
async function buscar(target: URL, signal: AbortSignal): Promise<Response | null> {
  let url = target;
  for (let salto = 0; salto <= MAX_SALTOS; salto++) {
    const response = await fetch(url, { headers: { "User-Agent": "Arcadium/0.1 (+cover-proxy)", Accept: "image/*" }, redirect: "manual", signal });
    if (![301, 302, 303, 307, 308].includes(response.status)) return response;
    await response.body?.cancel();
    const location = response.headers.get("location");
    // foto do Spotify não redireciona; as outras fontes, só dentro da lista
    if (!location || target.hostname === SPOTIFY_HOST) return null;
    const next = new URL(location, url);
    if (next.protocol === "http:" && doArquivo(next)) next.protocol = "https:";
    if (!isAllowed(next)) return null;
    url = next;
  }
  return null;
}

/** Corta a resposta que passar do teto, mesmo quando a fonte não diz o tamanho. */
function comTeto(body: ReadableStream<Uint8Array>) {
  let total = 0;
  return body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      total += chunk.byteLength;
      if (total > MAX_BYTES) controller.error(new Error("Image too large."));
      else controller.enqueue(chunk);
    },
  }));
}

const recusa = (error: string, status: number) => NextResponse.json({ error }, { status });

export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const params = new URL(request.url).searchParams;
  const raw = params.get("u");
  if (!raw) return recusa("Missing 'u' parameter.", 400);

  let target: URL;
  try { target = new URL(raw); } catch { return recusa("Invalid URL.", 400); }
  if (!isAllowed(target) || (params.get("kind") === "portrait" && !portraitImageURL(raw))) return recusa("Host not allowed.", 403);

  try {
    const upstream = await buscar(target, AbortSignal.timeout(doArquivo(target) ? PRAZO_ARQUIVO_MS : PRAZO_MS));
    if (!upstream?.ok || !upstream.body) { await upstream?.body?.cancel(); return recusa("Upstream failed.", 502); }

    // SVG fica de fora: aberto direto no endereço do app, ele roda script
    const contentType = (upstream.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
    if (!IMAGENS.has(contentType)) { await upstream.body.cancel(); return recusa("Not an image.", 415); }
    if (Number(upstream.headers.get("content-length") ?? 0) > MAX_BYTES) { await upstream.body.cancel(); return recusa("Image too large.", 413); }

    return new NextResponse(comTeto(upstream.body), {
      headers: {
        "Content-Type": contentType,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        // a capa de uma edição não muda: o CDN guarda também (s-maxage), e o verso que o Cover Art Archive
        // leva segundos pra mandar sai na hora pra quem pedir de novo
        "Cache-Control": "public, max-age=604800, s-maxage=31536000, immutable",
      },
    });
  } catch {
    return recusa("Upstream unreachable.", 504);
  }
}
