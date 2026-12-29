import { act, render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import { monitorCsv } from "@/lib/monitorCase";
import { googleExample } from "@/lib/googleExample";
import Preview from "./Preview";
import { matchesMonitor, watchKey } from "./MonitorEntry";
import { Verification } from "./MonitorPanels";
import { OriginLink } from "./Intake";
import { fmtChange, fmtDriverChange, GuidedContext, money, reviewMoney, unitMoney } from "./context";
import { useAppStore } from "@/store/useDataStore";
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/ProjectContinuationGate", () => ({ default: () => null }));
vi.mock("@/components/Footer", () => ({ default: () => null }));
vi.mock("@/components/ConsentBanner", () => ({ default: () => null }));
vi.mock("@/components/VideoTutorialHelp", () => ({ default: () => null }));
function mount(locale = "ko") {
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  return render(<Preview posts={[]} locale={locale} tools={[]} />);
}
const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
const file = (later = false) =>
  new File(
    ["\ufeff" + monitorCsv(later).replaceAll("DEMO-6723", "873218").replaceAll("재킷 착용 영상", "방한 조끼")],
    "ad.csv",
    { type: "text/csv" },
  );
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.removeItem(watchKey);
});
it("links only to an internal origin in the active language", () => {
  const renderOrigin = origin => (
    <GuidedContext.Provider value={{ state: {origin}, href: path => "/en"+path, t: (_, en) => en }}>
      <OriginLink />
    </GuidedContext.Provider>
  );
  const { rerender } = render(renderOrigin("/start"));
  expect(screen.getByRole("link").getAttribute("href")).toBe("/en/start");
  for (const origin of ["/", "/en/start", "//example.invalid/start", "https://example.invalid", "/blog/../start", "/blog/a?token=1", undefined]) {
    rerender(renderOrigin(origin));
    expect(screen.queryByRole("link")).toBeNull();
  }
  rerender(renderOrigin("/blog/ad-performance-diagnosis"));
  expect(screen.getByRole("link").getAttribute("href")).toBe("/en/blog/ad-performance-diagnosis");
});
it.each([["KRW","₩"], ["USD","USD "], ["EUR","EUR "], [undefined,""]])(
  "shows a sign only at visible currency precision (%s)", (unit, prefix) => {
    const fmt = n => money(n,unit);
    for (const value of [0,-0,Number.EPSILON,-Number.EPSILON,-0.004,0.004]) {
      expect(fmt(value)).toBe(prefix+"0");
      expect(fmtChange(value,fmt)).toBe(prefix+"0");
    }
    expect(fmtChange(-0.005,fmt)).toBe("−"+prefix+"0.01");
    expect(fmtChange(0.005,fmt)).toBe("+"+prefix+"0.01");
    expect(fmtChange(-125,fmt)).toBe("−"+prefix+"125");
    for (const missing of [NaN, undefined, null, Infinity]) {
      expect(fmt(missing)).toBe("—");
      expect(fmtChange(missing,fmt)).toBe("—");
    }
    if (unit) expect(fmtChange(0.00014,n=>reviewMoney(n,unit))).toBe("+"+unit+" 0.00014");
  },
);
it("displays sub-cent journal prices separately from unknown prices and zero",()=>{
  expect(reviewMoney(25.2/13200,"USD")).toBe("USD 0.001909");
  expect(reviewMoney(25.2/16800,"USD")).toBe("USD 0.0015");
  expect(reviewMoney(0,"USD")).toBe("USD 0");
  expect(reviewMoney(null,"USD")).toBe("—");
  expect(reviewMoney(1e-15,"USD")).toBe("USD 1.000e-15");
});
it.each([["USD","USD "],["KRW","₩"]])("preserves small unit costs but suppresses arithmetic noise (%s)", (currency,prefix) => {
  const fmt = value => unitMoney(value, currency);
  const change = (first, second, amount) => fmtDriverChange({first, second, amount},fmt);
  expect(fmt(0.0015000000000000002)).toBe(prefix+"0.0015");
  expect(fmt(1e-15)).not.toBe(fmt(0));
  expect(fmt(null)).toBe("—");
  expect(change(0.1,0.05,0.0015)).toBe("+"+prefix+"0.0015");
  expect(change(0.05,0.1,-0.0015)).toBe("−"+prefix+"0.0015");
  expect(change(0.02,0.02,-0)).toBe(prefix+"0");
  expect(change(0.02,0.020000000000000004,-1e-13)).toBe(prefix+"0");
  expect(change(0.3,0.1+0.2,1e-14)).toBe(prefix+"0");
  expect(change(0.02,0.02,null)).toBe("—");
});
it.each(["ko", "en"])("shows distinct historical costs without changing frozen decisions (%s)", locale => {
  const en = locale === "en";
  const t = (ko, english) => en ? english : ko;
  const fmt = (v, digits) => money(v, "KRW", digits);
  const costs = [1007999 / 168, 6000, 1008001 / 168, 6000, null, undefined, 5000];
  const events = ["inside", "high", "high", "low", "zero", "missing", "inside"].map((outcome, id) => ({
    id: String(id), date: "2025-12-28", outcome, unit: 5000, week: { cpa: costs[id] },
  }));
  const { container } = render(<Verification t={t} fmt={fmt} report={{ events, rules: { threshold: 20 } }} />);
  const text = [...container.querySelectorAll("details span small")].map(item => item.textContent);
  const bound = en ? "Limit ₩6,000" : "경보선 ₩6,000";
  ["₩5,999.994 < ", "₩6,000 = ", "₩6,000.006 > ", "₩6,000 · ", "— · ", "— · ", "₩5,000 · "]
    .forEach((prefix, i) => expect(text[i]).toContain(prefix + bound));
  expect(container.querySelectorAll('[data-kind="high"]')).toHaveLength(2);
});

