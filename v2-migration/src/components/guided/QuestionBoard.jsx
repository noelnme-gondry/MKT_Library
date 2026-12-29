"use client";
import { useEffect, useState, useRef } from "react";
import {
  ChevronDown,
  ArrowLeft,
  MessageSquarePlus,
  LockKeyhole,
  RefreshCw,
  Globe2,
  Search,
  CheckCircle2,
} from "lucide-react";
import { filters, questionLimit } from "@/lib/questionContract";
import { accountReadyListener, trackLoginCompleted, trackLoginStarted } from "@/lib/account/loginTelemetry";
import { accountRequest, refreshAccount } from "@/lib/account/accountClient";
import { useGuided } from "./context";
import s from "./Learning.module.css";
import d from "./Questions.module.css";

const endpoint = "/api/questions";
const initial = { title: "", body: "", isPublic: false };
const labels = (t) =>
  t(
    { all: "전체", mine: "내 질문", pending: "답변 대기", answered: "답변 완료" },
    { all: "All", mine: "Mine", pending: "Waiting", answered: "Answered" },
  );
const format = (v, locale) =>
  new Date(v).toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric" });
async function send(path, method, data) {
  const response = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: data ? JSON.stringify(data) : undefined,
  });
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

function Account({ board, reload }) {
  const { t, locale } = useGuided();
  const [error, fail] = useState(false);
  const [busy, working] = useState(false);
  const [password, allow] = useState(false);
  useEffect(() => {
    const onMessage = accountReadyListener(
      () => {
        refreshAccount().catch(() => {});
        reload();
      },
      { locale, source: "questions" },
    );
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [reload, locale]);
  async function login(e) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    working(true);
    fail(false);
    try {
      trackLoginStarted("password", { locale, source: "questions" });
      await accountRequest("password-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(fields),
      });
      trackLoginCompleted(e, { locale, source: "questions", method: "password" });
      await refreshAccount().catch(() => {});
      reload();
    } catch {
      fail(true);
    } finally {
      working(false);
    }
  }
  async function google() {
    const popup = window.open("about:blank", "qna-login", "width=480,height=660");
    try {
      if (!popup) throw Error();
      trackLoginStarted("google", { locale, source: "questions" });
      const result = await send("/api/account/login", "POST");
      popup.location.href = result.url;
    } catch {
      popup?.close();
      fail(true);
    }
  }
  return (
    <div className={d.auth}>
      {board.signedIn ? (
        <button
          className={s.link}
          onClick={async () => {
            try {
              await accountRequest("session", { method: "DELETE" });
              await refreshAccount().catch(() => {});
              reload();
            } catch {
              fail(true);
            }
          }}
        >
          {t("로그아웃", "Sign out")}
        </button>
      ) : (
        <details
          onToggle={(e) => {
            if (e.currentTarget.open)
              fetch("/api/account/session", { cache: "no-store" })
                .then((r) => r.json())
                .then((v) => allow(!!v.passwordLoginEnabled))
                .catch(() => fail(true));
          }}
        >
          <summary>{t("운영자 로그인", "Operator sign-in")}</summary>
          {password && (
            <form onSubmit={login} className={d.flex}>
              <label>
                {t("이메일", "Email")}
                <input type="email" name="email" autoComplete="username" required />
              </label>
              <label>
                {t("비밀번호", "Password")}
                <input type="password" name="password" autoComplete="current-password" required />
              </label>
              <button className={s.primary} disabled={busy}>
                {t("로그인", "Sign in")}
              </button>
            </form>
          )}
          {(!password || location.hostname !== "127.0.0.1") && (
            <button className={s.link} onClick={google}>
              {t("Google로 로그인", "Sign in with Google")}
            </button>
          )}
        </details>
      )}
      {error && (
        <p role="alert">
          {t(
            "로그인 상태를 변경하지 못했어요. 입력과 팝업 권한을 확인하세요.",
            "Check your credentials or popup permission.",
          )}
        </p>
      )}
    </div>
  );
}

