"use client";
import { useEffect, useRef, useState } from "react";
import { FileUp, RefreshCw, Unplug, FolderSync } from "lucide-react";
import { readDiagnosisFile } from "@/lib/diagnosisImport";
import { parseAdTable } from "@/lib/adTable";
import { isGoogleReport, monitorSource } from "@/lib/monitorExploration";
import { CsvImportPolicyError, csvImportErrorMessage } from "@/lib/data-import/csvImportPolicy";
import { firstRead, pendingMeta } from "@/lib/metaFirst";
import { inspectMeta } from "@/lib/metaReport";
import { freeze, mismatch, scan, canTrack } from "@/lib/spendMonitor";
import { addDays } from "@/lib/budgetPlanner/plannerStats";
import { subscribeWatch } from "./MonitorEntry";

import { focusNotice, useLab } from "./labState";
import { useJourney } from "./LibraryPlus";
import s from "./Learning.module.css";
import d from "./Monitor.module.css";

export function scopeLabel(reason, t) {
  const causes = t(
    {
      objective: "성과 종류",
      metric: "성과 열",
      field: "집계 단위",
      attribution: "기여 설정",
      account: "계정 또는 광고 ID",
      currency: "통화",
      older: "기준 날짜",
      invalid: "일별 자료",
    },
    {
      objective: "objective",
      metric: "result field",
      field: "group level",
      attribution: "attribution",
      account: "account or ad IDs",
      currency: "currency",
      older: "date",
      invalid: "daily data",
    },
  );
  return causes[reason];
}

export function whyBlocked(reason, t) {
  return (
    t("기존 기준과 대조할 수 없어요. 다음 항목을 확인하세요. ", "Cannot match the previous review. Check the ") +
    scopeLabel(reason, t) +
    "."
  );
}

export function monitorIssue(source, t) {
  if (source?.grain === "weekly" && (source.ready || source.incompletePeriod)) {
    const gap = source.gaps[0];
    const range = addDays(source.end, -13) + " – " + source.end;
    return t(
      "주별 합계로는 3일 연속 초과를 확인할 수 없어요. " +
        (gap ? "빠진 주(" + gap + " – " + addDays(gap, 6) + ")도 포함하세요. " : "") +
        range + " 기간을 일별로 다시 받으세요.",
      "Weekly totals cannot show three consecutive days. " +
        (gap ? "Include the missing week (" + gap + " – " + addDays(gap, 6) + "). " : "") +
        "Export daily rows for " + range + ".",
    );
  }
  if (source?.ready && source.groupBy)
    return t("광고나 캠페인 이름이 빈 행을 확인하세요.", "Check for missing ad or campaign names.");
  return source?.reason || t(
    "같은 성과를 기준으로 일별 데이터가 최소 14일 필요해요.",
    "Use at least 14 days of daily data for one objective.",
  );
}

