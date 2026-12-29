"use client";
import { useState } from "react";
import { ArrowRight, Copy } from "lucide-react";
import { copyGap, firstShot, titleIdeas, titleWidth } from "@/lib/messageDraft";
import { persistPlan, planBaseline } from "@/lib/planDraft";
import DraftStatus from "./DraftStatus";
import { scopedGroup } from "@/lib/weeklyLoop";
import { testSize } from "@/lib/messageEvidence";
import { number } from "./context";
import { rate } from "./labState";
import s from "./Learning.module.css";
import m from "./MessageReview.module.css";

function Experiment({ ctx, summary, draft, blocked, filmSignal, segment, saveChanges }) {
  const { g, t, pending, view } = ctx;
  const [lift, setLift] = useState(0.2);
  const [detail, setDetail] = useState(false);
  const [status, setStatus] = useState("");

  const practice =
    pending.sampleUpload &&
    ((pending.practice === "google" && g.rows[0]?.adId === "870001" && segment === t("휴대전화", "Mobile")) ||
      (pending.practice === "reel" && g.rows[0]?.adId === "91101" && segment === "Instagram Reels"));
  const w = ctx.recovery?.base?.week;
  const baseline = ctx.recovery
    ? w?.impressions > 0 && w.clicks != null
      ? w.clicks / w.impressions
      : null
    : scopedGroup(view, g, segment).b.ctr;
  const canSave = ctx.recovery ? !!ctx.recovery.base : view.source.currency && view.source.end && !g.partial;
  const size = testSize(baseline, lift);
  const save = () =>
    ctx.move("save", saveChanges({ brief: summary, draft, videoSignal: filmSignal, reviewSegment: segment }, "save"));
  const note =
    t("이번 시험", "Test") +
    " · " +
    g.name +
    "\n" +
    summary +
    "\n" +
    t(
      "같은 기간 기존 광고와 비교하고, 입찰·타깃·도착 페이지는 유지하세요.",
      "Compare against the original over the same dates. Hold bids, audience and destination fixed.",
    );
  return (
    <div className={m.finish}>
      <div className={m.controls}>
        {(practice || !pending.sampleUpload) && canSave && (
          <button className={s.primary} disabled={blocked} onClick={save}>
            {practice
              ? t("다음 주 예시 결과 보기", "See example results")
              : t("다음 주 비교 설정", "Plan next week’s review")}{" "}
            <ArrowRight size={16} />
          </button>
        )}
        <button
          className={pending.sampleUpload && !practice ? s.primary : s.outline}
          disabled={blocked}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(note);
              setStatus(t("복사했어요", "Copied"));
            } catch {
              setStatus(note);
            }
          }}
        >
          <Copy size={16} />
          {t("시험안 복사", "Copy test plan")}
        </button>
        {size && (
          <button className={s.link} aria-expanded={detail} onClick={() => setDetail(!detail)}>
            {t("이 차이를 검증하려면?", "Plan an A/B test")}
          </button>
        )}
      </div>
      {status && <p role="status">{status}</p>}
      {detail && size && (
        <div className={m.method}>
          <h4>{t("A/B 실험 설계 · 클릭률", "A/B design · CTR")}</h4>
          <label>
            {t("구분할 최소 상대 개선폭", "Minimum relative lift")}
            <select value={lift} onChange={(e) => setLift(Number(e.target.value))}>
              {[0.1, 0.2, 0.3, 0.5].map((n) => (
                <option key={n} value={n}>
                  {rate(n)}
                </option>
              ))}
            </select>
          </label>
          <strong>
            {rate(baseline)} → {rate(size.p2)} · {t("버전당 독립 관측 ", "Independent observations per arm ")}
            {number(size.n)}
            {t("건", "")}
          </strong>
          <p>
            {t(
              "같은 기간에 대상을 무작위로 반씩 나누는 양측 검정 기준이에요. 유의수준 5%, 검정력 80%를 가정했어요. 같은 사람에게 반복 노출되거나 플랫폼이 자동으로 배분하면 실제 필요한 표본은 달라져요. 일주일 뒤 비교는 중간 점검이에요.",
              "Two-sided test with equal random assignment, 5% significance and 80% power. Repeat impressions or automatic delivery break independence. The weekly check is descriptive.",
            )}
          </p>
        </div>
      )}
    </div>
  );
}

