import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const auth = vi.hoisted(() => vi.fn()); vi.mock("@/lib/security/api-auth", () => ({ authorizeApi: auth }));
import { GET } from "./route";
beforeEach(() => {
  vi.resetAllMocks(); auth.mockResolvedValue({ userId: "owner" });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("synthetic image", { headers: { "Content-Type": "image/jpeg" } })));
});
afterEach(() => vi.unstubAllGlobals());
const request = (source: string) => new Request("https://app.test/api/cover?u=" + encodeURIComponent(source));
describe("existing Spotify image proxy", () => {
  it("rejects Last.fm for portraits while preserving existing album covers", async () => {
    const url = "https://lastfm.freetls.fastly.net/i/u/300x300/synthetic.jpg";
    const req = () => new Request(request(url).url + "&kind=portrait");
    expect((await GET(req())).status).toBe(403); expect(fetch).not.toHaveBeenCalled();
    expect((await GET(request(url))).status).toBe(200);
  });
  it("requires authentication before upstream work", async () => {
    auth.mockResolvedValue({ response: new Response(null, { status: 401 }) });
    expect((await GET(request("https://i.scdn.co/image/abc"))).status).toBe(401); expect(fetch).not.toHaveBeenCalled();
  });
  it("keeps the existing CDN, with redirects disabled", async () => {
    expect((await GET(request("https://i.scdn.co/image/abc"))).status).toBe(200);
    expect(fetch).toHaveBeenCalledWith(expect.any(URL), expect.objectContaining({ redirect: "manual" }));
    vi.mocked(fetch).mockResolvedValue(new Response(null, { status: 302, headers: { Location: "https://i.scdn.co/image/outra" } }));
    expect((await GET(request("https://i.scdn.co/image/abc"))).status).toBe(502);
  });
  it.each(["https://upload.wikimedia.org/wikipedia/commons/a.jpg", "https://thumb.wikimedia.org/wikipedia/commons/a.jpg",
    "https://i.scdn.co.evil.test/image/abc", "https://i.scdn.co/other/abc", "https://i.scdn.co:444/image/abc", "https://user@i.scdn.co/image/abc"])("refuses removed or unsafe source %s", async source => {
    expect((await GET(request(source))).status).toBe(403); expect(fetch).not.toHaveBeenCalled();
  });
  it.each(["image/svg+xml", "text/html", ""])("refuses an unverified image MIME %s", async mime => {
    const headers = new Headers(); if (mime) headers.set("Content-Type", mime);
    vi.mocked(fetch).mockResolvedValue(new Response(new Uint8Array([0]), { headers }));
    expect((await GET(request("https://i.scdn.co/image/abc"))).status).toBe(415);
  });
});

describe("o espelho das capas é fechado", () => {
  const mbid = "22d466ee-85e3-430b-930b-f01d4db36f97", capa = `https://coverartarchive.org/release/${mbid}/39611802791-500.jpg`;
  const salto = (para: string) => new Response(null, { status: 307, headers: { Location: para } });
  it("segue o caminho do Cover Art Archive até o espelho, conferindo cada salto", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(salto(`http://archive.org/download/mbid-${mbid}/mbid-${mbid}-1_thumb500.jpg`))
      .mockResolvedValueOnce(salto(`https://dn711300.ca.archive.org/0/items/mbid-${mbid}/mbid-${mbid}-1_thumb500.jpg`));
    const response = await GET(request(capa));
    expect(response.status).toBe(200);
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(vi.mocked(fetch).mock.calls.map(([url]) => (url as URL).protocol)).toEqual(["https:", "https:", "https:"]);
  });
  it.each(["http://169.254.169.254/latest/meta-data", "https://evil.test/a.jpg", "https://archive.org/download/qualquer-coisa/a.jpg"])("não segue pra fora da lista: %s", async (para) => {
    vi.mocked(fetch).mockResolvedValueOnce(salto(para));
    expect((await GET(request(capa))).status).toBe(502); expect(fetch).toHaveBeenCalledTimes(1);
  });
  it("desiste de um redirecionamento que não acaba", async () => {
    vi.mocked(fetch).mockImplementation(async () => salto(capa));
    expect((await GET(request(capa))).status).toBe(502); expect(fetch).toHaveBeenCalledTimes(5);
  });
  it.each(["https://archive.org/download/qualquer-coisa/a.jpg", "https://web.archive.org/web/2020/https://evil.test/", "https://archive.org/download/mbid-x/..%2f..%2fa.jpg",
    "https://coverartarchive.org/release/x", "http://is1-ssl.mzstatic.com/a.jpg", "https://is1-ssl.mzstatic.com:8443/a.jpg", "https://mzstatic.com.evil.test/a.jpg"])("recusa %s", async (source) => {
    expect((await GET(request(source))).status).toBe(403); expect(fetch).not.toHaveBeenCalled();
  });
  it.each(["https://is1-ssl.mzstatic.com/image/thumb/Music/x/600x600bb.jpg", `https://coverartarchive.org/release-group/${mbid}/front-500`, `https://coverartarchive.org/release/${mbid}/front-250`])("deixa passar %s", async (source) => {
    expect((await GET(request(source))).status).toBe(200);
  });
  it("SVG não passa por fonte nenhuma, e imagem grande demais também não", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response("<svg/>", { headers: { "Content-Type": "image/svg+xml" } }));
    expect((await GET(request(capa))).status).toBe(415);
    vi.mocked(fetch).mockResolvedValueOnce(new Response("x", { headers: { "Content-Type": "image/jpeg", "Content-Length": String(30 * 1024 * 1024) } }));
    expect((await GET(request(capa))).status).toBe(413);
  });
});
