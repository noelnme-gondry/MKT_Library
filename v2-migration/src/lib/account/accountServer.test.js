import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
const db = vi.hoisted(() => ({ query: vi.fn(), write: vi.fn(), release: vi.fn(), connect: vi.fn() }));
vi.mock("pg", () => ({ default: { Pool: class { query(...args) { return db.query(...args); } connect() { return db.connect(); } } } }));
import { saveAccountMemo, consumeAccountStarter, readAccount, accountSameOrigin } from "./accountServer";
import { GET, DELETE } from "@/app/api/account/memos/route";
const now = new Date("2026-09-11T00:00:00.000Z");
const request = (method = "POST", extra = "") => new Request(`https://growthoptplaybook.com/api/account/memos${extra}`, { method, headers: { origin: "https://growthoptplaybook.com", cookie: `gop_account=${"a".repeat(64)}` } });
const input = { memo: { id: "decision_1", toolId: "5-2", action: "Review acquisition cost", reviewDate: "2026-09-18" }, consent: "decision-memo-v1" };
let account;
describe("server-controlled account archive", () => {
  beforeEach(() => {
    vi.stubEnv("ACCOUNTS_ENABLED", "true"); vi.stubEnv("GOOGLE_CLIENT_ID", "test-client"); vi.stubEnv("GOOGLE_CLIENT_SECRET", "test-placeholder"); vi.stubEnv("PAYMENTS_DATABASE_URL", "postgres://test"); vi.stubEnv("ACCOUNTS_ORIGIN", "https://growthoptplaybook.com");
    vi.clearAllMocks();
    // 계정 메모 보관은 구매한 Pro 전용이다. 기본 픽스처는 이용권이 있는 계정이다.
    account = { id: "owner-a", trial_started_at: null, starter_used_at: null, paid_until: "2026-10-01T00:00:00Z" };
    db.connect.mockResolvedValue({ query: db.write, release: db.release });
    db.query.mockImplementation(async sql => sql.startsWith("SELECT a.*") ? { rows: [account] } : { rows: [] });
    db.write.mockImplementation(async sql => {
      if (sql.startsWith("SELECT * FROM gop_accounts")) return { rows: [{ ...account }] };
      if (sql.startsWith("SELECT NOW")) return { rows: [{ now }] };
      if (sql.startsWith("SELECT count")) return { rows: [{ count: 0 }] };
      return { rows: [], rowCount: 0 };
    });
  });
  afterEach(() => vi.unstubAllEnvs());
  it("enrolls service reminders only with explicit consent in the memo transaction", async () => {
    await saveAccountMemo(request(), { ...input, reminder: true });
    expect(db.write.mock.calls.some(([sql]) => sql.includes("SET service_reminders"))).toBe(false);
    db.write.mockClear();
    await saveAccountMemo(request(), { ...input, reminder: true, serviceRemindersConsent: "service-reminders-v1" });
    expect(db.write).toHaveBeenCalledWith("UPDATE gop_accounts SET service_reminders=true WHERE id=$1", ["owner-a"]);
    expect(db.write.mock.calls.at(-1)[0]).toBe("COMMIT");
  });
  it("rejects an enrollment without a review date or affirmative reminder choice", async () => {
    await expect(saveAccountMemo(request(), { ...input, serviceRemindersConsent: "service-reminders-v1" })).rejects.toThrow("INVALID_MEMO");
    await expect(saveAccountMemo(request(), { ...input, memo: { ...input.memo, reviewDate: "" }, reminder: true, serviceRemindersConsent: "service-reminders-v1" })).rejects.toThrow("INVALID_MEMO");
    expect(db.connect).not.toHaveBeenCalled();
  });
  it("rolls back both the memo and enrollment when the preference write fails", async () => {
    const normal = db.write.getMockImplementation();
    db.write.mockImplementation((sql, args) => { if (sql.includes("SET service_reminders")) throw new Error("preference failure"); return normal(sql, args); });
    await expect(saveAccountMemo(request(), { ...input, reminder: true, serviceRemindersConsent: "service-reminders-v1" })).rejects.toThrow("preference failure");
    expect(db.write.mock.calls.at(-1)[0]).toBe("ROLLBACK");
    expect(db.write.mock.calls.some(([sql]) => sql === "COMMIT")).toBe(false);
  });
  it("memo persistence rolls back without touching the first free save", async () => {
    const normal = db.write.getMockImplementation();
    db.write.mockImplementation((sql, args) => { if (sql.startsWith("INSERT INTO gop_decision_memos")) throw new Error("database failure"); return normal(sql, args); });
    await expect(saveAccountMemo(request(), input)).rejects.toThrow("database failure");
    expect(db.write.mock.calls.at(-1)[0]).toBe("ROLLBACK");
    expect(db.release).toHaveBeenCalledOnce();
  });
  it("memo save requires purchased Pro and never touches the first free save", async () => {
    account.paid_until = null;
    db.query.mockImplementation(async sql => sql.startsWith("SELECT a.*") ? { rows: [account] } : { rows: [] });
    await expect(saveAccountMemo(request(), input)).rejects.toThrow("PRO_REQUIRED");
    expect(db.write.mock.calls.some(([sql]) => /starter_used_at|trial_started_at/.test(sql) && sql.startsWith("UPDATE"))).toBe(false);
    expect(db.write.mock.calls.at(-1)[0]).toBe("ROLLBACK");
  });
  it("records the first free save once, under a row lock, on the server clock", async () => {
    account.paid_until = null;
    db.query.mockImplementation(async sql => sql.startsWith("SELECT a.*") ? { rows: [account] } : { rows: [] });
    const result = await consumeAccountStarter(request());
    expect(result).toEqual({ entitlement: null, starterAvailable: false, consumed: true });
    expect(db.write.mock.calls.map(([sql]) => sql)).toContain("SELECT * FROM gop_accounts WHERE id=$1 FOR UPDATE");
    // 시각은 클라이언트가 아니라 DB의 NOW()가 정한다. 이미 적힌 값은 덮지 않는다.
    expect(db.write).toHaveBeenCalledWith("UPDATE gop_accounts SET starter_used_at=COALESCE(starter_used_at,NOW()) WHERE id=$1", ["owner-a"]);
    expect(db.write.mock.calls.at(-1)[0]).toBe("COMMIT");
    expect(db.release).toHaveBeenCalledOnce();
  });
  it("does not record again once used, and treats a started trial as used", async () => {
    for (const used of [{ starter_used_at: "2026-12-04T00:00:00Z" }, { trial_started_at: "2026-11-01T00:00:00Z" }]) {
      db.write.mockClear();
      Object.assign(account, { starter_used_at: null, trial_started_at: null }, used);
      const result = await consumeAccountStarter(request());
      expect(result.consumed).toBe(false);
      expect(db.write.mock.calls.some(([sql]) => sql.startsWith("UPDATE gop_accounts SET starter_used_at"))).toBe(false);
    }
  });
  it("never grants access from the retired trial, even inside its old 7 days", async () => {
    account.paid_until = null;
    account.trial_started_at = new Date(Date.now() - 86400000).toISOString();
    db.query.mockImplementation(async sql => sql.startsWith("SELECT a.*") ? { rows: [account] } : { rows: [] });
    const result = await consumeAccountStarter(request());
    expect(result.entitlement).toBeNull();
  });
  it("requires identity and same origin before recording the first free save", async () => {
    db.query.mockResolvedValue({ rows: [] });
    await expect(consumeAccountStarter(request())).rejects.toThrow("LOGIN_REQUIRED");
    expect(db.connect).not.toHaveBeenCalled();
    // async 함수라 동기 throw가 아니라 거절이다 — `toThrow`로 적으면 통과해 버린다.
    await expect(consumeAccountStarter(new Request("https://growthoptplaybook.com", { method: "POST", headers: { origin: "https://attacker.example" } }))).rejects.toThrow("INVALID_ORIGIN");
  });
  it("rolls back and releases when recording the first free save fails", async () => {
    const normal = db.write.getMockImplementation();
    db.write.mockImplementation((sql, args) => { if (sql.startsWith("UPDATE gop_accounts SET starter_used_at")) throw new Error("database failure"); return normal(sql, args); });
    await expect(consumeAccountStarter(request())).rejects.toThrow("database failure");
    expect(db.write.mock.calls.at(-1)[0]).toBe("ROLLBACK");
    expect(db.release).toHaveBeenCalledOnce();
  });
  it("rejects raw data or absent explicit consent before any write", async () => {
    await expect(saveAccountMemo(request(), { ...input, memo: { ...input.memo, raw: [{ private: true }] } })).rejects.toThrow("INVALID_MEMO");
    await expect(saveAccountMemo(request(), { memo: input.memo })).rejects.toThrow("INVALID_MEMO");
    expect(db.connect).not.toHaveBeenCalled();
  });
  it("requires identity and exact same origin for mutations", async () => {
    expect(() => accountSameOrigin(new Request("https://growthoptplaybook.com", { headers: { origin: "https://attacker.example" } }))).toThrow("INVALID_ORIGIN");
    expect(await readAccount(new Request("https://growthoptplaybook.com"))).toBeNull();
    db.query.mockResolvedValue({ rows: [] });
    await expect(saveAccountMemo(request(), input)).rejects.toThrow("LOGIN_REQUIRED");
    expect(db.connect).not.toHaveBeenCalled();
  });
  it("lets expired users read and delete only their own account copies", async () => {
    account.paid_until = null;
    expect((await GET(request("GET"))).status).toBe(200);
    expect(db.query.mock.calls.find(([sql]) => sql.startsWith("SELECT memo"))[1]).toEqual(["owner-a"]);
    expect((await DELETE(request("DELETE", "?id=decision_1"))).status).toBe(200);
    expect(db.query.mock.calls.find(([sql]) => sql.startsWith("DELETE FROM gop_decision_memos"))[1]).toEqual(["owner-a", "decision_1"]);
  });
});