export default function QuestionBoard() {
  const { t, locale } = useGuided();
  const [data, setData] = useState(null),
    [busy, working] = useState(false),
    [error, fail] = useState(""),
    [message, notify] = useState("");
  const [loading, wait] = useState(true),
    [query, setQuery] = useState({ filter: "all", page: 0, q: "" }),
    [term, search] = useState("");
  const [writing, write] = useState(false),
    [draft, edit] = useState(initial),
    [selected, select] = useState(""),
    [reply, answer] = useState(null);
  const [version, refresh] = useState(0);
  const question = useRef(null);
  const reload = () => refresh((v) => v + 1);
  const filterLabels = labels(t);
  const unavailable = t(
    "질문을 불러올 수 없어요. 잠시 후 다시 시도해 주세요.",
    "Could not load questions. Try again shortly.",
  );
  useEffect(() => {
    const controller = new AbortController();
    fetch(endpoint + "?" + new URLSearchParams(query), { cache: "no-store", signal: controller.signal })
      .then((r) => {
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((body) => {
        if (!controller.signal.aborted) {
          setData(body);
          fail("");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setData(null);
          fail(unavailable);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) wait(false);
      });
    return () => controller.abort();
  }, [query, version, unavailable]);
  function change(patch) {
    wait(true);
    select("");
    answer(null);
    notify("");
    setQuery({ ...query, page: 0, ...patch });
  }
  async function submit(method, body) {
    if (busy) return;
    working(true);
    fail("");
    notify("");
    try {
      const result = await send(endpoint, method, body);
      if (method === "POST") {
        write(false);
        edit(initial);
        search("");
        setQuery({ filter: "mine", page: 0, q: "" });
        select(result.id);
      } else if (method === "DELETE") {
        select("");
        setQuery({ ...query, page: 0 });
      } else if (query.filter === "pending") {
        setQuery({ filter: "answered", page: 0, q: "" });
        search("");
      }
      answer(null);
      notify(
        method === "POST"
          ? t("질문을 남겼어요. 내 질문에서 답변을 확인하세요.", "Posted. Check Mine for a reply.")
          : method === "PATCH"
            ? t("운영자 답변을 저장했어요.", "Answer saved.")
            : t("질문과 답변을 삭제했어요.", "Question and answer deleted."),
      );
      wait(true);
      reload();
    } catch (e) {
      fail(
        e.message === "409"
          ? t("글이 달라졌어요. 새로고침 후 다시 확인하세요.", "The post changed. Refresh and retry.")
          : e.message === "429"
            ? t(
                "잠시 후 다시 시도하세요. 10분 동안 5개까지 질문할 수 있어요.",
                "Try again later. Up to five questions per ten minutes.",
              )
            : t("저장하지 못했어요. 입력과 권한을 확인해 주세요.", "Could not save. Check the input and access."),
      );
    } finally {
      working(false);
    }
  }
  return (
    <div className={s.lab}>
      <div className={d.board}>
        <a className={s.link} href="#">
          <ArrowLeft size={16} />
          {t("이전 화면으로", "Back")}
        </a>
        <div className={d.heading}>
          <div>
            <h1>{t("분석 Q&A", "Analysis Q&A")}</h1>
            <p>
              {data?.admin
                ? t(
                    "운영자 화면입니다. 답변 대기에서 새 질문을 확인하세요.",
                    "Operator view. Check Waiting for new questions.",
                  )
                : t(
                    "광고 데이터를 보다가 막힌 부분을 남겨주세요. 운영자가 이곳에 답변해요.",
                    "Stuck on a result? Ask here for a reply from the operator.",
                  )}
            </p>
          </div>
          {data && (
            <button
              className={s.primary}
              aria-expanded={writing}
              onClick={() => {
                write(!writing);
                notify("");
                if (!writing) requestAnimationFrame(() => question.current?.focus());
              }}
            >
              <MessageSquarePlus size={17} />
              {writing ? t("작성 접기", "Hide form") : t("질문 남기기", "Ask a question")}
            </button>
          )}
        </div>
        {writing && data && (
          <form
            className={d.form}
            onSubmit={(e) => {
              e.preventDefault();
              submit("POST", draft);
            }}
          >
            <label>
              {t("제목", "Title")}
              <input
                ref={question}
                required
                minLength={2}
                maxLength={questionLimit.title}
                placeholder={t(
                  "예를 들어 클릭률이 올랐는데 왜 구매 단가도 오를까요?",
                  "Why did cost per order rise along with CTR?",
                )}
                value={draft.title}
                onChange={(e) => edit({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              {t("질문 내용", "Question")}
              <textarea
                required
                rows={5}
                minLength={2}
                maxLength={questionLimit.body}
                value={draft.body}
                onChange={(e) => edit({ ...draft, body: e.target.value })}
                placeholder={t(
                  "어떤 분석에서 어떤 숫자를 보고 고민하셨나요? 고객명, 연락처, 계정 ID 등은 빼주세요.",
                  "Which result do you need help with? Omit personal information and account IDs.",
                )}
              />
            </label>
            <label className={d.choice}>
              <input
                type="checkbox"
                checked={draft.isPublic}
                onChange={(e) => edit({ ...draft, isPublic: e.target.checked })}
              />
              {t("질문과 답변을 다른 방문자에게도 공개", "Make question and reply public")}
            </label>
            <small>
              {draft.isPublic
                ? t("누구나 제목, 질문, 답변을 읽을 수 있어요.", "Anyone can read the title, question and reply.")
                : t("작성자와 운영자만 볼 수 있어요.", "Visible only to you and the operator.")}{" "}
              {t(
                "작성한 글은 서버에 저장돼요. 분석 파일은 첨부되지 않아요.",
                "Your text is stored on the server. No report is attached.",
              )}
            </small>
            {!data.signedIn && (
              <small>
                {t(
                  "비회원은 이 브라우저의 쿠키로 180일간 내 글을 확인하고 삭제할 수 있어요. 쿠키를 지우면 비공개 글을 다시 열 수 없어요.",
                  "Guest access uses a 180-day browser cookie. Clearing cookies removes access to private posts.",
                )}
              </small>
            )}
            <div className={d.flex}>
              <button
                className={s.primary}
                disabled={busy || draft.body.trim().length < 2 || draft.title.trim().length < 2}
              >
                {draft.isPublic ? t("공개 질문 등록", "Post publicly") : t("비공개 질문 등록", "Post privately")}
              </button>
              <button className={s.link} type="button" onClick={() => write(false)}>
                {t("취소", "Cancel")}
              </button>
            </div>
          </form>
        )}
        <div className={d.nav}>
          <div className={d.filters}>
            {filters.map((key) => (
              <button key={key} aria-pressed={query.filter === key} onClick={() => change({ filter: key })}>
                {filterLabels[key]}
              </button>
            ))}
          </div>
          <form
            className={d.search}
            onSubmit={(e) => {
              e.preventDefault();
              change({ q: term.trim() });
            }}
          >
            <input
              type="search"
              maxLength={100}
              value={term}
              aria-label={t("질문과 답변 검색", "Search questions")}
              placeholder={t("질문과 답변 검색", "Search questions")}
              onChange={(e) => search(e.target.value)}
            />
            <button aria-label={t("검색", "Search")}>
              <Search size={17} />
            </button>
          </form>
          <button
            className={s.link}
            aria-label={t("새로고침", "Refresh")}
            onClick={() => {
              wait(true);
              reload();
            }}
          >
            <RefreshCw size={16} />
          </button>
        </div>
        {message && <p role="status">{message}</p>}
        {error && <p role="alert">{error}</p>}
        {loading ? (
          <p role="status">{t("불러오는 중…", "Loading…")}</p>
        ) : (
          data && (
            <>
              {!data.items.length && (
                <div className={d.empty}>
                  <h2>
                    {query.q
                      ? t("검색 결과가 없어요", "No results")
                      : query.filter === "pending"
                        ? t("대기 중인 질문이 없어요", "No unanswered questions")
                        : t("아직 표시할 질문이 없어요", "No questions yet")}
                  </h2>
                  <p>
                    {query.filter === "mine" && !data.signedIn
                      ? t("질문을 쓴 브라우저에서 확인해 주세요.", "Use the browser you posted from.")
                      : t(
                          "어떤 지표부터 봐야 할지, 결과를 어떻게 해석할지 물어보세요.",
                          "Ask which metric to check or how to read your results.",
                        )}
                  </p>
                </div>
              )}
              {data.items.map((item) => (
                <article className={d.post} key={item.id}>
                  <button
                    className={d.title}
                    aria-expanded={selected === item.id}
                    onClick={() => select(selected === item.id ? "" : item.id)}
                  >
                    <span data-answered={!!item.answer}>
                      {item.answer ? <CheckCircle2 size={15} /> : null}
                      {filterLabels[item.answer ? "answered" : "pending"]}
                    </span>
                    <strong>
                      {item.isPublic ? (
                        <Globe2 size={14} aria-label={t("공개", "Public")} />
                      ) : (
                        <LockKeyhole size={14} aria-label={t("비공개", "Private")} />
                      )}{" "}
                      {item.title}
                    </strong>
                    <small>{format(item.createdAt, locale)}</small>
                    <ChevronDown size={17} />
                  </button>
                  {selected === item.id && (
                    <div className={d.body}>
                      <p>{item.body}</p>
                      {item.answer && (
                        <div className={d.answer}>
                          <b>
                            {t("운영자 답변", "Operator reply")} · {format(item.answeredAt, locale)}
                          </b>
                          <p>{item.answer}</p>
                        </div>
                      )}
                      {data.admin && reply?.id === item.id && (
                        <form
                          className={d.form}
                          onSubmit={(e) => {
                            e.preventDefault();
                            submit("PATCH", reply);
                          }}
                        >
                          <label>
                            {t("운영자 답변", "Operator reply")}
                            <textarea
                              required
                              rows={5}
                              maxLength={questionLimit.answer}
                              value={reply.answer}
                              onChange={(e) => answer({ ...reply, answer: e.target.value })}
                            />
                          </label>
                          <div className={d.flex}>
                            <button className={s.primary} disabled={busy || !reply.answer.trim()}>
                              {t("답변 저장", "Save reply")}
                            </button>
                            <button className={s.link} type="button" onClick={() => answer(null)}>
                              {t("취소", "Cancel")}
                            </button>
                          </div>
                        </form>
                      )}
                      <div className={d.flex}>
                        {data.admin && reply?.id !== item.id && (
                          <button
                            className={s.link}
                            onClick={() => answer({ id: item.id, answer: item.answer || "", version: item.version })}
                          >
                            {item.answer ? t("답변 수정", "Edit reply") : t("답변 달기", "Reply")}
                          </button>
                        )}
                        {(item.mine || data.admin) && (
                          <button
                            disabled={busy}
                            className={s.link}
                            onClick={() => {
                              if (
                                window.confirm(
                                  t("질문과 답변을 모두 삭제할까요?", "Delete this question and its reply?"),
                                )
                              )
                                submit("DELETE", { id: item.id, version: item.version });
                            }}
                          >
                            {t("글 삭제", "Delete")}
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </article>
              ))}
              {(data.more || query.page > 0) && (
                <div className={d.flex}>
                  <button className={s.link} disabled={!query.page} onClick={() => change({ page: query.page - 1 })}>
                    {t("이전", "Previous")}
                  </button>
                  {query.page + 1}
                  <button className={s.link} disabled={!data.more} onClick={() => change({ page: query.page + 1 })}>
                    {t("다음", "Next")}
                  </button>
                </div>
              )}
              <Account
                key={String(data.signedIn)}
                board={data}
                reload={() => {
                  setData(null);
                  change({ filter: "all", q: "" });
                  search("");
                  write(false);
                  edit(initial);
                }}
              />
            </>
          )
        )}
      </div>
    </div>
  );
}
