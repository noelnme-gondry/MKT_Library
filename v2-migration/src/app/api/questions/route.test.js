import { expect, it, afterEach, beforeEach, vi } from "vitest";
import { GET, POST, PATCH, DELETE } from "./route";
const operator = "682d1187-f0f7-4450-a575-c6d9211216f6";
const db = vi.hoisted(() => ({ actor: null, query: vi.fn(), release: vi.fn() }));
vi.mock("@/lib/account/accountServer", async (importOriginal) => ({
  ...(await importOriginal()),
  readAccount: async () => db.actor,
  accountDatabase: () => ({ query: db.query, connect: async () => db }),
}));
const url = "https://growthoptplaybook.com";
function req(data, method = "POST", origin = url) {
  return new Request(url + "/api/questions", {
    method,
    headers: { origin, "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}
const post = { title: "단가가 올랐어요", body: "어디부터 봐야 하나요?", isPublic: false };
const reply = { id: operator, answer: "클릭률부터 확인하세요", version: 1 };
beforeEach(() => {
  vi.stubEnv("QNA_OPERATOR_ID", operator);
  vi.stubEnv("ACCOUNTS_ORIGIN", url);
  db.actor = null;
  db.query.mockResolvedValue({ rowCount: 1, rows: [] });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
it("rejects unknown columns, attachments, oversize, invalid visibility and cross-origin writes", async () => {
  for (const bad of [
    { ...post, file: "my.csv" },
    { ...post, isPublic: "true" },
    { ...post, body: " " },
    { ...post, title: "x".repeat(101) },
    { ...post, body: "x".repeat(17000) },
  ])
    expect((await POST(req(bad))).status).toBe(400);
  expect((await POST(req(post, "POST", "https://other.example"))).status).toBe(403);
  expect(db.query).not.toHaveBeenCalled();
});
it("stores only the guest hash, never the raw cookie", async () => {
  const response = await POST(req(post));
  expect(response.status).toBe(201);
  const cookie = response.headers.get("set-cookie");
  expect(cookie).toContain("HttpOnly");
  expect(cookie).toContain("Secure");
  expect(JSON.stringify(db.query.mock.calls)).not.toContain(cookie.split(";")[0].split("=")[1]);
  expect(db.release).toHaveBeenCalledTimes(1);
});
it("limits replies to the verified operator and protects concurrent changes", async () => {
  expect((await PATCH(req(reply, "PATCH"))).status).toBe(403);
  db.actor = { id: "different" };
  expect((await PATCH(req(reply, "PATCH"))).status).toBe(403);
  expect(db.query).not.toHaveBeenCalled();
  db.actor = { id: operator };
  expect((await PATCH(req(reply, "PATCH"))).status).toBe(200);
  db.query.mockResolvedValueOnce({ rowCount: 0 });
  expect((await DELETE(req({ id: operator, version: 1 }, "DELETE"))).status).toBe(409);
});
it("blocks when no operator was configured", async () => {
  vi.stubEnv("QNA_OPERATOR_ID", "");
  expect((await GET(new Request(url))).status).toBe(503);
  expect(db.query).not.toHaveBeenCalled();
});
