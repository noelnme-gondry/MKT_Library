import { render, screen, fireEvent, cleanup, within, waitFor } from "@testing-library/react";
import {useAppStore} from "@/store/useDataStore";
import {activePro} from "@/test/proEntitlement";
import * as books from "@/lib/weeklyWorkbook";
import { afterEach, describe, expect, it, vi } from "vitest";
import Preview from "./Preview";
import MmmScenarios from "./MmmScenarios";
import { GuidedContext } from "./context";
import BlogConversionEntry from "../blog/BlogConversionEntry";

const { route } = vi.hoisted(() => ({ route: { path: "/", push: vi.fn() } }));
vi.mock("next/navigation", () => ({ usePathname: () => route.path, useRouter: () => ({ push: route.push }) }));
vi.mock("@/components/Footer", () => ({ default: () => null }));
vi.mock("@/components/ConsentBanner", () => ({ default: () => null }));
vi.mock("@/components/VideoTutorialHelp", () => ({ default: () => null }));
vi.mock("@/components/ProjectContinuationGate", () => ({ default: () => null }));
const slug = "ad-performance-diagnosis";
const view = () => (
  <Preview locale="ko" posts={[{ slug, tags: [], h1: "CPA" }]} tools={[]}>
    <div>Original</div>
    {route.path.includes("blog") && <BlogConversionEntry slug={slug} sample />}
  </Preview>
);
function mount(path = "/") {
  route.path = path;
  vi.stubGlobal("requestAnimationFrame", () => 0);
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  return render(view());
}
const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
const step = (name) => fireEvent.click(within(screen.getByLabelText("분석 순서")).getByRole("button", { name }));
const fill = (name, value) => fireEvent.change(screen.getByRole("textbox", { name }), { target: { value } });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.removeItem("gop:learning:decisions:1");
  useAppStore.setState({entitlement:null,purchasePrompt:null});
});
describe("guided learning", () => {
  it("keeps failed journal actions local and follows the review or adjacent record on retry", () => {
    const key="gop:learning:decisions:1";
    const rows=["A","B","C"].map(id=>({id,action:id,currency:"USD",cost:25.2,result:13200,cpa:25.2/13200,metric:"구매"}));
    localStorage.setItem(key,JSON.stringify(rows));
    const app=mount();
    const open=()=>click(/지난번 결정과/);
    open();
    const row=id=>within(screen.getByRole("heading",{name:id}).closest("article"));
    const button=(id,name)=>row(id).getByRole("button",{name});
    const press=(id,name)=>fireEvent.click(button(id,name));
    const store=vi.spyOn(Storage.prototype,"setItem");
    const deny=()=>store.mockImplementationOnce(()=>{throw new DOMException("quota","QuotaExceededError");});
    const [cost,count]=row("B").getAllByRole("textbox");
    fireEvent.change(cost,{target:{value:"25.2"}});
    fireEvent.change(count,{target:{value:"16800"}});
    deny();
    press("B","검토 결과 저장");
    expect(row("A").queryByRole("alert")).toBeNull();
    expect(row("B").getByRole("alert").textContent).toContain("검토 결과");
    expect([cost.value,count.value]).toEqual(["25.2","16800"]);
    expect(JSON.parse(localStorage.getItem(key))).toEqual(rows);
    press("B","검토 결과 저장");
    expect(screen.queryByRole("alert")).toBeNull();
    expect(document.activeElement).toBe(row("B").getByRole("status"));
    const saved=JSON.parse(localStorage.getItem(key));
    expect(saved[1].next).toEqual({cost:25.2,result:16800,cpa:0.0015});
    app.unmount();
    mount();
    open();
    expect(row("B").getAllByRole("textbox").map(e=>e.value)).toEqual(["25.2","16800"]);
    for (const cancel of [true,false]) {
      press("B","기록 삭제");
      expect(document.activeElement).toBe(button("B","취소"));
      deny();
      press("B","이 기록 삭제 확인");
      expect(row("B").getByRole("alert").textContent).toContain("삭제");
      expect(row("B").queryByRole("status")).toBeNull();
      expect(JSON.parse(localStorage.getItem(key))).toEqual(saved);
      if(cancel) {
        press("B","취소");
        expect(document.activeElement).toBe(button("B","기록 삭제"));
        expect(screen.queryByRole("alert")).toBeNull();
      }
    }
    for (const [id,next] of [["B","C"],["C","A"],["A","결정 기록"]]) {
      if (id!=="B") press(id,"기록 삭제");
      press(id,"이 기록 삭제 확인");
      expect(document.activeElement).toBe(screen.getByRole("heading",{name:next}));
    }
    expect(JSON.parse(localStorage.getItem(key))).toEqual([]);
  });

  it.each(["ko", "en"])("connects the home reel preview to both ad scopes in %s", (locale) => {
    const en = locale === "en";
    const ga = vi.fn();
    vi.stubGlobal("gtag",ga);
    const app = mount(en?"/en":"/");
    if (en) app.rerender(<Preview locale="en" posts={[]} tools={[]} />);
    const preview = screen.getByRole("figure").textContent;
    expect(preview).toContain("224 → 182");
    expect(preview).toContain("-18.75%");
    expect(preview).toContain("11/02");
    expect(preview).toContain("11/15");
    click(en ? "Meta video example":"메타 영상 예시");
    const totals = () => screen.getByRole("table",{name:en?"Weekly results by scope":"범위별 주간 성과"});
    expect(totals().textContent).toContain("224 → 182");
    expect(totals().textContent).toContain("112 → 70");
    const select = screen.getByRole("combobox",{name:en?"Focus":"분석 대상"});
    fireEvent.change(select,{target:{value:select.options[1].value}});
    expect(totals().textContent).toContain("112 → 112");
    expect(totals().textContent).toContain("224 → 182");
    expect(ga.mock.calls.filter(([,name])=>name==="guided_example_started")).toHaveLength(1);
    expect(ga.mock.calls.filter(([,name])=>name==="guided_result_viewed")).toHaveLength(1);
  });

  it("tracks the Google demo and a valid replacement separately without sending row data", async () => {
    const ga = vi.fn();
    vi.stubGlobal("gtag",ga);
    mount();
    click("구글 검색광고 예시 · 전환");
    expect(screen.getByRole("table",{name:"범위별 주간 성과"}).textContent).toContain("87.5 → 52.5");
    const picker = screen.getByRole("button",{name:"내 CSV로 같은 분석하기"}).parentElement.querySelector("input[type=file]");
    const csv = "일,캠페인,광고그룹,광고 ID,광고 제목 1,광고 상태,캠페인 유형,기기,통화 코드,비용,노출수,클릭수,전환수\n" +
      Array.from({length:14},(_,i)=>`2026-11-${String(1+i).padStart(2,"0")},private-campaign,group,12345,private-copy,사용 설정됨,검색,휴대전화,KRW,90000,4000,160,8`).join("\n");
    fireEvent.change(picker,{target:{files:[new File([csv],"private-file.csv",{type:"text/csv"})]}});
    await waitFor(()=>expect(ga.mock.calls.filter(([,name])=>name==="guided_result_viewed")).toHaveLength(2));
    const steps=ga.mock.calls.filter(([,name])=>name==="guided_result_viewed").map(([, ,data])=>[data.interaction_source,data.state]);
    expect(steps).toEqual([["demo","weeks"],["upload","after_demo"]]);
    expect(JSON.stringify(ga.mock.calls)).not.toMatch(/private-|12345|870001/);
  });
  it("opens two distinct raw Meta CSVs and carries the ad into the deeper review, not the old totals", async () => {
    const file = (withLanding) => {
      const lines = ["보고 시작,보고 종료,캠페인 이름,광고 이름,광고 ID,결과,결과 지표,지출 금액 (KRW),노출,링크 클릭" + (withLanding ? ",랜딩 페이지 조회" : "")];
      for (let day = 1; day <= 14; day++) {
        const date = "2026-10-" + String(day).padStart(2, "0");
        const end = ",actions:offsite_conversion.fb_pixel_purchase,40000,4000,";
        const extra = withLanding ? ",90" : "";
        lines.push([date, date, "가을 신규", "사용법", "773014", day > 7 ? 15 : 10].join(",") + end + "100" + extra);
        lines.push([date, date, "가을 신규", "발색 비교", "882013", day > 7 ? 5 : 10].join(",") + end + (day > 7 ? 200 : 100) + extra);
      }
      return new File(["\uFEFF" + lines.join("\r\n") + "\r\n"], withLanding ? "landing.csv" : "hidden.csv", { type:"text/csv" });
    };
    const upload = (button, input) => {
      const picker = screen.getByRole("button", {name:button}).parentElement.querySelector("input[type=file]");
      fireEvent.change(picker, {target:{files:[input]}});
    };
    mount();
    upload("메타·구글 CSV 열기", file(false));
    expect(await screen.findByText(/발색 비교.*35건이 줄고.*35건이 늘었어요/)).toBeTruthy();
    click("지표 분해");
    click(/클릭 뒤 페이지가 열렸을까/);
    upload("다시 받은 CSV 열기", file(true));
    expect(await screen.findByText("90% → 45%")).toBeTruthy();
    expect(screen.getByText("11.11% → 5.56%")).toBeTruthy();
    expect(screen.getByText(/클릭 대비 성과가 설명하는 단가 차이.*8,000/)).toBeTruthy();
    click("회의 보고서");
    expect(screen.getByText(/가을 신규.*발색 비교.*882013.*구매 35.*8,000/)).toBeTruthy();
  });
  it("continues the selected ad when a matching report unlocks a post-click breakdown",()=>{
    mount();click("14일 예시로 해보기");click("지표 분해");
    click(/클릭 뒤 페이지가 열렸을까/);
    expect(screen.getByText("광고 관리자에서 받는 순서")).toBeTruthy();
    click("랜딩·매출 예시로 이어보기");
    expect(screen.getByText("링크 클릭 대비 랜딩 조회")).toBeTruthy();
    expect(screen.getByText("랜딩 조회 대비 구매")).toBeTruthy();
    expect(screen.getByText(/랜딩 조회 비율의 하락/)).toBeTruthy();
  });
  it("keeps per-ad notes, including intentional blanks, in the active analysis only",()=>{
    mount();click("14일 예시로 해보기");click("회의 보고서");
    const note=()=>screen.getByRole("textbox",{name:"다음 회의에서 확인할 일"});
    const choose=id=>{
      click("전체 비교");
      click(new RegExp(id));
      click("회의 보고서");
    };
    fireEvent.change(note(),{target:{value:"private A"}});
    choose("8801");
    expect(note().value).toBe("private A");
    choose("8800");
    expect(note().value).not.toContain("private A");
    fireEvent.change(note(),{target:{value:""}});
    choose("8801");
    click("다음 행동");
    const action=screen.getByRole("textbox",{name:"검증할 가설과 행동"});
    expect(action.value).toBe("private A");
    fireEvent.change(action,{target:{value:"private A2"}});
    click("회의 보고서");
    expect(note().value).toBe("private A2");
    choose("8800");
    expect(note().value).toBe("");
    expect(JSON.stringify([localStorage,sessionStorage,history.state])).not.toContain("private A");
  });
  it("allows a retry if workbook generation fails", async()=>{
    vi.spyOn(books,"saveWeeklyBook").mockImplementationOnce(()=>{throw Error("file unavailable")}).mockImplementation(()=>{});
    mount();click("14일 예시로 해보기");click("회의 보고서");
    click("무료 예시 엑셀 받기");
    await screen.findByRole("alert");
    click("무료 예시 엑셀 받기");
    expect(await screen.findByText("다운로드를 요청했어요.")).toBeTruthy();
  });
  it("resumes the report via the library even after a visit to the journal, with no double activation",()=>{
    const ga = vi.fn();
    vi.stubGlobal("gtag",ga);
    const app = mount();
    click("14일 예시로 해보기");
    click("다음 행동");
    click("실습 결정 기록하기");
    route.path="/start";
    app.rerender(view());
    const back=screen.getByRole("link",{name:"열어둔 리포트로 돌아가기"});
    back.addEventListener("click",e=>e.preventDefault());
    fireEvent.click(back);
    route.path="/";
    app.rerender(view());
    expect(screen.getByRole("heading",{name:"메타 광고 진단"})).toBeTruthy();
    expect(ga.mock.calls.filter(([,name])=>name==="guided_result_viewed")).toHaveLength(1);
    expect(JSON.stringify(ga.mock.calls)).not.toContain("후기영상");
  });
  it("shows MMM scenarios only for a validated fit and checks purchased access before exporting all steps",async()=>{
    const save = vi.spyOn(books,"saveModelBook").mockImplementation(()=>{});
    const fit={key:"test",label:"Search",budgetEligible:true,recentMean:1000,isIncrementInObservedRange:(_,s)=>s<=100,incrementalAt:(_,s)=>({mean:s/2,ci:[1,s]})};
    const plot=(ok)=><GuidedContext.Provider value={{plus:true,t:k=>k}}>
      <MmmScenarios channels={[fit]} quality={{budgetEligible:ok,baseline:{beatsBaseline:ok,modelWmape:ok?1:3,baselineWmape:2},reasons:ok?[]:["baseline_not_beaten"]}} locale="ko" target="Orders" currency="KRW" period="week"/>
    </GuidedContext.Provider>;
    const app=render(plot(false));
    expect(screen.getByText(/가정 비교 보류/)).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
    app.rerender(plot(true));
    click("+20%");
    expect(screen.getByText("관측 범위 초과")).toBeTruthy();
    click("+10%");
    expect(screen.getByText("검증 후보")).toBeTruthy();
    click(/증액안 3개/);
    await waitFor(()=>expect(useAppStore.getState().purchasePrompt).toBeTruthy());
    expect(save).not.toHaveBeenCalled();
    useAppStore.setState({entitlement:activePro(),purchasePrompt:null});
    click(/증액안 3개/);
    await waitFor(()=>expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0][0].cases.map(x=>x.status)).toEqual(["candidate","candidate","outside"]);
  });
  it("lets readers jump, preview and edit, keeping their data out of the free sample",async()=>{
    vi.stubGlobal("fetch",vi.fn(async()=>({ok:true,json:async()=>({enabled:false})})));
    const save=vi.spyOn(books,"saveWeeklyBook").mockImplementation(()=>{});
    mount();click("14일 예시로 해보기");
    click("전체 비교");
    expect(screen.getByText("어떤 광고부터 확인할까요?")).toBeTruthy();
    click("추이");
    expect(screen.getByText(/최근 최대 12주/)).toBeTruthy();
    click("회의 보고서");
    fill("다음 회의에서 확인할 일","private agenda");
    click("무료 예시 엑셀 받기");
    await waitFor(()=>expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0][0].note).not.toContain("private agenda");
    click("엑셀로 받기 · Pro");
    const prompt = await screen.findByRole("dialog");
    expect(within(prompt).getByText("주간 회의용 엑셀")).toBeTruthy();
    expect(within(prompt).queryByText("Word")).toBeNull();
    expect(save).toHaveBeenCalledTimes(1);
    click("닫기");
    expect(screen.getByDisplayValue("private agenda")).toBeTruthy();
  });
  it("exports the edited review for a purchased pass", async()=>{
    const save=vi.spyOn(books,"saveWeeklyBook").mockImplementation(()=>{});
    useAppStore.setState({entitlement:activePro()});
    mount();click("14일 예시로 해보기");click("회의 보고서");
    fill("다음 회의에서 확인할 일","private agenda");click("엑셀로 받기");
    await waitFor(()=>expect(save).toHaveBeenCalledTimes(1));
    expect(save.mock.calls[0][0].note).toBe("private agenda");
    expect(screen.queryByRole("dialog")).toBeNull();
  });
  it("investigates an ad from an article, tests a weekday, then saves only this ad",()=>{
    const app=mount("/blog/"+slug);
    click("14일 예시로 해보기");
    route.path="/";
    app.rerender(view());
    expect(screen.getByRole("heading",{name:/구매 28건 감소가.*후기영상/})).toBeTruthy();
    click(/예산이 옮겨간 영향/);
    expect(screen.getByRole("heading",{name:/지출 비중은 그대로/})).toBeTruthy();
    fireEvent.change(screen.getByRole("slider"),{target:{value:"50"}});
    expect(screen.getByText(/112 → 122.5/)).toBeTruthy();
    click(/클릭이 달랐을까/);
    expect(screen.getByText("₩12,500 → ₩7,500")).toBeTruthy();
    click(/노출 1천 회 비용/);
    expect(screen.getByText("₩12,500 → ₩12,500")).toBeTruthy();
    click(/하루를 빼도/);
    click("11/12 요일 쌍 제외");
    click("지금");
    expect(screen.getByText(/비교 가능한 7쌍/)).toBeTruthy();
    click("TO-BE");
    expect(screen.getByRole("button",{name:"11/12 요일 쌍 제외"}).getAttribute("aria-pressed")).toBe("true");
    click(/그래서 다음에/);
    expect(screen.queryByRole("button",{name:"이 기준으로 결정 기록하기"})).toBeNull();
    click("실습 결정 기록하기");
    expect(JSON.parse(localStorage.getItem("gop:learning:decisions:1"))[0]).toMatchObject({check:{ad:"8801"},demo:true,cost:525000,result:42,cpa:12500});
    click("새 리포트 분석하기");
    expect(screen.getByRole("button",{name:"메타·구글 CSV 열기"})).toBeTruthy();
  });
  it("shows a peer breakdown before requesting a new file",()=>{
    mount();
    click("기본 리포트로 실습");
    expect(screen.getByRole("heading",{name:/후기 캠페인.*350,000.*28건/})).toBeTruthy();
    click(/노출 비용과 반응률/);
    expect(screen.getByText("₩9,375 → ₩6,250")).toBeTruthy();
    click(/같은 광고비로 몇 건/);
    expect(screen.getByText("최소 210건")).toBeTruthy();
    fill(/목표 건당 비용/,"7500");
    expect(screen.getByText("최소 140건")).toBeTruthy();
  });
  it("progresses from the article to a single Meta report, then daily and value views with undo", () => {
    const app = mount("/blog/"+slug);
    click("지표 목록 버전");
    click("기본 리포트로 실습");
    route.path = "/";
    app.rerender(view());
    expect(screen.getByRole("heading",{name:/후기 캠페인.*60%.*44.44%/})).toBeTruthy();
    expect(screen.queryByRole("button",{name:"CRM 추가"})).toBeNull();
    expect(screen.getByText(/요약 합계 포함/)).toBeTruthy();
    click("파일 연결 버전");
    expect(screen.getByText(/다음에 더 보려면/)).toBeTruthy();
    click("지표 목록 버전");
    click("일별 예시로 이어보기");
    expect(screen.getByText(/같은 요일 7쌍/)).toBeTruthy();
    click(/11\/12 건당 비용/);
    expect(screen.getByText("11/05 → 11/12")).toBeTruthy();
    click("랜딩·매출 예시로 이어보기");
    expect(screen.getByRole("row",{name:"클릭 대비 랜딩 조회 90% 70%"})).toBeTruthy();
    expect(screen.getByRole("row",{name:"광고비 대비 매출 480% 576%"})).toBeTruthy();
    expect(screen.getByText(/감액하기 전에 마진/)).toBeTruthy();
    click("이전 파일로 돌아가기");
    expect(screen.queryByRole("row",{name:/광고비 대비 매출 480%/})).toBeNull();
    click("두 주의 변화 분석하기");
    expect(screen.getByRole("button",{name:/파일 진단과 메타 다운로드 안내/})).toBeTruthy();
  });
  it("updates the same report with changed priorities and preserves attachments across comparison", () => {
    mount();
    click("파일 연결 버전");
    click("파일 연결 실습");
    expect(screen.getByRole("heading", { level: 1 }).textContent).toContain("구매 한 건당 비용이 25%");
    expect(screen.getAllByText(/후기영상/).length).toBeGreaterThan(0);
    click("변경 이력 실습");
    expect(screen.getByRole("button", { name: /11\/09 건당 비용.*첫 장면 교체/ })).toBeTruthy();
    click("CRM 실습");
    const cost = () => screen.queryByRole("row", { name: /신규 고객당 비용 ₩25,000 ₩15,625/ });
    expect(cost()).toBeTruthy();
    expect(screen.getByText(/예산을 줄이기 전에 CRM/)).toBeTruthy();
    click("TO-BE");
    expect(cost()).toBeTruthy();
    click("CRM 연결 해제");
    expect(cost()).toBeNull();
    expect(screen.queryByText(/예산을 줄이기 전에 CRM/)).toBeNull();
    click("결정 초안 검토");
    expect(screen.getByDisplayValue(/같은 타깃과 지면/)).toBeTruthy();
  });
  it("shows a Meta range with unit cost and the exact re-export step", () => {
    mount();
    click("매체 표 붙여넣기");
    fill(
      /매체 \/ 지난주/,
      "보고 시작\t보고 종료\t광고 이름\t결과\t결과 지표\t지출 금액 (KRW)\t노출\t링크 클릭\n2026-07-02\t2026-07-31\t소재1\t10\tactions:leadgen.other\t50000\t15000\t500",
    );
    click("표 분석하기");
    expect(screen.getAllByText("₩5,000").length).toBeGreaterThan(0);
    expect(screen.getByText(/분석 데이터 → 시간 → 일/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: "두 주의 변화 분석하기" })).toBeNull();
  });
  it("requires a choice for mixed objectives and passes through the selected group only", () => {
    mount();
    click("매체 표 붙여넣기");
    const lines = [
      "Reporting starts,Reporting ends,Ad name,Results,Result indicator,Amount spent (KRW),Impressions,Link clicks",
    ];
    for (const d of ["2026-10-05,2026-10-11", "2026-10-12,2026-10-18"]) {
      lines.push(
        d + ",A,10,actions:offsite_conversion.fb_pixel_purchase,10000,2000,100",
        d + ",B,20,actions:leadgen.other,11000,3500,200",
      );
    }
    fill(/매체 \/ 지난주/, lines.join("\n"));
    click("표 분석하기");
    expect(screen.queryByRole("button", { name: "두 주의 변화 분석하기" })).toBeNull();
    click("구매");
    click("두 주의 변화 분석하기");
    expect(screen.getByText(/내 데이터 · 구매 · KRW/)).toBeTruthy();
    expect(screen.getByRole("row", { name: "광고비 ₩10,000 ₩10,000 0%" })).toBeTruthy();
    step(/클릭과 소재/);
    expect(screen.getByLabelText("지난주 클릭").value).toBe("100");
  });
  it("carries article state into the simulated mix, creative and deep conversion checks", () => {
    const app = mount("/blog/" + slug);
    click("예시 따라 하기");
    expect(route.push).toHaveBeenCalledWith("/", { scroll: false });
    route.path = "/";
    app.rerender(view());
    expect(screen.getByText(/심슨의 역설/)).toBeTruthy();
    click(/예산 비중\s*소셜 피드/);
    click("지난주 비중 적용");
    expect(screen.getByText("125건")).toBeTruthy();
    click("증액한 주의 성과부터 본다");
    expect(screen.getByText(/좋은 순서예요/)).toBeTruthy();
    step(/클릭과 소재/);
    expect(screen.getByText(/절댓값이 같습니다/)).toBeTruthy();
    step(/고객 가치/);
    expect(screen.getByText(/가장 저렴한 매체가 바뀌었어요/)).toBeTruthy();
    step(/결정과 검증/);
    click("연습 기록 저장하고 다음 주 보기");
    click("다음 주 가상 결과 넣기");
    expect(screen.getByText(/-25%/)).toBeTruthy();
    click("검토 결과 저장");
    app.unmount();
    render(view());
    click(/지난번 결정과/);
    expect(screen.getByText(/검토 결과 저장됨/)).toBeTruthy();
    click("기록 삭제");
    click("이 기록 삭제 확인");
    expect(screen.getByText("아직 저장한 결정이 없습니다.")).toBeTruthy();
  });
  it("preserves an own-data run across version switches and distinguishes zero outcomes", () => {
    mount();
    click("합계 숫자만 있어요");
    click("원인 살펴보기");
    expect(screen.getByRole("alert")).toBeTruthy();
    fill("지난주 비용", "500000");
    fill("지난주 건수", "50");
    fill("이번 주 비용", "600000");
    fill("이번 주 건수", "0");
    click("원인 살펴보기");
    expect(screen.getByText(/두 주의 단가를 비교하기 어려워요/)).toBeTruthy();
    click("운영 원본");
    expect(screen.getByText("Original")).toBeTruthy();
    click("TO-BE");
    expect(screen.getByText(/내 데이터 · 구매/)).toBeTruthy();
    expect(localStorage.getItem("gop:learning:decisions:1")).toBeNull();
  });
  it("accepts raw dated paste and a new customer count without a CSV", () => {
    mount();
    click("매체 표 붙여넣기");
    fill(/매체 \/ 지난주/, "주차\t매체\t광고비\t설치\n2026-11-02\tA\t500000\t100\n2026-11-09\tA\t600000\t120");
    click("표 분석하기");
    click("이 열로 분석하기");
    expect(screen.getByText(/한 건당 비용이 그대로예요/)).toBeTruthy();
    step(/고객 가치/);
    fill("구매자", "24");
    expect(screen.getByText("25,000")).toBeTruthy();
    fill("구매자", "125");
    expect(screen.getByRole("alert")).toBeTruthy();
  });
});
