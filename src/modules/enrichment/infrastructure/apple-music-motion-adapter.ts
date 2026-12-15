import { createPrivateKey, sign, type KeyObject } from "node:crypto";
import { pickMotion, type AlbumMotion } from "../domain/album-motion";

/**
 * A capa animada de um disco, pela Apple Music API. Precisa do token de
 * desenvolvedor do MusicKit (Apple Developer Program), não de assinatura do
 * Apple Music: catálogo é público pra quem tem o token.
 *
 * Sem as três variáveis, o adaptador fica desligado e responde `undefined`,
 * que é "não procurei": o disco é procurado de novo quando a chave chegar.
 * `null` é "procurei e o disco não tem vídeo".
 */
export interface AlbumMotionProvider {
  find(collectionId: string): Promise<AlbumMotion | null | undefined>;
}

interface Credenciais { teamId: string; keyId: string; privateKey: string }

/** A Apple aceita até seis meses; doze horas bastam e a chave trocada vale logo. */
const TOKEN_TTL_S = 12 * 3600;
/** Uma falha (rede, token recusado) espera um pouco antes da próxima tentativa do mesmo disco. */
const FALHA_ESPERA_MS = 15 * 60_000;
const TIMEOUT_MS = 4_000;

const base64url = (value: Buffer | string) => Buffer.from(value).toString("base64url");

/** O token de desenvolvedor: um JWT ES256 assinado com a chave .p8 do MusicKit. */
export function developerToken(credenciais: Credenciais, agora = Date.now(), key?: KeyObject): string {
  const iat = Math.floor(agora / 1000);
  const header = base64url(JSON.stringify({ alg: "ES256", kid: credenciais.keyId }));
  const payload = base64url(JSON.stringify({ iss: credenciais.teamId, iat, exp: iat + TOKEN_TTL_S }));
  const assinatura = sign("sha256", Buffer.from(`${header}.${payload}`), {
    key: key ?? createPrivateKey(credenciais.privateKey),
    dsaEncoding: "ieee-p1363",
  });
  return `${header}.${payload}.${base64url(assinatura)}`;
}

function credenciaisDoAmbiente(): Credenciais | null {
  const teamId = process.env.APPLE_MUSIC_TEAM_ID?.trim();
  const keyId = process.env.APPLE_MUSIC_KEY_ID?.trim();
  // a chave costuma ir pro painel numa linha só, com \n escrito
  const privateKey = process.env.APPLE_MUSIC_PRIVATE_KEY?.replace(/\\n/g, "\n").trim();
  return teamId && keyId && privateKey ? { teamId, keyId, privateKey } : null;
}

export class AppleMusicMotionAdapter implements AlbumMotionProvider {
  private token: { value: string; expira: number } | null = null;
  private falhas = new Map<string, number>();

  constructor(private options: { credenciais?: Credenciais | null; storefront?: string } = {}) {}

  private get credenciais(): Credenciais | null {
    return this.options.credenciais !== undefined ? this.options.credenciais : credenciaisDoAmbiente();
  }

  /** A mesma loja do catálogo do iTunes: o id do disco é o mesmo nas duas APIs. */
  private get storefront(): string {
    return (this.options.storefront ?? process.env.ITUNES_COUNTRY ?? "BR").toLowerCase();
  }

  private bearer(credenciais: Credenciais): string {
    const agora = Date.now();
    if (!this.token || this.token.expira - 3600_000 < agora) {
      this.token = { value: developerToken(credenciais, agora), expira: agora + TOKEN_TTL_S * 1000 };
    }
    return this.token.value;
  }

  async find(collectionId: string): Promise<AlbumMotion | null | undefined> {
    const credenciais = this.credenciais;
    if (!credenciais || !/^\d+$/.test(collectionId) || !/^[a-z]{2}$/.test(this.storefront)) return undefined;
    const espera = this.falhas.get(collectionId);
    if (espera && espera > Date.now()) return undefined;
    try {
      const response = await fetch(`https://api.music.apple.com/v1/catalog/${this.storefront}/albums/${collectionId}?extend=editorialVideo`, {
        headers: { Authorization: `Bearer ${this.bearer(credenciais)}`, Accept: "application/json" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      // o disco não está nessa loja: não tem vídeo pra mostrar
      if (response.status === 404) return null;
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          this.token = null;
          console.warn(`[AppleMusicMotion] A Apple recusou o token (HTTP ${response.status}); confira as variáveis APPLE_MUSIC_*.`);
        }
        throw new Error(`Apple Music returned HTTP ${response.status}`);
      }
      const body = (await response.json()) as { data?: Array<{ attributes?: { editorialVideo?: unknown } }> };
      this.falhas.delete(collectionId);
      return pickMotion(body.data?.[0]?.attributes?.editorialVideo);
    } catch {
      this.falhas.set(collectionId, Date.now() + FALHA_ESPERA_MS);
      while (this.falhas.size > 256) this.falhas.delete(this.falhas.keys().next().value!);
      return undefined;
    }
  }
}
