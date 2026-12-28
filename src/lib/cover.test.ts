import { describe, expect, it } from "vitest";
import { thumbProxyUrl } from "./cover";

describe("a capa em miniatura", () => {
  it("pede a da Apple pequena, e as outras fontes como estão", () => {
    const fonte = (url: string | null) => decodeURIComponent(url!.split("?u=")[1]);
    expect(fonte(thumbProxyUrl("https://is1-ssl.mzstatic.com/a/b.jpg/600x600bb.jpg"))).toBe("https://is1-ssl.mzstatic.com/a/b.jpg/200x200bb.jpg");
    expect(fonte(thumbProxyUrl("https://coverartarchive.org/release/600x600bb.jpg"))).toBe("https://coverartarchive.org/release/600x600bb.jpg");
    expect(thumbProxyUrl(null)).toBeNull();
  });
});
