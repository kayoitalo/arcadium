import { afterEach, beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ auth: vi.fn(), load: vi.fn() }));
vi.mock("@/lib/security/api-auth", () => ({ authorizeApi: mocks.auth }));
vi.mock("@/modules/statistics/application/year-review", () => ({ loadYearReview: mocks.load }));
import { GET } from "./route";

const agora = new Date("2026-12-27T20:00:00Z");
beforeEach(() => { vi.useFakeTimers({ now: agora, toFake: ["Date"] }); vi.clearAllMocks(); mocks.load.mockResolvedValue({}); });
afterEach(() => vi.useRealTimers());

it("o dono lê o ano até agora; a visita, até 12 horas atrás", async () => {
  mocks.auth.mockResolvedValue({ userId: "owner", visitor: false });
  await GET(new Request("https://app.test/api/year?ano=2025"));
  expect(mocks.load).toHaveBeenLastCalledWith("owner", agora, 2025);
  mocks.auth.mockResolvedValue({ userId: "owner", visitor: true });
  await GET(new Request("https://app.test/api/year"));
  expect(mocks.load).toHaveBeenLastCalledWith("owner", new Date("2026-12-27T08:00:00Z"), undefined);
});
