"use client";
import { useEffect, useState, useSyncExternalStore } from "react";
import { ArrowLeft, ArrowRight, NotebookPen } from "lucide-react";
import { draftSnapshot, subscribeDrafts, readDraft, removeDraft, clearExpired } from "@/lib/planDraft";
import { useLab, focusNotice, jump } from "./labState";
import { reviewMoney } from "./context";
import { SaveWeek } from "./WeekCheck";
import CopyWorkshop from "./CopyWorkshop";
import m from "./MessageReview.module.css";
import s from "./Learning.module.css";
import c from "./PlanDraft.module.css";

const networkName = (d) => (d.network === "google" ? "Google Ads" : "Meta Ads");
const target = (d) => d.term || d.name;
export function DraftShelf() {
  const { t, show } = useLab();
  const raw = useSyncExternalStore(subscribeDrafts, draftSnapshot, () => "[]");
  const [chosen, select] = useState("");
  const [deleting, ask] = useState("");
  const [problem, fail] = useState(false);
  useEffect(() => {
    clearExpired(raw);
  }, [raw]);
  const all = JSON.parse(raw).map(([key, value]) => readDraft(value, key));
  const drafts = all.filter((d) => d && !d.expired).sort((a, b) => b.updated - a.updated);
  const draft = drafts.find((d) => d.id === chosen) || drafts[0];
  const message = problem
    ? t(
        "다른 탭에서 바뀌었거나 삭제할 수 없어요. 새로고침 후 다시 확인하세요.",
        "The draft changed or cannot be removed. Refresh to check.",
      )
    : all.includes(null)
      ? t(
          "일부 임시본은 손상돼 열 수 없어요. 기존 기록을 유지했어요.",
          "Some drafts could not be read. Existing data was preserved.",
        )
      : "";
  if (!draft) return message ? <p role="alert">{message}</p> : null;
  const description = (d) =>
    [
      networkName(d),
      target(d),
      d.base?.week.segment,
      d.fields.weekDraft?.value || d.fields.draft || d.fields.fact || d.fields.product,
      d.base?.period.end,
    ]
      .filter(Boolean)
      .join(" · ");
  const open = () =>
    show({
      screen: "draft",
      resumeSource: draft,
      resumeEdit: { ...draft.fields, panel: draft.panel, autoDraft: draft },
      pending: null,
      undo: null,
      run: null,
    });
  return (
    <section className={c.shelf} aria-label={t("작성 중인 시행안", "Draft plans")}>
      <div className={c.identity}>
        <span>
          <NotebookPen size={16} />
          {t("작성 중인 시행안", "Draft plan")} ·{" "}
          {new Date(draft.updated).toLocaleString(t("ko-KR", "en-US"), {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })}
        </span>
        {drafts.length > 1 ? (
          <select
            aria-label={t("임시 저장한 시행안", "Select draft")}
            value={draft.id}
            onChange={(e) => {
              select(e.target.value);
              ask("");
              fail(false);
            }}
          >
            {drafts.map((d) => (
              <option key={d.id} value={d.id}>
                {description(d)}
              </option>
            ))}
          </select>
        ) : (
          <strong>
            {networkName(draft)} · {target(draft)}
          </strong>
        )}
      </div>
      <div className={c.actions}>
        {deleting === draft.revision ? (
          <>
            <button className={s.link} ref={focusNotice} onClick={() => ask("")}>
              {t("취소", "Cancel")}
            </button>
            <button
              className={s.outline}
              onClick={() => {
                fail(!removeDraft(draft));
                ask("");
              }}
            >
              {t("임시본 삭제 확인", "Confirm discard")}
            </button>
          </>
        ) : (
          <>
            <button className={s.primary} onClick={open}>
              {t("이어서 작성", "Continue editing")} <ArrowRight size={16} />
            </button>
            <button className={s.link} onClick={() => ask(draft.revision)}>
              {t("임시본 삭제", "Discard draft")}
            </button>
          </>
        )}
      </div>
      {message && <p role="alert">{message}</p>}
    </section>
  );
}

export function ResumePlan() {
  const { state: lab, t, update, show } = useLab();
  const { resumeSource: source, resumeEdit: state } = lab;
  const google = source.network === "google";
  const save = state.panel === "save";
  const patch = (values) => update({ resumeEdit: { ...state, ...values } });
  const move = (panel, more = {}) => {
    patch({ panel, ...more });
    jump("[data-review-heading]");
  };
  const ctx = {
    t,
    patch,
    move,
    state,
    recovery: source,
    pending: { sampleUpload: false },
    g: { name: source.name },
    fmt: (x) => reviewMoney(x, source.base?.currency),
  };
  const home = () => show({ screen: "home", resumeSource: null, resumeEdit: null });
  const back = save && source.editor;
  return (
    <section className={m.desk} data-resumed-editor="">
      <header className={m.top}>
        <button className={s.link} onClick={back ? () => move("write") : home}>
          <ArrowLeft size={16} />
          {back
            ? google
              ? t("제목 시험안", "Headline draft")
              : t("소재 시험안", "Creative draft")
            : t("처음으로", "Home")}
        </button>
        <span>
          {networkName(source)} · {source.base?.week.segment || source.name}
        </span>
      </header>
      <h2 data-review-heading="" tabIndex={-1} ref={focusNotice}>
        {save ? t("다음 주에 확인할 기준", "Your next comparison") : target(source)}
      </h2>
      {save ? (
        <SaveWeek ctx={ctx} defaultNote={state.brief || state.defaultNote} />
      ) : (
        <CopyWorkshop
          ctx={ctx}
          query={google ? { term: source.term } : null}
          film={!google ? { kind: source.film } : null}
          explore={source.explore}
        />
      )}
      <div className={m.footer}>
        <small>
          {t(
            "원본 CSV는 저장하지 않아요. 전체 분석을 보려면 파일을 다시 열어주세요.",
            "CSV files are not saved. Reopen the export for full analysis.",
          )}
        </small>
        {back && (
          <button className={s.link} onClick={home}>
            {t("처음으로", "Home")}
          </button>
        )}
      </div>
    </section>
  );
}
