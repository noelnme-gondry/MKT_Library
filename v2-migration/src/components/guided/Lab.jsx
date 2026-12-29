"use client";
import { useMemo } from "react";
import Link from "next/link";
import {
  ArrowRight,
  ArrowLeft,
  ChevronRight,
  FileUp,
  BookOpen,
  ClipboardList,
  Play,
  Check,
  NotebookPen,
} from "lucide-react";
import { lesson, counterfactual } from "@/lib/learning";
import { useGuided, number } from "./context";
import { change } from "@/lib/guidedComparison";
import { useLab, steps, questions } from "./labState";
import { ResumePlan } from "./PlanDraft";
import { MetaStart } from "./MetaFirst";
import MonitorDesk from "./MonitorDesk";
import { OnReturn } from "./LibraryPlus";
import Intake, { OriginLink } from "./Intake";
import { Diagnosis, Budget, Creative, Customers } from "./Lessons";
import { Decision, Journal, useRecords } from "./Journal";
import Funnel from "./Funnel";
import old from "./Guided.module.css";
import s from "./Learning.module.css";

import { Flow } from "./Flow";
import { StartCase, ConnectedDiagnosis, CustomerSummary, HistoryList } from "./Investigation";
function CaseFigure({ data }) {
  const { t } = useGuided();
  const channels = [...data.report.channels].sort((a, b) => b.previous.cost - a.previous.cost);
  return (
    <figure className={s.figure}>
      <figcaption>{t("예산이 이동한 방향", "Where the budget went")}</figcaption>
      <Flow
        first={channels[0].name}
        last={channels[1].name}
        left={channels.map((c) => c.previous.cost)}
        right={channels.map((c) => c.current.cost)}
      />
      <div className={s.chartFoot}>
        <span>{t("총 구매 건수", "Total orders")}</span>
        <b>
          {number(data.report.previous.result)} → {number(data.report.current.result)}
          {t("건", "")}
        </b>
      </div>
    </figure>
  );
}

function Story({ home = false }) {
  const { t, start, input, href, next, single } = useLab();
  const sample = useMemo(() => lesson(t), [t]);
  if(single)return <MetaStart home={home}/>;
  if(next)return <StartCase home={home}/>;
  const { previous, current } = sample.report;
  const Title = home ? "h1" : "h2";
  return (
    <div className={s.story}>
      <div className={s.prose}>
        {home ? (
          <Link className={s.return} href={href("/blog/ad-performance-diagnosis")}>
            <BookOpen size={17} />
            {t("오늘의 분석 실습", "Today’s case")} <ChevronRight size={15} />
          </Link>
        ) : (
          <span className={s.topic}>{t("직접 풀어보는 사례", "Try this case")}</span>
        )}
        <Title>
          {t("두 매체 모두 좋아졌는데,", "Both channels improved.")}
          <br />
          {t("왜 전체 단가는 올랐을까요?", "Why did total CPA rise?")}
        </Title>
        <p>
          {t(
            "광고비는 두 주 모두 " +
              number(current.cost / 10000) +
              "만 원입니다. 매체별 구매 단가는 각각 " +
              number(-change(sample.report.channels[0].previous.cpa, sample.report.channels[0].current.cpa)) +
              "% 내렸는데 전체 구매 단가는 " +
              number(change(previous.cpa, current.cpa), 1) +
              "% 올랐어요.",
            "Spend held at ₩" +
              number(current.cost) +
              ". Both channels cut cost per order by 20%, yet overall cost per order rose by 33.3%.",
          )}
        </p>
        <div className={s.controls}>
          <button className={s.primary} onClick={() => input("file")}>
            <FileUp size={18} />
            {t("내 데이터로 분석하기", "Use my data")}
          </button>
          <button className={s.outline} onClick={() => start("demo")}>
            <Play size={16} />
            {t("예시 따라 하기", "Try the case")}
          </button>
        </div>
        <small>{t("CSV · 엑셀 표 붙여넣기 · 숫자 직접 입력", "CSV, pasted sheets or manual totals")}</small>
      </div>
      <CaseFigure data={sample} />
    </div>
  );
}