export default function CopyWorkshop({ ctx, query, film, explore = false }) {
  const { t, g, state, pending, view } = ctx;
  const google = !!query;
  const term = query?.term;
  const phrases = ctx.recovery ? [] : [...new Set(g.rows.flatMap((x) => x.copy || []))];
  const demo = pending.practice === "google" || pending.practice === "reel";
  const original = state.original ?? (phrases.length === 1 ? phrases[0] : "");
  const fact =
    state.fact ??
    (demo
      ? google
        ? t("15인치 노트북 수납 가능", "Fits a 15 inch laptop")
        : t("한 손으로 여는 뚜껑", "One-touch lid")
      : "");
  const product = state.product ?? (demo && !google ? t("도시락통", "Lunchbox") : "");
  const segment = ctx.recovery
    ? ctx.recovery.base?.week.segment || ""
    : state.query?.segment || (!view.source.google && !ctx.plan.split?.shifted && ctx.plan.split?.items[0]?.name) || "";
  const filmSignal = film?.kind === "hook" ? "hook" : film?.kind === "middle" ? "hold" : null;
  const saveChanges = (values, panel) =>
    persistPlan(
      ctx,
      values,
      ctx.recovery || {
        editor: true,
        network: google ? "google" : "meta",
        name: g.name,
        original,
        term,
        film: film?.kind,
        explore,
        base: state.autoDraft?.base || planBaseline(ctx, segment, filmSignal || ctx.plan.watch),
      },
      panel,
    );
  const patch = (values) => ctx.patch(saveChanges(values));
  const edit = (values) => patch({ ...values, dirtyPlan: true, brief: "", draft: null, confirmed: false });
  const gap = google ? copyGap(term, original) : [];
  const ideas = google ? titleIdeas(term, original, fact) : [];
  const video = film && ["hook", "middle", "click"].includes(film.kind);
  const shot = !google && firstShot(product, fact, t);
  const suggestion = google ? ideas[0] : shot?.line;
  const draft = state.draft ?? suggestion ?? "";
  const width = titleWidth(draft);
  const same = draft.trim().toLowerCase() === original.trim().toLowerCase();
  const changed =
    film?.kind === "middle"
      ? t("시연 구간", "Demonstration")
      : film?.kind === "hook"
        ? t("첫 3초", "Opening")
        : t("문구", "Copy");
  const summary =
    (google ? t("검색어 ‘" + term + "’ · 제목 ", "Search “" + term + "” · headline ") : changed + " · ") +
    original +
    " → " +
    draft +
    (video && film.kind !== "click" && shot ? " / " + shot.shot : "");
  const valid = original.trim() && fact.trim() && (google || product.trim());
  const needsDraft = valid && (!google || gap.length > 0);
  return (
    <div className={m.columns}>
      <div className={m.stack}>
        <h3>{google ? t("현재 광고", "Current ad") : t("제품과 현재 소재", "Product and creative")}</h3>
        {explore && (
          <p>
            {t(
              "지금은 문구를 비교해 볼 수만 있어요. 이 자료로 교체 필요성은 판단할 수 없어요.",
              "You can draft copy, but this report cannot justify replacement.",
            )}
          </p>
        )}
        {phrases.length > 1 && (
          <label>
            {t("보고서에서 문구 선택", "Choose recorded copy")}
            <select
              value={phrases.includes(original) ? original : ""}
              onChange={(e) => edit({ original: e.target.value })}
            >
              <option value="">{t("직접 입력", "Enter manually")}</option>
              {phrases.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
          </label>
        )}
        {!phrases.length && !ctx.recovery && (
          <p>
            {google
              ? t(
                  "광고 이름은 제목과 달라요. 구글 광고의 수정 화면에서 실제 제목 하나를 복사하세요.",
                  "Copy one headline from the ad editor. The ad name is not a headline.",
                )
              : t(
                  "광고 이름만으로 영상 내용은 알 수 없어요. 광고 미리보기에서 첫 문장이나 첫 장면을 적어주세요.",
                  "Enter the first line or scene from the ad preview, not its internal name.",
                )}
          </p>
        )}
        <div className={m.form}>
          <label>
            {google ? t("현재 제목", "Current headline") : t("기존 문구 또는 첫 장면", "Original copy or shot")}
            <input maxLength={120} value={original} onChange={(e) => edit({ original: e.target.value })} />
          </label>
          {!google && (
            <label>
              {t("상품명", "Product")}
              <input
                placeholder={t("예) 도시락통", "e.g. Lunchbox")}
                maxLength={45}
                value={product}
                onChange={(e) => edit({ product: e.target.value })}
              />
            </label>
          )}
          <label>
            {t("상품 페이지에서 확인한 조건 한 줄", "One verified product detail")}
            <input
              maxLength={85}
              placeholder={
                google
                  ? t("상품 설명에서 그대로 붙여넣기", "Paste a line from the page")
                  : t("직접 보여줄 수 있는 기능이나 사양", "A demonstrable feature")
              }
              value={fact}
              onChange={(e) => edit({ fact: e.target.value })}
            />
          </label>
        </div>
        <DraftStatus ctx={ctx} />
        {ctx.recovery && !ctx.recovery.base && (
          <small>
            {t(
              "비교할 날짜나 집계값이 없어 문구만 복원했어요. 비교하려면 원본을 다시 여세요.",
              "Copy restored. Reopen the report for a comparable baseline.",
            )}
          </small>
        )}
        {demo && <small>{t("실습용 상품 정보 · 직접 수정 가능", "Editable practice example")}</small>}
        {google && original.trim() && (
          <p>
            {gap.length
              ? t("현재 제목에 없는 표현", "Missing from this title") + " · " + gap.join(" / ")
              : t(
                  "이 제목에 검색어 표현이 이미 있어요. 같은 말을 반복하지 말고 실제로 노출된 조합과 도착 화면을 확인하세요.",
                  "All query words already appear here. Check delivered combinations and landing pages.",
                )}
          </p>
        )}
      </div>
      <div className={m.aside}>
        <h3>{google ? t("새 제목 후보", "Headline draft") : t("한 가지 바꿀 점", "One change to test")}</h3>
        {!valid && (
          <p>
            {t(
              "현재 광고와 상품 정보를 입력하면 초안을 만들어요.",
              "Enter current copy and a verified detail to draft a test.",
            )}
          </p>
        )}
        {valid && !needsDraft && (
          <p>{t("제목을 유지하고 도착 화면을 확인하세요.", "Keep this title and inspect the landing page.")}</p>
        )}
        {needsDraft && (
          <>
            {!google && !shot && (
              <p role="alert">
                {t(
                  "상품 설명에 제한 조건이 있어요. 시연할 수 있는 기능만 다시 적어주세요.",
                  "Check restrictions. Include only a demonstrable feature.",
                )}
              </p>
            )}
            {!google && shot && video && film.kind !== "click" && (
              <div className={m.scene}>
                <strong>
                  {film.kind === "hook"
                    ? t("0–3초 · 사용 장면으로 시작", "0–3 s · demonstrate first")
                    : t("첫 장면 유지 · 다음 컷에서 시연", "Keep the opener · show this next")}
                </strong>
                <p>{shot.shot}</p>
                <small>
                  {film.kind === "hook"
                    ? t(
                        "3초 이후의 영상과 소리, 광고 본문은 유지하세요. 기존 첫 컷이 같다면 다른 가설을 찾으세요.",
                        "Hold everything after 3 s, audio and body copy fixed. Skip if already shown.",
                      )
                    : t("도입부와 마지막 구매 안내는 유지하세요.", "Keep the opening and final call to action.")}
                </small>
              </div>
            )}
            {google && ideas.length > 1 && (
              <label>
                {t("상품 조건을 표현하는 방법", "Draft options")}
                <select
                  value={ideas.includes(draft) ? draft : ""}
                  onChange={(e) => patch({ draft: e.target.value, dirtyPlan: true, brief: "", confirmed: false })}
                >
                  <option value="" disabled>
                    {t("직접 수정", "Custom")}
                  </option>
                  {ideas.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            )}
            {google && !ideas.length && (
              <p>
                {t(
                  "상품 설명에서 빠진 검색어 조건을 확인할 수 없어요. 근거가 있는 제목만 적으세요.",
                  "No supported query detail. Enter a verified title only.",
                )}
              </p>
            )}
            <div className={m.preview}>
              <label>
                {google
                  ? t("시험할 제목", "Test headline")
                  : video && film.kind !== "click"
                    ? t("해당 컷에 넣을 자막", "On-screen caption")
                    : t("시험할 첫 문장", "Opening line")}
                <input
                  value={draft}
                  maxLength={100}
                  onChange={(e) => patch({ draft: e.target.value, dirtyPlan: true, brief: "", confirmed: false })}
                />
              </label>
              {google && (
                <small>
                  {t("한글 두 칸 기준 약 ", "Approx. ")}
                  {width}/30 · {t("등록 전 구글에서 확인하세요.", "Verify in Google Ads.")}
                </small>
              )}
              {google && width > 30 && <p role="alert">{t("30칸 안으로 줄여주세요.", "Shorten to 30 units.")}</p>}
              {same && <p role="alert">{t("원본과 같은 문구예요.", "Same as the original.")}</p>}
              {google && (
                <p>
                  {t(
                    "제목 한 개만 교체하세요. 실제 노출된 제목 조합은 미확인이에요.",
                    "Change just this headline. Hold bids and page fixed. The delivered combination is unknown.",
                  )}
                </p>
              )}
            </div>
            {!demo && (
              <label className={m.check}>
                <input
                  type="checkbox"
                  checked={!!state.confirmed}
                  onChange={(e) => patch({ confirmed: e.target.checked, brief: "" })}
                />
                {t(
                  "새 문구의 조건을 실제 상품과 도착 페이지에서 확인했어요",
                  "I verified these claims against the product and landing page",
                )}
              </label>
            )}
            <Experiment
              key={summary}
              draft={draft}
              filmSignal={filmSignal}
              segment={segment}
              saveChanges={saveChanges}
              ctx={ctx}
              summary={summary}
              blocked={
                !draft.trim() ||
                (!google && !shot) ||
                (!demo && !state.confirmed) ||
                same ||
                (google && width > 30) ||
                summary.length > 240
              }
            />
            {summary.length > 240 && (
              <small role="alert">
                {t(
                  "비교 메모가 240자를 넘어요. 원본이나 시험 문구를 줄여주세요.",
                  "Shorten the plan to 240 characters.",
                )}
              </small>
            )}
          </>
        )}
      </div>
    </div>
  );
}