it("rejects a Google Ads CSV in the Meta picker without replacing the open spend check",async()=>{
  mount();
  click(/지출 이상 감지 예시/);
  fireEvent.change(screen.getByLabelText("모니터 CSV"),{
    target:{files:[new File([googleExample()],"test.csv",{type:"text/csv"})]},
  });
  expect(await screen.findByText(/선택한 파일은 Google Ads/,{}, {timeout:10000})).toBeTruthy();
  expect(screen.getByRole("button",{name:"7일 뒤 결과 보기"})).toBeTruthy();
  expect(localStorage.getItem(watchKey)).toBeNull();
});
it("lets a guest test a budget, review actual next-week dates and drill into two weeks", () => {
  mount();
  click(/지출 이상 감지 예시/);
  expect(screen.getByText("₩195,000")).toBeTruthy();
  expect(screen.getByText(/합산한 뒤 반올림/)).toBeTruthy();
  expect(screen.getByText(/아직 배분하지 않은 감액.*34,000/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("기준보다"), { target: { value: "50" } });
  expect(screen.getByText(/광고 1개에서/)).toBeTruthy();
  expect(screen.queryByText(/합산한 뒤 반올림/)).toBeNull();
  click("초기화");
  fireEvent.change(screen.getByLabelText("이번 결정"), { target: { value: "creative" } });
  click("7일 뒤 결과 보기");
  expect(screen.getByText("지난 결정, 그 후 7일").closest("section").textContent.includes("소재 교체")).toBeTruthy();
  expect(screen.getByText("지난 결정, 그 후 7일").closest("section").textContent.includes("계속 초과")).toBeTruthy();
  click("기준 주로 돌아가기");
  expect(screen.queryByText("지난 결정, 그 후 7일")).toBeNull();
  expect(screen.getByLabelText("이번 결정").value).toBe("creative");
  click("7일 뒤 결과 보기");
  expect(screen.getByText("지난 결정, 그 후 7일").closest("section").textContent).toContain("소재 교체");
  expect(localStorage.getItem(watchKey)).toBeNull();
  click("이 대상의 2주 지표 분해");
  expect(screen.getByRole("button", { name: "지표 분해" })).toBeTruthy();
  expect(useAppStore.getState().purchasePrompt).toBeFalsy();
});
it("uses a real upload, saves aggregate decisions locally, compares the next report and rejects mismatches", async () => {
  const app = mount();
  fireEvent.change(
    screen.getByRole("button", { name: "메타·구글 CSV 열기" }).parentElement.querySelector("input[type=file]"),
    { target: { files: [file()] } },
  );
  await screen.findByRole("button", { name: "광고비 점검" });
  click("광고비 점검");
  click("이번 기준과 결정 저장");
  expect(localStorage.getItem(watchKey)).not.toContain("records");
  app.unmount();
  mount();
  click(/기준 저장됨/);
  const upload = (f) => fireEvent.change(screen.getByLabelText("모니터 CSV"), { target: { files: [f] } });
  upload(file(true));
  await screen.findByText("지난 결정, 그 후 7일");
  expect(screen.getByText("지난 결정, 그 후 7일").closest("section").textContent.includes("경보선 아래")).toBeTruthy();
  upload(new File([monitorCsv(true).replaceAll("DEMO-6723", "other")], "b.csv", { type: "text/csv" }));
  await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("계정"));
  expect(screen.queryByText("지난 결정, 그 후 7일")).toBeNull();
});
it("keeps current rules for an earlier manual report without overwriting the saved week", async () => {
  mount();
  click(/지출 이상 감지 예시/);
  const upload = f => fireEvent.change(screen.getByLabelText("모니터 CSV"), {target:{files:[f]}});
  upload(file(true));
  await screen.findByText("이번 기준과 결정 저장");
  click("이번 기준과 결정 저장");
  const original = localStorage.getItem(watchKey);
  fireEvent.change(screen.getByLabelText("기준보다"), {target:{value:"30"}});
  fireEvent.change(screen.getByLabelText("집계 지연"), {target:{value:"3"}});
  fireEvent.change(screen.getByLabelText("목표 단가"), {target:{value:"31317"}});
  upload(file());
  const notice = await screen.findByText(/이전 기간을 열어/);
  expect(notice.getAttribute("role")).toBe("status");
  expect(notice.textContent).toMatch(/2026-10-29.*31,317.*30%/);
  expect(screen.getByLabelText("집계 지연").value).toBe("3");
  expect(screen.queryByText("이번 기준과 결정 저장")).toBeNull();
  expect(localStorage.getItem(watchKey)).toBe(original);
  click("초기화");
  expect(screen.queryByText(/이전 기간을 열어/)).toBeNull();
});
it("provides an English example", () => {
  mount("en");
  click(/Spend alert example/);
  click("See the next week");
  expect(screen.getByText("Seven days after the review")).toBeTruthy();
});
it("retains a live decision on rejected replacements and clears warnings only after confirmation", async () => {
  mount();
  click(/지출 이상 감지 예시/);
  const upload = (f) => fireEvent.change(screen.getByLabelText("모니터 CSV"), { target: { files: [f] } });
  const bad = new File([monitorCsv().replaceAll("DEMO-6723", "873218").replace("7d_click", "1d_click")],
    "invalid.csv", { type: "text/csv" });
  upload(file());
  await screen.findByText("이번 기준과 결정 저장");
  fireEvent.change(screen.getByLabelText("이번 결정"), { target: { value: "creative" } });
  fireEvent.change(screen.getByLabelText("기준보다"), { target: { value: "30" } });
  upload(new File([], "empty.csv", { type: "text/csv" }));
  expect((await screen.findByRole("alert")).textContent).toMatch(/새 CSV를 적용하지.*파일이 비어/);
  upload(bad);
  await waitFor(() => expect(screen.getByRole("alert").textContent).toMatch(/새 CSV를 적용하지.*기여 설정/));
  expect(screen.getByLabelText("이번 결정").value).toBe("creative");
  expect(screen.getByLabelText("기준보다").value).toBe("30");
  click("이번 기준과 결정 저장");
  expect(screen.queryByRole("alert")).toBeNull();
  const saved = localStorage.getItem(watchKey);
  expect(saved).toContain("creative");
  upload(file(true));
  await screen.findByText("지난 결정, 그 후 7일");
  upload(bad);
  await screen.findByRole("alert");
  const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValue(true);
  click("저장 기준 삭제");
  expect(localStorage.getItem(watchKey)).toBe(saved);
  expect(screen.getByRole("alert")).toBeTruthy();
  expect(screen.getByText("지난 결정, 그 후 7일")).toBeTruthy();
  click("저장 기준 삭제");
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(localStorage.getItem(watchKey)).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.queryByText("지난 결정, 그 후 7일")).toBeNull();
  expect(screen.getByText(/저장 기준을 삭제했어요.*파일/)).toBeTruthy();
  expect(screen.getByLabelText("기준보다").value).toBe("30");
});
it("exposes spend check only in relevant tool groups and leaves CPA and favorites alone", () => {
  for (const term of ["지출 이상 감지", "경보", "알람", "CPRR", "spend  Alert", "Spend check", "alert"]) {
    for (const goal of ["", "performance", "budget"]) expect(matchesMonitor(term, goal)).toBe(true);
    for (const goal of ["saved", "proof"]) expect(matchesMonitor(term, goal)).toBe(false);
  }
  expect(matchesMonitor("CPA", "")).toBe(false);
});
it("reads an unformatted table pasted at the entry and surfaces the hidden spike immediately", () => {
  mount();
  fireEvent.paste(screen.getByLabelText("광고 표 바로 붙여넣기"), {
    clipboardData: { getData: () => monitorCsv().replaceAll("DEMO-6723", "other").replaceAll(",", "\t") },
  });
  click(/예산까지 점검/);
  expect(screen.getByText(/총 39건 감소/)).toBeTruthy();
  const cap = screen.getByLabelText(/대상의 지출 한도/);
  fireEvent.change(cap, { target: { value: "-1" } });
  expect(screen.getByRole("alert")).toBeTruthy();
  fireEvent.change(cap, { target: { value: "2000000" } });
  expect(screen.getByText(/−₩100,000/)).toBeTruthy();
});
it("connects a compatible local report and refreshes it without uploading the file", async () => {
  mount();
  const getFile = vi.fn().mockResolvedValueOnce(file()).mockResolvedValueOnce(file(true));
  vi.stubGlobal("showOpenFilePicker", async () => [{ getFile }]);
  fireEvent.change(
    screen.getByRole("button", { name: "메타·구글 CSV 열기" }).parentElement.querySelector("input[type=file]"),
    { target: { files: [file()] } },
  );
  await screen.findByRole("button", { name: "광고비 점검" });
  click("광고비 점검");
  click("이번 기준과 결정 저장");
  click("CSV 연결");
  await screen.findByRole("button", { name: "지금 확인" });
  click("지금 확인");
  expect(await screen.findByText("지난 결정, 그 후 7일")).toBeTruthy();
  click("연결 끊기");
  expect(screen.queryByText("지금 확인")).toBeNull();
});
it("applies a manual selection while the linked read is still pending and ignores late failures", async () => {
  mount();
  let rejectRefresh;
  const pending = new Promise((_, reject) => { rejectRefresh = reject; });
  const getFile = vi.fn().mockResolvedValueOnce(file()).mockReturnValueOnce(pending);
  vi.stubGlobal("showOpenFilePicker", async () => [{ getFile }]);
  click(/지출 이상 감지 예시/);
  const upload = f => fireEvent.change(screen.getByLabelText("모니터 CSV"), {target:{files:[f]}});
  upload(file());
  await screen.findByText("이번 기준과 결정 저장");
  click("이번 기준과 결정 저장");
  const saved = localStorage.getItem(watchKey);
  click("CSV 연결");
  await screen.findByText("지금 확인");
  click("지금 확인");
  expect(getFile).toHaveBeenCalledTimes(2);
  expect(screen.getByRole("status").textContent).toContain("이전 파일");
  upload(file(true));
  await screen.findByText("지난 결정, 그 후 7일");
  await act(async () => rejectRefresh(new Error("old handle")));
  expect(screen.queryByRole("alert")).toBeNull();
  expect(screen.getByText("지난 결정, 그 후 7일")).toBeTruthy();
  expect(screen.getByText("CSV 연결")).toBeTruthy();
  expect(localStorage.getItem(watchKey)).toBe(saved);
});
