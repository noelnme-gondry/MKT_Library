import { render, screen, fireEvent, cleanup } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import Preview from "./Preview";
vi.mock("next/navigation", () => ({ usePathname: () => "/", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/ProjectContinuationGate", () => ({ default: () => null }));
vi.mock("@/components/Footer", () => ({ default: () => null }));
vi.mock("@/components/ConsentBanner", () => ({ default: () => null }));
vi.mock("@/components/VideoTutorialHelp", () => ({ default: () => null }));
const key = "gop:learning:decisions:1";
const head =
  "Reporting starts,Reporting ends,Ad name,Ad delivery,Attribution setting,Results,Result indicator,Amount spent (USD),Impressions,Link clicks\n";
const raw =
  "2025-01-01,2025-07-31,Main,active,7-day click,43238,actions:link_click,6576.46,686130,43238\n2025-01-01,2025-07-31,Tiny,inactive,7-day click,70,actions:link_click,24.21,6323,70";
const next = "2025-08-01,2025-08-07,Main,active,7-day click,500,actions:link_click,100,10000,500";
const mount = () => render(<Preview locale="ko" posts={[]} tools={[]} />);
const button = (name) => screen.getByRole("button", { name });
const click = (name) => fireEvent.click(button(name));
function upload(name, report) {
  fireEvent.change(button(name).parentElement.querySelector("input[type=file]"), {
    target: { files: [new File([head + report], "secret.csv", { type: "text/csv" })] },
  });
}
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  localStorage.removeItem(key);
  for (const name of Object.keys(localStorage)) if (name.startsWith("gop:plan-draft:")) localStorage.removeItem(name);
});
it("returns to an anonymous question with the next export, not a manual form", async () => {
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const app = mount();
  upload("메타·구글 CSV 열기", raw);
  await screen.findByRole("heading", { name: /Main.*99.63%/ });
  expect(screen.getByText(/0.37%.*비활성/)).toBeTruthy();
  expect(screen.queryByRole("button", { name: "광고비 점검" })).toBeNull();
  click(/단가를 낮추려면/);
  expect(screen.getByText(/최소 48,043건/)).toBeTruthy();
  click("−20%");
  expect(screen.getByText(/최소 54,048건/)).toBeTruthy();
  click("다음 주 비교 저장");
  expect(JSON.parse(localStorage.getItem(key))[0].week.target).toBeCloseTo(0.121679, 5);
  expect(localStorage.getItem(key)).not.toMatch(/Tiny|secret.csv|records|Reporting starts/);
  app.unmount();
  mount();
  upload("지난 질문에 새 CSV 넣기", next);
  await screen.findByRole("button", { name: /같은 대상이에요/ });
  expect(screen.queryByText(/31.49% 높아졌어요/)).toBeNull();
  click(/같은 대상이에요/);
  expect(screen.getByText(/목표 미달.*31.49% 높아졌어요/)).toBeTruthy();
  expect(screen.getByText(/단가 차이를 가장 많이 설명하는 지표는 클릭률/)).toBeTruthy();
  expect(screen.getByText(/212일 합계/)).toBeTruthy();
});
it("keeps a chosen target between the first result and deeper views without adopting the inactive peer price", async () => {
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  mount();
  upload("메타·구글 CSV 열기", raw);
  await screen.findByRole("heading", { name: /Main.*99.63%/ });
  click(/단가를 낮추려면/);
  click("−20%");
  click("지표 분해");
  click("목표 역산");
  const target = screen.getByRole("textbox", { name: /목표 건당 비용/ });
  expect(Number(target.value)).toBeCloseTo(0.121679, 5);
  expect(screen.getByText("최소 54,048건")).toBeTruthy();
  fireEvent.change(target, { target: { value: "0.13" } });
  click("다음 행동");
  expect(screen.getByText(/목표인 USD 0.13 이하/)).toBeTruthy();
  click("다음 주 비교 저장");
  expect(JSON.parse(localStorage.getItem(key))[0].week.target).toBe(0.13);
});
it("walks from the Google sample through device mix, a matched sibling, drivers and weekday stress test", async () => {
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  mount();
  click("구글 검색광고 예시 · 전환");
  expect(screen.getByRole("heading", { name: /전환 35건 감소.*출근용 가방/ })).toBeTruthy();
  expect(screen.getByText("52.5")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "광고비 점검" })).toBeNull();
  click("같은 기간 검색어 예시 연결");
  expect(screen.getByText(/개별 광고로는 연결되지 않아요/)).toBeTruthy();
  click("판매해요");
  expect(screen.getByLabelText("시험할 제목").value).toBe("15인치 노트북 가방");
  click("다음 주 예시 결과 보기");
  expect(screen.getByText(/새 광고가 클릭을 더/)).toBeTruthy();
  expect(screen.getByText("+33.33%")).toBeTruthy();
  expect(screen.queryByRole("button", { name: "다음 점검 준비" })).toBeNull();
  fireEvent.change(screen.getByLabelText("비교할 가상 광고"), { target: { value: "" } });
  expect(screen.getByRole("heading", { name: /원본 전주 대비.*37.5%/ })).toBeTruthy();
  expect(localStorage.getItem(key)).toBeNull();
  click("제목 시험안");
  click("광고 단가 분해와 다른 광고 대조");
  expect(screen.getByRole("heading", { name: /기기.*-2%p/ })).toBeTruthy();
  expect(screen.getByRole("heading", { name: /같은 그룹의 다른 광고/ })).toBeTruthy();
  expect(screen.getByText(/다른 광고의 변화폭을 뺀 차이는 -2.5%p/)).toBeTruthy();
  click("지표 하나만 원래 값으로 돌려보기");
  expect(screen.getByText("₩13,333 → ₩8,000")).toBeTruthy();
  click(/하루를 빼도/);
  click("11/12 요일 쌍 제외");
  expect(screen.getByText(/이 요일을 빼도 최근 단가가 더 높아요/)).toBeTruthy();
});
it("asks about intent before recommending a negative from Google search terms", async () => {
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  mount();
  const raw =
    "Search terms report\nMay 1, 2026 - May 7, 2026\nSearch term,Ad group,Campaign,Cost,Currency code,Impr.,Clicks,Conversions,All conv.\nused,bags,sale,300,USD,1000,15,0,9\nnew,bags,sale,700,USD,2000,80,6.25,10";
  fireEvent.paste(screen.getByLabelText("광고 표 바로 붙여넣기"), { clipboardData: { getData: () => raw } });
  expect(screen.getByText(/실제로 이 조건을 제공/)).toBeTruthy();
  expect(screen.queryByText(/\[used\] 제외/)).toBeNull();
  click("판매하지 않아요");
  expect(screen.getByText(/\[used\] 제외/)).toBeTruthy();
  click("판매해요");
  expect(screen.queryByText(/\[used\] 제외/)).toBeNull();
});

