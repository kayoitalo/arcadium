import { authorizeApi } from "@/lib/security/api-auth";
import { NextResponse } from "next/server";
import { portraitImageURL } from "@/modules/enrichment/domain/artist-portrait";

/**
 * Espelha capas dos provedores na mesma origem.
 * Sem isto o canvas fica "tainted" e a extração de cor é impossível.
 * A lista de hosts é fechada: o parâmetro vem do cliente e não pode
 * virar um proxy aberto.
 */
const ALLOWED_HOSTS = new Set([
  "lastfm-img.freetls.fastly.net",
  "lastfm.freetls.fastly.net",
  "coverartarchive.org",
  // o Cover Art Archive entrega em archive.org/download/… e redireciona
  // para um espelho *.archive.org; sem o domínio raiz, toda capa dele caía
  "archive.org",
  "i.scdn.co",
]);
const PORTRAIT_HOST = "i.scdn.co";
/** Quanto esperar a fonte. O Cover Art Archive redireciona duas vezes até um espelho do archive.org e passa de 8 s em umas capas; a 1ª vez que falha, o encarte não aparece. */
const PRAZO_MS = 8_000;
const PRAZO_ARQUIVO_MS = 20_000;
const doArquivo = (url: URL) => url.hostname === "coverartarchive.org" || url.hostname === "archive.org" || url.hostname.endsWith(".archive.org") || url.hostname.endsWith(".coverartarchive.org");

function isAllowed(url: URL): boolean {
  if (url.protocol !== "https:") return false;
  if(url.hostname === PORTRAIT_HOST)return !url.port&&!url.username&&!url.password&&/^\/image\/[a-zA-Z0-9]+$/.test(url.pathname);
  if (ALLOWED_HOSTS.has(url.hostname)) return true;
  // *.mzstatic.com é o CDN de artwork da Apple, usado pelas capas do iTunes
  return (
    url.hostname.endsWith(".archive.org") ||
    url.hostname.endsWith(".coverartarchive.org") ||
    url.hostname.endsWith(".mzstatic.com")
  );
}

export async function GET(request: Request) {
  const access = await authorizeApi(request);
  if (access.response) return access.response;
  const params = new URL(request.url).searchParams;
  const portrait = params.get("kind") === "portrait";
  const raw = params.get("u");
  if (!raw) {
    return NextResponse.json({ error: "Missing 'u' parameter." }, { status: 400 });
  }

  let target: URL;
  try {
    target = new URL(raw);
  } catch {
    return NextResponse.json({ error: "Invalid URL." }, { status: 400 });
  }

  if (!isAllowed(target) || portrait && !portraitImageURL(raw)) {
    return NextResponse.json({ error: "Host not allowed." }, { status: 403 });
  }

  try {
    const upstream = await fetch(target, {
      headers: { "User-Agent": "Arcadium/0.1 (+cover-proxy)", Accept: "image/*" },
      redirect: portrait || target.hostname === PORTRAIT_HOST ? "error" : "follow",
      signal: AbortSignal.timeout(doArquivo(target) ? PRAZO_ARQUIVO_MS : PRAZO_MS),
    });

    if (!upstream.ok || !upstream.body) {
      return NextResponse.json({ error: "Upstream failed." }, { status: 502 });
    }

    const contentType = upstream.headers.get("content-type") ?? (portrait || target.hostname === PORTRAIT_HOST ? "" : "image/jpeg");
    if((portrait || target.hostname === PORTRAIT_HOST)&&!["image/jpeg","image/png","image/webp"].includes(contentType.split(";")[0].trim().toLowerCase()))return NextResponse.json({error:"Not a portrait image."},{status:415});
    if (!contentType.startsWith("image/")) {
      return NextResponse.json({ error: "Not an image." }, { status: 415 });
    }

    return new NextResponse(upstream.body, {
      headers: {
        "Content-Type": contentType,
        // a capa de uma edição não muda: o CDN guarda também (s-maxage), e o verso que o Cover Art Archive
        // leva segundos pra mandar sai na hora pra quem pedir de novo
        "Cache-Control": "public, max-age=604800, s-maxage=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "Upstream unreachable." }, { status: 504 });
  }
}
