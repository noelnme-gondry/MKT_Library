import { afterEach, expect, it, vi } from "vitest";
import { fireEvent, render, screen, cleanup } from "@testing-library/react";
import {
  clearExpired,
  draftDays,
  draftPrefix,
  draftSnapshot,
  persistPlan,
  readDraft,
  removeDraft,
} from "@/lib/planDraft";
import { reelExample, queryExample } from "@/lib/messageExamples";
import { googleExample } from "@/lib/googleExample";
import Preview from "./Preview";
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/ProjectContinuationGate", () => ({ default: () => null }));
vi.mock("@/components/Footer", () => ({ default: () => null }));
vi.mock("@/components/ConsentBanner", () => ({ default: () => null }));
vi.mock("@/components/VideoTutorialHelp", () => ({ default: () => null }));
const journal = "gop:learning:decisions:1";
const start = () => render(<Preview locale="ko" posts={[]} tools={[]} />);
const button = (name) => screen.getByRole("button", { name });
const click = (name) => fireEvent.click(button(name));
const field = (name) => screen.getByLabelText(name);
const fill = (name, value) => fireEvent.change(field(name), { target: { value } });
const attach = (name, text) =>
  fireEvent.change(button(name).parentElement.querySelector("input[type=file]"), {
    target: { files: [new File([text], "must-not-be-stored.csv")] },
  });
const drafts = () => JSON.parse(draftSnapshot()).map(([, v]) => JSON.parse(v));
const context = { pending: { sampleUpload: false }, state: { query: { terms: ["unused"] } } };
const info = { network: "google", editor: true, term: "A", name: "B", base: null, filename: "unused" };
function setup() {
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  return start();
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  for (const k of Object.keys(localStorage)) if (k.startsWith(draftPrefix) || k === journal) localStorage.removeItem(k);
});
it.each(["google", "meta"])(
  "restores the %s editor and note without the source reports, finalizes just that review",
  async (network) => {
    const google = network === "google",
      app = setup();
    attach("메타·구글 CSV 열기", google ? googleExample() : reelExample());
    if (google) {
      await screen.findByRole("button", { name: "검색어 CSV 연결" }, { timeout: 8000 });
      attach("검색어 CSV 연결", queryExample());
      fireEvent.click(await screen.findByRole("button", { name: /조건이 같아요/ }, { timeout: 8000 }));
      click("판매해요");
    } else {
      fireEvent.click(await screen.findByRole("button", { name: "소재 시험안 만들기" }, { timeout: 8000 }));
      fill("상품명", "도시락통");
    }
    expect(drafts()).toHaveLength(google ? 0 : 1);
    fill("상품 페이지에서 확인한 조건 한 줄", google ? "15인치 노트북 수납" : "한 손으로 여는 뚜껑");
    const title = google ? "시험할 제목" : "해당 컷에 넣을 자막";
    const wording = google ? "15인치 노트북 수납 가방" : "도시락 한 손 열기";
    fill(title, wording);
    expect(drafts()).toHaveLength(1);
    expect(draftSnapshot()).not.toMatch(
      /must-not-be-stored|중고|세척 시연|870002|91102|Instagram Feed|2026-11-03|rows|records|headers|queryExample|terms/,
    );
    expect(localStorage.getItem(journal)).toBeNull();
    app.unmount();
    const again = start();
    click("이어서 작성");
    expect(field(title).value).toBe(wording);
    fireEvent.click(screen.getByRole("checkbox", { name: /새 문구의 조건/ }));
    click("다음 주 비교 설정");
    fill("이번에 해볼 일", "수정한 시행안");
    again.unmount();
    start();
    click("이어서 작성");
    expect(field("이번에 해볼 일").value).toBe("수정한 시행안");
    click(google ? "제목 시험안" : "소재 시험안");
    expect(field(title).value).toBe(wording);
    click("다음 주 비교 설정");
    click("다음 주 비교 저장");
    const entry = JSON.parse(localStorage.getItem(journal))[0];
    expect(entry.note).toBe("수정한 시행안");
    expect(entry.week).toMatchObject({
      network,
      segment: google ? "휴대전화" : "Instagram Reels",
      baseline: google ? 0.025 : 0.2,
    });
    expect(drafts()).toHaveLength(0);
  },
);
it("keeps partial drafts separate, forks a stale edit and refuses to delete a newer revision", () => {
  const first = persistPlan(context, { fact: "first" }, info);
  const overlap = { ...context, state: first };
  const second = persistPlan(overlap, { fact: "second" }, info);
  const third = persistPlan(overlap, { fact: "third" }, info);
  expect(
    drafts()
      .map((d) => d.fields.fact)
      .sort(),
  ).toEqual(["second", "third"]);
  expect(removeDraft(first.autoDraft)).toBe(false);
  expect(removeDraft(second.autoDraft)).toBe(true);
  expect(drafts()[0].id).toBe(third.autoDraft.id);
  expect(draftSnapshot()).not.toContain("unused");
  const app = setup();
  click("임시본 삭제");
  click("취소");
  expect(drafts()).toHaveLength(1);
  click("임시본 삭제");
  click("임시본 삭제 확인");
  expect(drafts()).toHaveLength(0);
  app.unmount();
});
it("does not persist samples, handles storage failure and cleans expired drafts without touching unrelated data", () => {
  const edits = { fact: "text" };
  persistPlan({ ...context, pending: { sampleUpload: true } }, edits, info);
  expect(drafts()).toHaveLength(0);
  const { autoDraft: d } = persistPlan(context, edits, info);
  const key = draftPrefix + d.id,
    raw = localStorage.getItem(key);
  expect(readDraft(raw, key, d.updated + draftDays * 86400000)).toEqual({ expired: true });
  expect(readDraft("{", key)).toBeNull();
  const denied = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw Error("quota");
  });
  expect(persistPlan({ ...context, state: { autoDraft: d } }, { fact: "new" }, info).dirtyPlan).toBe(true);
  denied.mockRestore();
  expect(localStorage.getItem(key)).toEqual(raw);
  localStorage.setItem(journal, "[]");
  localStorage.setItem(key, JSON.stringify({ ...d, updated: 0 }));
  clearExpired(draftSnapshot());
  expect(drafts()).toHaveLength(0);
  expect(localStorage.getItem(journal)).toBe("[]");
});
it("preserves a long baseline-only note across reload and a failed final save", async () => {
  const a = setup();
  attach("메타·구글 CSV 열기", googleExample());
  fireEvent.click(await screen.findByRole("button", { name: "지금 기준 저장" }, { timeout: 8000 }));
  const plan = "  " + "구글 광고 입찰 유지 ".repeat(50) + "\n📌 마지막 조건  ";
  fill("이번에 해볼 일", plan);
  a.unmount();
  start();
  click("이어서 작성");
  expect(field("이번에 해볼 일").value).toBe(plan);
  const deny = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
    throw Error("quota");
  });
  click("다음 주 비교 저장");
  expect(screen.getByRole("alert").textContent).toContain("저장할 수 없어요");
  expect(drafts()).toHaveLength(1);
  deny.mockRestore();
  click("다음 주 비교 저장");
  expect(drafts()).toHaveLength(0);
  expect(JSON.parse(localStorage.getItem(journal))[0].note).toBe(plan);
});