it("replaces an invalid attachment, preserves the selected device and saves the verified headline only on request", async () => {
  const { googleExample } = await import("@/lib/googleExample");
  const { queryExample } = await import("@/lib/messageExamples");
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  mount();
  const attach = (name, text) =>
    fireEvent.change(
      name === "광고 보고서 파일"
        ? button("메타·구글 CSV 열기").parentElement.querySelector("input[type=file]")
        : screen.getByLabelText(name),
      {
        target: { files: [new File([text], "qa.csv", { type: "text/csv" })] },
      },
    );
  attach("광고 보고서 파일", "");
  expect(await screen.findByText(/빈 파일이에요/, {}, { timeout: 8000 })).toBeTruthy();
  attach("광고 보고서 파일", googleExample());
  await screen.findByRole("button", { name: "검색어 CSV 연결" }, { timeout: 8000 });
  expect(screen.queryByLabelText("시험할 제목")).toBeNull();
  attach("검색어 파일", queryExample().replaceAll("2026-11-", "2026-10-"));
  expect(await screen.findByText(/기존 분석은 그대로/, {}, { timeout: 8000 })).toBeTruthy();
  expect(screen.getByRole("heading", { name: /전환 35건 감소/ })).toBeTruthy();
  attach("검색어 파일", queryExample());
  fireEvent.click(await screen.findByRole("button", { name: /조건이 같아요/ }, { timeout: 8000 }));
  click("판매해요");
  fireEvent.change(screen.getByLabelText("상품 페이지에서 확인한 조건 한 줄"), {
    target: { value: "15인치 노트북 수납 가능" },
  });
  expect(screen.getByLabelText("시험할 제목").value).toBe("15인치 노트북 가방");
  expect(button("다음 주 비교 설정").disabled).toBe(true);
  fireEvent.click(screen.getByRole("checkbox", { name: /새 문구의 조건/ }));
  click("다음 주 비교 설정");
  expect(screen.getByLabelText("이번에 해볼 일").value).toContain("15인치 노트북 가방");
  fireEvent.change(screen.getByLabelText("이번에 해볼 일"), { target: { value: "입찰 유지" } });
  click("다음 주 비교 저장");
  const saved = JSON.parse(localStorage.getItem(key))[0];
  expect(saved.note).toBe("입찰 유지");
  expect(saved.proposal).toContain("출근용 가방 → 15인치 노트북 가방");
  expect(saved.testCopy).toBe("15인치 노트북 가방");
  expect(saved.week).toMatchObject({ segment: "휴대전화", watch: "ctr", baseline: 0.025 });
  expect(saved.cost).toBe(560000);
  expect(JSON.stringify(saved)).not.toMatch(/중고|qa.csv|3초 동영상|records/);
});
it("keeps a Reels review separate from the all-placement average and opens the matching variant on return", async () => {
  const { reelExample } = await import("@/lib/messageExamples");
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const app = mount();
  const rows = reelExample().split("\r\n");
  const open = (name, content) =>
    fireEvent.change(button(name).parentElement.querySelector("input[type=file]"), {
      target: { files: [new File([content], "meta.csv", { type: "text/csv" })] },
    });
  open("메타·구글 CSV 열기", reelExample());
  fireEvent.click(await screen.findByRole("button", { name: "소재 시험안 만들기" }, { timeout: 8000 }));
  fireEvent.change(screen.getByLabelText("상품명"), { target: { value: "도시락통" } });
  fireEvent.change(screen.getByLabelText("상품 페이지에서 확인한 조건 한 줄"), {
    target: { value: "한 손으로 여는 뚜껑" },
  });
  expect(screen.getByLabelText("해당 컷에 넣을 자막").value).toContain("한 손");
  fireEvent.click(screen.getByRole("checkbox", { name: /새 문구의 조건/ }));
  click("다음 주 비교 설정");
  click("다음 주 비교 저장");
  expect(JSON.parse(localStorage.getItem(key))[0].week).toMatchObject({
    segment: "Instagram Reels",
    watch: "hook",
    baseline: 0.2,
  });
  app.unmount();
  mount();
  const follow = rows
    .filter((x) => /^2026-11-(09|1[0-5]),/.test(x))
    .map((x) => x.replaceAll(/2026-11-(\d\d)/g, (_, n) => "2026-11-" + (Number(n) + 7)));
  open("지난 질문에 새 CSV 넣기", [rows[0], ...follow].join("\n"));
  fireEvent.click(await screen.findByRole("button", { name: /같은 대상이에요/ }, { timeout: 8000 }));
  fireEvent.change(screen.getByLabelText(/다른 ID로 시험/), { target: { value: "91102" } });
  expect(screen.getByRole("heading", { name: /같은 주에 원본.*Instagram Reels/ })).toBeTruthy();
  expect(screen.getByText(/새 버전의 건당 비용이 더 낮아요/)).toBeTruthy();
  expect(screen.queryByText("24%")).toBeNull();
  expect(screen.getByText("실행 미확인")).toBeTruthy();
  click("실제로 한 일 기록");
  click("계획대로 변경");
  fireEvent.change(screen.getByLabelText(/적용 조건/), { target:{ value:"whole" } });
  click("실행 기록 저장");
  const entry = JSON.parse(localStorage.getItem(key))[0].attempt;
  expect(entry).toMatchObject({ status:"planned", kind:"opening", seen:{peer:"91102"} });
  expect(JSON.stringify(entry.seen)).not.toMatch(/rows|headers|meta.csv|Feed/);
  click("실행 기록 수정");
  click("다르게 변경");
  fireEvent.change(screen.getByLabelText(/변경 항목/), {target:{value:"bid"}});
  fireEvent.change(screen.getByLabelText(/실제 변경 내용/), {target:{value:"예산을 조정함"}});
  fireEvent.change(screen.getByLabelText(/적용 조건/), {target:{value:"mixed"}});
  click("실행 기록 저장");
  expect(screen.getByText(/집계 제외 · 여러 조건 변경/)).toBeTruthy();
  expect(JSON.parse(localStorage.getItem(key))[0].attempt.status).toBe("changed");
  click("실행 기록 수정");
  click("안 바꿈");
  click("실행 기록 저장");
  expect(screen.getByText(/변경하지 않은 주/)).toBeTruthy();
  click("실행 기록 수정");
  click("계획대로 변경");
  fireEvent.change(screen.getByLabelText(/적용 조건/), {target:{value:"whole"}});
  click("실행 기록 저장");
  click("다음 점검 준비");
  const note = screen.getByLabelText("이번에 해볼 일");
  expect(note.value).toContain("첫 장면");
  click("실행 기록 수정");
  click("안 바꿈");
  click("실행 기록 저장");
  const followup = () => screen.getByLabelText("이번에 해볼 일");
  expect(followup().value).toContain("변경하지 않은 주");
  fireEvent.change(followup(), { target: { value: "선택한 릴스만 재확인" } });
  click("실행 기록 수정");
  click("계획대로 변경");
  fireEvent.change(screen.getByLabelText(/적용 조건/), {target:{value:"whole"}});
  click("실행 기록 저장");
  expect(followup().value).toBe("선택한 릴스만 재확인");
  click("비교 결과로 돌아가기");
  click("다음 점검 준비");
  expect(followup().value).toBe("선택한 릴스만 재확인");
  click("다음 주 비교 저장");
  const [recent, earlier] = JSON.parse(localStorage.getItem(key));
  expect(recent.week).toMatchObject({ adId: "91102", segment: "Instagram Reels", watch: "hook" });
  expect(recent.note).toBe("선택한 릴스만 재확인");
  expect(recent.period).toEqual({ start: "2026-11-16", end: "2026-11-22" });
  expect(earlier.week.adId).toBe("91101");
  expect(recent.week.series).toBe(earlier.id);
  expect(recent.attempt).toBeUndefined();
  expect(JSON.stringify(recent)).not.toMatch(/rows|headers|meta.csv|Feed|91101/);
  expect(Object.keys(localStorage).filter((name) => name.startsWith("gop:plan-draft:"))).toHaveLength(0);
});