export function ArticleEntry({ mode, slug }) {
  const { input, t, start, state, screen, single, discovery } = useLab();
  if (!mode)
    return (
      <div className={s.lab}>
        <button className={s.link} onClick={() => input()}>
          <FileUp size={16} />
          {t("광고 리포트가 있다면 이번 주 성과 분석하기", "Check this week’s ad report")}
        </button>
      </div>
    );
  const isCreative = [
    "ad-creative-testing",
    "meta-advantage-plus-guide",
    "hook-3-seconds-framework",
    "google-uac-optimization",
  ].includes(slug);
  const budget = slug.includes("budget");
  const step = isCreative ? 2 : budget ? 1 : 0;
  const funnel = mode === "funnel" || mode === "store";
  return (
    <div className={s.lab}>
      {slug === "ad-performance-diagnosis" || (single && isCreative) || (single && discovery && !funnel && mode!=="table") ? (
        <Story />
      ) : (
        <div className={s.junction}>
          <b>
            {funnel
              ? t("내 방문자 중 전환한 비율은 어떻게 바뀌었을까요?", "How did your conversion rate change?")
              : isCreative
                ? t("소재가 바뀐 주에 클릭률도 달라졌을까요?", "Did click-through change with your creative?")
                : budget
                  ? t(
                      "예산을 이전처럼 나누면 성과는 어떻게 달라질까요?",
                      "What if you restored the previous budget mix?",
                    )
                  : t("이 내용을 내 리포트에서 확인해 볼까요?", "Check your own performance")}
          </b>
          <div className={s.controls}>
            <button
              className={s.primary}
              onClick={() =>
                input(funnel ? mode : mode === "table" ? "paste" : mode === "manual" ? "manual" : "file", step)
              }
            >
              {t("내 데이터로 분석하기", "Use my data")}
              <ArrowRight size={16} />
            </button>
            {!funnel && (
              <button className={s.outline} onClick={() => start("demo", step)}>
                {t("예시 따라 하기", "Try the case")}
              </button>
            )}
          </div>
        </div>
      )}
      {state.run && (
        <button className={s.link} onClick={() => screen("analysis")}>
          {t("작업 중인 분석으로 돌아가기", "Resume your analysis")}
        </button>
      )}
    </div>
  );
}

