/**
 * A capa em miniatura, pra quando ela aparece do tamanho de um selo: a Apple
 * serve a mesma imagem em qualquer lado, e o de 600 pesa umas oito vezes mais.
 * As outras fontes ficam como estão.
 */
export function thumbProxyUrl(source?: string | null): string | null {
  return coverProxyUrl(source?.includes(".mzstatic.com/") ? source.replace(/\/\d+x\d+bb\./, "/200x200bb.") : source);
}

/**
 * Toda capa externa passa pelo proxy do app: o mesmo endereço para
 * qualquer fonte (Last.fm, Cover Art Archive, Apple), cache nosso e sem
 * depender de a CDN de fora aceitar ser embutida.
 */
export function coverProxyUrl(source?: string | null): string | null {
  if (!source) return null;
  return `/api/cover?u=${encodeURIComponent(source)}`;
}