it("keeps the editable memo on back, preserves both plans, and retries wrong-network files even with the same end date", async () => {
  const { reelExample } = await import("@/lib/messageExamples");
  const { googleExample } = await import("@/lib/googleExample");
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  const app = mount();
  const open = (name, data) =>
    fireEvent.change(button(name).parentElement.querySelector("input[type=file]"), {
      target: { files: [new File([data], "ad.csv")] },
    });
  open("메타·구글 CSV 열기", reelExample());
  fireEvent.click(await screen.findByRole("button", { name: "소재 시험안 만들기" }, { timeout: 8000 }));
  const fill = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  fill("상품명", "도시락통");
  fill("상품 페이지에서 확인한 조건 한 줄", "한 손으로 여는 뚜껑");
  fireEvent.click(screen.getByRole("checkbox", { name: /새 문구의 조건/ }));
  click("다음 주 비교 설정");
  fill("이번에 해볼 일", "시행안 A");
  click("소재 시험안");
  click("다음 주 비교 설정");
  expect(screen.getByLabelText("이번에 해볼 일").value).toBe("시행안 A");
  click("다음 주 비교 저장");
  click("소재 시험안");
  fill("해당 컷에 넣을 자막", "도시락 한 손 열기");
  fireEvent.click(screen.getByRole("checkbox", { name: /새 문구의 조건/ }));
  click("다음 주 비교 설정");
  expect(screen.getByLabelText("이번에 해볼 일").value).toContain("도시락 한 손 열기");
  fill("이번에 해볼 일", "시행안 B");
  click("다음 주 비교 저장");
  const saved = JSON.parse(localStorage.getItem(key));
  expect(saved.map((r) => r.note)).toEqual(["시행안 B", "시행안 A"]);
  app.unmount();
  localStorage.setItem(key, JSON.stringify([null, { ...saved[0], period: null }, ...saved]));
  mount();
  expect(screen.getByText(/읽을 수 없는 저장 기록/)).toBeTruthy();
  const picker = screen.getByLabelText(/이어서 확인할 시행안/);
  fireEvent.change(picker, { target: { value: saved[1].id } });
  open("지난 질문에 새 CSV 넣기", googleExample());
  expect(await screen.findByText(/메타와 구글은 따로/, {}, { timeout: 8000 })).toBeTruthy();
  expect(screen.getByLabelText(/저장한 질문/).value).toBe(saved[1].id);
  open("비교 파일 다시 열기", "");
  expect(await screen.findByText(/빈 파일이에요/)).toBeTruthy();
  expect(screen.getByText(/메타와 구글은 따로/)).toBeTruthy();
  expect(JSON.parse(localStorage.getItem(key))).toHaveLength(4);
});
it("does not silently overwrite an unreadable journal", async () => {
  const { saveDiscovery } = await import("./Journal");
  localStorage.setItem(key, "[invalid");
  expect(() => saveDiscovery({})).toThrow();
  expect(localStorage.getItem(key)).toBe("[invalid");
});
it("does not steal a new keyboard target when a delayed focus callback runs after Back", async () => {
  const { jump, focusNotice } = await import("./labState");
  const frames = [];
  vi.stubGlobal("requestAnimationFrame", (fn) => frames.push(fn));
  render(<section>
    <button>이전 단계</button>
    <h2 tabIndex={-1} data-review-heading="">시험안</h2>
    <p role="alert" tabIndex={-1}>다시 선택해주세요</p>
    <button>다음 주 비교 설정</button>
  </section>);
  button("이전 단계").focus();
  jump("[data-review-heading]");
  focusNotice(screen.getByRole("alert"));
  const next = button("다음 주 비교 설정");
  next.focus();
  frames.forEach((fn) => fn());
  expect(document.activeElement).toBe(next);
});
