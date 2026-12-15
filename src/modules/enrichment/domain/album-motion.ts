/**
 * A capa animada da Apple Music: um vídeo curto, em loop, que a gravadora
 * entrega à parte da capa. Não é a capa: a capa continua sendo a imagem, e
 * só alguns discos têm o vídeo. Vem no `editorialVideo` do álbum, uma
 * variante por lugar da interface da Apple.
 */
export interface AlbumMotion {
  /** O stream HLS (.m3u8), no CDN de vídeo da Apple. */
  video: string;
  /** Um quadro do vídeo, pra mostrar antes de ele tocar. */
  poster: string | null;
}

/** As quadradas primeiro: a telinha é quadrada; as altas só se não houver outra. */
const VARIANTES = ["motionDetailSquare", "motionSquareVideo1x1", "motionDetailTall", "motionTallVideo3x4"] as const;

const POSTER_PX = 600;

type Variante = { video?: unknown; previewFrame?: { url?: unknown } | null } | null | undefined;

const daApple = (raw: unknown, host: RegExp): string | null => {
  if (typeof raw !== "string") return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" && !url.username && !url.password && !url.port && host.test(url.hostname) ? url.toString() : null;
  } catch {
    return null;
  }
};

/** O quadro vem como modelo ({w}x{h}{c}.{f}); vira um jpg quadrado de 600px. */
function posterDe(template: unknown): string | null {
  if (typeof template !== "string") return null;
  const url = template.replace("{w}", String(POSTER_PX)).replace("{h}", String(POSTER_PX)).replace("{c}", "bb").replace("{f}", "jpg");
  return daApple(url, /(^|\.)mzstatic\.com$/);
}

/** O vídeo da capa, se o disco tem: só endereços https da Apple passam. */
export function pickMotion(editorialVideo: unknown): AlbumMotion | null {
  if (!editorialVideo || typeof editorialVideo !== "object") return null;
  const variantes = editorialVideo as Record<string, Variante>;
  for (const nome of VARIANTES) {
    const variante = variantes[nome];
    const video = daApple(variante?.video, /(^|\.)apple\.com$/);
    if (video) return { video, poster: posterDe(variante?.previewFrame?.url) };
  }
  return null;
}
