import { generateKeyPairSync, verify } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pickMotion } from "../../domain/album-motion";
import { AppleMusicMotionAdapter, developerToken } from "../apple-music-motion-adapter";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const credenciais = { teamId: "TEAM123456", keyId: "KEY1234567", privateKey: privateKey.export({ type: "pkcs8", format: "pem" }).toString() };

const quadrado = {
  previewFrame: { url: "https://is1-ssl.mzstatic.com/image/thumb/Video/v4/aa/bb/x.jpg/{w}x{h}{c}.{f}", width: 3840, height: 3840 },
  video: "https://mvod.itunes.apple.com/itunes-assets/HLSMusic/v4/aa/bb/P1_Anull.m3u8",
};

const responde = (status: number, body: unknown = {}) => vi.mocked(fetch).mockResolvedValue({ ok: status >= 200 && status < 300, status, json: async () => body } as Response);

describe("a capa animada", () => {
  it("prefere a variante quadrada e monta o quadro parado em 600px", () => {
    const alto = { ...quadrado, video: "https://mvod.itunes.apple.com/alto.m3u8" };
    expect(pickMotion({ motionDetailTall: alto, motionDetailSquare: quadrado })).toEqual({
      video: quadrado.video,
      poster: "https://is1-ssl.mzstatic.com/image/thumb/Video/v4/aa/bb/x.jpg/600x600bb.jpg",
    });
  });
  it("cai pra vertical quando não tem quadrada", () => {
    expect(pickMotion({ motionTallVideo3x4: quadrado })?.video).toBe(quadrado.video);
  });
  it("não aceita vídeo fora da Apple nem sem https", () => {
    expect(pickMotion({ motionDetailSquare: { video: "https://evil.test/x.m3u8" } })).toBeNull();
    expect(pickMotion({ motionDetailSquare: { video: "http://mvod.itunes.apple.com/x.m3u8" } })).toBeNull();
    expect(pickMotion({ motionDetailSquare: { video: quadrado.video, previewFrame: { url: "https://evil.test/{w}x{h}.{f}" } } })).toEqual({ video: quadrado.video, poster: null });
  });
  it("sem editorialVideo, sem vídeo", () => {
    expect(pickMotion(undefined)).toBeNull();
    expect(pickMotion({})).toBeNull();
  });
});

describe("o token do MusicKit", () => {
  it("é um JWT ES256 com a chave, o time e doze horas de validade", () => {
    const token = developerToken(credenciais, Date.UTC(2026, 0, 1));
    const [h, p, s] = token.split(".");
    expect(JSON.parse(Buffer.from(h, "base64url").toString())).toEqual({ alg: "ES256", kid: "KEY1234567" });
    const payload = JSON.parse(Buffer.from(p, "base64url").toString());
    expect(payload.iss).toBe("TEAM123456");
    expect(payload.exp - payload.iat).toBe(12 * 3600);
    expect(verify("sha256", Buffer.from(`${h}.${p}`), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url"))).toBe(true);
  });
});

describe("AppleMusicMotionAdapter", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

  it("sem chave, não procura e responde que não procurou", async () => {
    expect(await new AppleMusicMotionAdapter({ credenciais: null }).find("1873328276")).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });
  it("pede o álbum na loja do catálogo com o editorialVideo", async () => {
    responde(200, { data: [{ attributes: { editorialVideo: { motionDetailSquare: quadrado } } }] });
    const motion = await new AppleMusicMotionAdapter({ credenciais, storefront: "BR" }).find("1873328276");
    expect(motion?.video).toBe(quadrado.video);
    const [url, init] = vi.mocked(fetch).mock.calls[0];
    expect(url).toBe("https://api.music.apple.com/v1/catalog/br/albums/1873328276?extend=editorialVideo");
    expect((init?.headers as Record<string, string>).Authorization).toMatch(/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/);
  });
  it("disco sem vídeo ou fora da loja é null, pra não procurar de novo", async () => {
    responde(200, { data: [{ attributes: {} }] });
    expect(await new AppleMusicMotionAdapter({ credenciais }).find("1")).toBeNull();
    responde(404);
    expect(await new AppleMusicMotionAdapter({ credenciais }).find("2")).toBeNull();
  });
  it("token recusado não grava nada e espera antes de tentar o mesmo disco", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    responde(401);
    const adapter = new AppleMusicMotionAdapter({ credenciais });
    expect(await adapter.find("3")).toBeUndefined();
    expect(await adapter.find("3")).toBeUndefined();
    expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("não monta URL com id que não é número", async () => {
    expect(await new AppleMusicMotionAdapter({ credenciais }).find("../x")).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });
});