function LessonView() {
  const { t, data, state, move, run, href, input, screen, patch, result, next:updated } = useLab();
  const connected = result && (!data.demo||data.walkthrough);
  const sections = steps(t),
    texts = questions(t);
  const Topic = [Diagnosis, Budget, Creative, Customers, Decision][run.step];
  const name = data.meta.resultLabel;
  const next = run.step === 0 && connected ? result.order[0]==="crm"?3:2 : run.step === 0 && !counterfactual(data.report) ? 2 : run.step + 1;
  return (
    <>
      <div className={s.bar}>
        <button className={s.link} onClick={() => input(data.demo ? "file" : state.tab || "file")}>
          <ArrowLeft size={16} />
          {data.demo ? t("내 데이터 넣기", "Use my data") : t("데이터 수정", "Edit inputs")}
        </button>
        <span className={s.origin}>
          {data.demo || data.sampleUpload ? t("실습 예시", "Example") : t("내 데이터", "My data")} · {name} ·{" "}
          {data.meta.currency || t("통화 미지정", "Currency unspecified")}
        </span>
        <button className={s.link} onClick={() => screen("journal")}>
          <ClipboardList size={17} />
          {t("결정 기록", "Decisions")}
        </button>
      </div>
      <div className={s.layout}>
        <nav className={s.steps} aria-label={t("분석 순서", "Analysis steps")}>
          {sections.map((label, i) => (
            <button key={label} aria-current={run.step === i ? "step" : undefined} onClick={() => move(i)}>
              <span>{run.seen.includes(i) && run.step !== i ? <Check size={15} /> : i + 1}</span>
              {label}
            </button>
          ))}
          <div className={s.subject}>
            <Link href={href("/start")}>
              {t("전체 도구 보기", "All tools")} <ChevronRight size={14} />
            </Link>
          </div>
        </nav>
        <div className={s.lesson}>
          {!updated && (run.extras?.history || run.extras?.crm) && <small className={s.demoLabel}>{t("지금 버전은 같은 광고 리포트만 분석합니다. 추가한 파일은 TO-BE에 그대로 남아 있어요.","Current uses only your ad report. Additional files are retained in TO-BE.")}</small>}
          {data.demo && !data.walkthrough && (
            <p className={s.demoLabel}>
              {t(
                "가상 쇼핑몰의 8주 리포트로 연습하고 있어요.",
                "You’re practicing on eight weeks of sample store data.",
              )}
            </p>
          )}
          {connected && run.step===0 ? <ConnectedDiagnosis><Diagnosis embedded/></ConnectedDiagnosis>
          :connected && run.step===3 && result.value ? <CustomerSummary/>
          :<>
            {connected && run.step===2 && result.changes.length>0 && <HistoryList/>}
            <Topic key={run.step}/>
          </>}
          {run.step < 4 && (
            <div className={s.continue}>
              <div>
                <small>{t("다음 질문", "Next question")}</small>
                <b>{texts[next]}</b>
              </div>
              <button className={s.primary} onClick={() => move(next)}>
                {sections[next]} <ArrowRight size={17} />
              </button>
            </div>
          )}
          <div className={s.bar}>
            {run.step > 0 && (
              <button className={s.link} onClick={() => move(run.step - 1)}>
                <ArrowLeft size={15} />
                {t("이전 단계", "Previous step")}
              </button>
            )}
            {run.step < 4 && (
              <button className={s.link} onClick={() => move(4)}>
                <NotebookPen size={16} />
                {t("지금 결정 기록하기", "Record a decision")}
              </button>
            )}
            <OriginLink />
            <button className={s.link} onClick={() => patch({ showGlossary: !run.showGlossary })}>
              {t("용어 풀이", "Glossary")}
            </button>
          </div>
          {run.showGlossary && (
            <p className={s.hint}>
              {t(
                "CPA는 성과 한 건당 비용, CPM은 노출 1,000회당 비용, CTR은 노출 중 클릭 비율, CVR은 클릭 대비 성과 비율입니다. D7은 처음 행동한 날로부터 정확히 7일 뒤를 뜻해요.",
                "CPA is spend per outcome. CPM is cost per 1,000 impressions, CTR is clicks per impression, CVR is outcomes per click. D7 is exactly seven days after the initial event.",
              )}
            </p>
          )}
        </div>
      </div>
    </>
  );
}

export default function Lab({ reading }) {
  const { t, state, screen, input, href,plus,desk } = useLab();
  const records = useRecords();
  const view = state.screen;
  return (
    <div className={s.lab} id="lab-start" tabIndex={-1}>
      {view==="draft" && state.resumeSource ? <ResumePlan key={state.resumeSource.id}/> : view === "monitor" && desk ? (
        <>
          {state.origin?.startsWith("/blog/") && <OriginLink short />}
          <MonitorDesk/>
        </>
      ) : view === "analysis" && state.run ? (
        <LessonView />
      ) : view === "journal" ? (
        <Journal />
      ) : view === "input" || (view==="monitor" && state.pending) ? (
        ["funnel", "store"].includes(state.tab) ? (
          <div className={old.work}>
            <Funnel store={state.tab === "store"} back={() => input("manual")} />
          </div>
        ) : (
          <Intake />
        )
      ) : (
        <>
          {plus?<OnReturn/>:records.length > 0 && (
            <button className={s.restore} onClick={() => screen("journal")}>
              <ClipboardList size={17} />
              {t("지난번 결정과 이번 주 결과 비교하기", "Compare your last decision with new results")}{" "}
              <ChevronRight size={17} />
            </button>
          )}
          <Story home />
          <div className={s.shortcuts}>
            <button onClick={() => input("paste")}>{t("매체 표 붙여넣기", "Paste channel totals")}</button>
            <button onClick={() => input("manual")}>{t("합계 숫자만 있어요", "Use totals only")}</button>
            <button onClick={() => input("funnel")}>{t("비용 없이 전환율 비교", "Compare without spend")}</button>
            <Link href={href("/blog")}>{t("글에서 시작하기", "Start with a post")}</Link>
          </div>
          {reading}
        </>
      )}
    </div>
  );
}