// A handle lives for this view only. Never persist permissions, file paths or raw CSV rows.
export function MonitorData({ report, demo, saved, rules, onRead, googleOpen = false, previewOnly = false }) {
  const { t, locale, board, show } = useLab();
  const track = useJourney();
  const input = useRef(),
    connectionButton = useRef(),
    live = useRef(),
    pendingRead = useRef(null),
    pendingPicker = useRef(null);
  const [linked, setLinked] = useState(false),
    [reading, setReading] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState(""),
    [alternative, setAlternative] = useState(null);
  function clearWarning() {
    setError("");
    setAlternative(null);
  }
  useEffect(() => subscribeWatch(clearWarning), []);
  function stop() {
    pendingRead.current = null;
    pendingPicker.current = null;
    live.current = null;
    setLinked(false);
    setReading(false);
    setMessage("");
  }
  async function read(file, handle = null, force = false) {
    // Polls yield to any in-flight read. A direct choice supersedes it, even
    // when the browser returns the same handle after a new connection.
    if (handle && (handle !== live.current?.handle || (!force && pendingRead.current))) return;
    const request = {};
    pendingRead.current = request;
    if (!handle || force) setReading(true);
    clearWarning();
    let origin = "unverified";
    try {
      const f = handle ? await handle.getFile() : file;
      if (pendingRead.current !== request) return;
      if (handle && !force && live.current?.version === f.lastModified + "-" + f.size) return;
      const parsed = await readDiagnosisFile(f, locale, parseAdTable);
      if (pendingRead.current !== request) return;
      const p = pendingMeta(parsed, f.name, t);
      if (isGoogleReport(p))
        throw Error(t("선택한 파일은 Google Ads 자료예요. 메타 광고 관리자의 일별 CSV를 선택하세요.",
          "The selected file is a Google Ads report. Choose a daily CSV from Meta Ads Manager."));
      const source = inspectMeta(parsed, p, t);
      origin = monitorSource(p, source);
      if (source && origin === "unverified" && source.accountKind !== "missing")
        throw Error(source.reason);
      const next = scan(firstRead(source), rules, { quick: true });
      if (googleOpen && !next) {
        throw Error(source ? monitorIssue(source,t) : t("메타 광고 관리자의 일별 CSV를 선택하세요.",
          "Choose a daily CSV from Meta Ads Manager."));
      }
      if (handle) {
        if (origin === "demo")
          throw Error(t("실습 파일은 연결할 수 없어요. 내 메타 CSV를 선택하세요.",
            "Sample files cannot be linked. Choose your own Meta CSV."));
        if (source && origin !== "upload")
          throw Error(t("연결하려면 계정 ID 열을 포함해 다시 받으세요.", "Export the Account ID column to link this file."));
        if (!next || !canTrack(next))
          throw Error(source?.reason || t("일별 원본 CSV와 광고 ID를 확인하세요.", "Check the daily CSV and ad IDs."));
        for (const ref of [saved, report && freeze(report)].filter(Boolean)) {
          const reason = mismatch(ref, next);
          if (reason) throw Error(whyBlocked(reason, t));
        }
        live.current.version = f.lastModified + "-" + f.size;
        setMessage(t("파일 확인", "Checked") + " · " + new Date().toLocaleTimeString(locale));
        setLinked(true);
      } else if (!source)
        throw Error(t("메타 광고 관리자에서 받은 CSV를 선택하세요.", "Select a CSV from Meta Ads Manager."));
      else if (report && !demo && !next) {
        // Validate before onRead replaces the current review, rules and decisions.
        if (source.readRows?.length) setAlternative(p);
        throw Error(monitorIssue(source, t));
      }
      track("monitor_file_read", handle ? "linked" : "manual", origin);
      onRead(p, next);
    } catch (e) {
      if (pendingRead.current !== request) return;
      if (handle) stop();
      track("monitor_file_failed", handle ? "linked" : "manual", origin);
      setError(
        (handle ? t("연결을 멈췄어요. 기존 분석은 유지돼요. ", "Link stopped. Previous review retained. ")
          : report && !demo ? t("새 CSV를 적용하지 않았어요. 아래 결과는 기존 파일 기준이에요. ",
            "New CSV not applied. Results below use the previous file. ") : "") +
          (e instanceof CsvImportPolicyError ? csvImportErrorMessage(e.code, locale) : e.message),
      );
    } finally {
      if (pendingRead.current === request) {
        pendingRead.current = null;
        setReading(false);
      }
    }
  }
  async function link() {
    const picker = {};
    pendingPicker.current = picker;
    try {
      const [handle] = await window.showOpenFilePicker({
        multiple: false,
        types: [{ description: "CSV", accept: { "text/csv": [".csv"] } }],
      });
      if (pendingPicker.current !== picker || !handle) return;
      live.current = { handle };
      await read(null, handle, true);
    } catch (e) {
      if (pendingPicker.current === picker && e.name !== "AbortError") {
        setAlternative(null);
        setError(
          t("파일 연결 권한을 확인하거나 CSV를 직접 열어주세요.", "Check file permission or open a CSV manually."),
        );
      }
    } finally {
      if (pendingPicker.current === picker) pendingPicker.current = null;
    }
  }
  useEffect(() => () => {
    pendingRead.current = null;
    pendingPicker.current = null;
    live.current = null;
  }, []);
  useEffect(() => {
    if (!linked || board) return;
    const tick = () => {
      if (document.visibilityState === "visible" && live.current) read(null, live.current.handle);
    };
    const timer = setInterval(tick, 60000);
    return () => clearInterval(timer);
  });
  return (
    <div className={d.files}>
      <div className={d.wrap}>
        <input
          ref={input}
          hidden
          aria-label={t("모니터 CSV", "Watch CSV")}
          type="file"
          accept=".csv,text/csv"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) {
              stop();
              read(file);
            }
          }}
        />
        <button className={s.outline} onClick={() => input.current.click()}>
          <FileUp size={16} />
          {googleOpen ? t("내 메타 CSV로 점검", "Check my Meta CSV")
            : demo || !report ? t("내 CSV로 점검", "Check my CSV") : t("최신 CSV 열기", "Open latest CSV")}
        </button>
        {!demo && !previewOnly &&
          typeof window !== "undefined" &&
          typeof window.showOpenFilePicker === "function" &&
          <>
            <button ref={connectionButton} className={s.link}
              onClick={linked ? () => read(null, live.current.handle, true) : link}>
              {linked ? <RefreshCw size={16} /> : <FolderSync size={16} />}
              {linked ? t("지금 확인", "Refresh") : t("CSV 연결", "Link CSV")}
            </button>
            {linked && (
              <button className={s.link} onClick={() => {
                stop();
                focusNotice(connectionButton.current);
              }}>
                <Unplug size={16} />
                {t("연결 끊기", "Disconnect")}
              </button>
            )}
          </>}
      </div>
      {reading ? (
        <small role="status">{report
          ? t("새 CSV를 확인 중이에요. 아래 결과는 이전 파일 기준이에요.", "Checking the new CSV. Results still reflect the previous file.")
          : t("CSV를 확인 중이에요.", "Checking the CSV.")}</small>
      ) : linked && (
        <small role="status">
          {message} · {t("이 화면이 보일 때 매분 변경 확인", "Checking for changes every minute while visible")}
        </small>
      )}
      {error && <p role="alert">{error}</p>}
      {alternative && (
        <button type="button" className={s.link} onClick={() => show({
          screen: "input", tab: "file", pending: alternative, watchDemo: null, watchBase: null, run: null, undo: null,
        })}>
          {t("새 파일로 전환해 가능한 분석 보기", "Switch to the new file for other analyses")}
        </button>
      )}
    </div>
  );
}
