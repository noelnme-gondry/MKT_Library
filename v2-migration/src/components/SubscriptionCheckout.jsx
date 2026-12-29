"use client";
import { NICEPAY_METHODS, nicepayMethodOptions } from "@/lib/subscription/nicepayMethods";
import PassRecoveryHelp from "./PassRecoveryHelp";
import ModalDialog from "./ds/ModalDialog";
import PaymentReviewCheckout from "./PaymentReviewCheckout";
import { loadPaymentSdk, loadNicepaySdk } from "@/lib/subscription/paymentSdk";
import AccountArchive from "./AccountArchive";
import { readPaymentReturn } from "@/lib/subscription/paymentReturnPath";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useGuided } from "./guided/context";
import { saveCheckoutSnapshot, restoreCheckoutSnapshot } from "@/lib/subscription/checkoutSnapshot";
import { SUBSCRIPTION } from "@/lib/subscription/entitlement";
import { refreshAccount } from "@/lib/account/accountClient";
import { useCallback, useEffect, useRef, useState } from "react";
import { useAppStore } from "@/store/useDataStore";
import { hasPaidAccess } from "@/lib/subscription/entitlement";
import { rememberPaymentAccess } from "@/lib/subscription/paymentClient";
import { trackProductEvent } from "@/lib/analytics";
import { trackPaymentEvent, paymentFailureEvent } from "@/lib/subscription/paymentAnalytics";
import { downloadFile } from "@/utils/download";
import { trackLoginCompleted } from "@/lib/account/loginTelemetry";

async function jsonRequest(path, body) {
  const response = await fetch(`/api/payments/${path}`, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) {
    if (response.status === 429) throw new Error("RATE_LIMITED");
    const data = await response.json().catch(() => ({}));
    throw new Error(["PAYMENT_PENDING", "LOGIN_REQUIRED", "LINK_PURCHASE_FIRST"].includes(data.error) ? data.error : "PAYMENT_UNAVAILABLE");
  }
  return response.json();
}
export default function SubscriptionCheckout({ locale = "ko" }) {
  const guided = useGuided();
  const en = locale === "en";
  const router = useRouter();
  const entitlement = useAppStore(state => state.entitlement);
  const paid = hasPaidAccess(entitlement) && !entitlement?.trial && !entitlement?.starter;
  const [renewing, setRenewing] = useState(false);
  const checkoutOpen = !paid || renewing;
  const [returnPath, setReturnPath] = useState(null);
  const reportHome = guided?.plus && returnPath === (en ? "/en/" : "/");
  const isReportReturn = reportHome && guided.state.pending?.exploration?.page === "brief";
  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => { if (active) setReturnPath(readPaymentReturn()); });
    return () => { active = false; };
  }, []);
  const [config, setConfig] = useState(null);
  const [checkoutAccount, setCheckoutAccount] = useState(null);
  const [busy, setBusy] = useState(false);
  const paying = useRef(false);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [message, setMessage] = useState("");
  const [needsStatusCheck, setNeedsStatusCheck] = useState(false);
  const [returnStatus, setReturnStatus] = useState(null);
  const [recoveryCode, setRecoveryCode] = useState("");
  const [restoreCode, setRestoreCode] = useState("");
  const [waitingOrder, setWaitingOrder] = useState(null);
  const [deposit, setDeposit] = useState(null);
  const [selectedMethod, setSelectedMethod] = useState("card");
  const availableMethods = NICEPAY_METHODS.filter(item => (config?.methods || ["card"]).includes(item.id));
  const paymentMethod = availableMethods.some(item => item.id === selectedMethod) ? selectedMethod : availableMethods[0]?.id;
  const widgets = useRef(null);
  const order = useRef(null);
  const confirming = useRef(false);
  const autoPrepared = useRef(false);
  const preparing = useRef(false);
  useEffect(() => { jsonRequest("config").then(setConfig).catch(() => setConfig({ enabled: false })); }, []);
  useEffect(() => {
    if (!config?.enabled) return;
    let active = true;
    jsonRequest("access").then(result => { if (active && result.status === "waiting_for_deposit") { setWaitingOrder(result.orderId); setDeposit(result.deposit || null); } }).catch(() => {});
    return () => { active = false; };
  }, [config?.enabled]);
  useEffect(() => {
    if (!config?.requiresAccount) return;
    let active = true;
    const refresh = async () => { try { const result = await refreshAccount(); if (active) setCheckoutAccount(result.account); } catch { if (active) setCheckoutAccount(null); } };
    const onMessage = event => { if (event.origin === location.origin && event.data?.type === "gop-account-ready") { trackLoginCompleted(event, { locale, source: "checkout" }); refresh(); } };
    refresh(); window.addEventListener("focus", refresh); window.addEventListener("message", onMessage);
    return () => { active = false; window.removeEventListener("focus", refresh); window.removeEventListener("message", onMessage); };
  }, [config?.requiresAccount, locale]);
  const confirm = useCallback(async () => {
    if (confirming.current) return;
    // Approval owns this visit, even after it removes the query string and before the store rerenders.
    autoPrepared.current = true;
    confirming.current = true; setBusy(true);
    try {
      const result = await jsonRequest("confirm", {});
      if (result.status === "waiting_for_deposit") {
        setWaitingOrder(result.orderId); setDeposit(result.deposit || null);
        window.history.replaceState(null, "", `${window.location.pathname}#purchase`);
        setReturnStatus(null);
        return;
      }
      rememberPaymentAccess(result.entitlement); setRecoveryCode(result.recoveryCode);
      setRenewing(false);
      trackPaymentEvent("purchase", { locale, mode: result.mode, transaction: result.transaction });
      setMessage(result.status === "scheduled" ? (en ? "Payment is recorded. Its purchased period has not started yet; an earlier cancelled period is not restored. Your records remain available." : "결제가 기록됐습니다. 구매한 이용기간이 아직 시작되지 않았으며, 앞서 취소한 기간이 다시 열리지는 않습니다. 기존 기록은 유지됩니다.") : result.entitlement?.account ? (en ? "Payment confirmed. Your report pass is active and linked to your account. Sign in to restore it on another device." : "결제를 확인했습니다. 이용권이 계정에 연결됐습니다. 다른 기기에서도 로그인해 복원할 수 있습니다.") : (en ? "Payment confirmed. Your report pass is active. Save your recovery code before leaving this page." : "결제를 확인했습니다. 보고서 이용권이 활성화되었습니다. 이 화면을 떠나기 전에 복원 코드를 보관해 주세요."));
      window.history.replaceState(null, "", `${window.location.pathname}#purchase`);
      setReturnStatus(null);
      trackProductEvent("payment_access_activated", { locale, source: "subscription_page", state: result.mode });
    } catch { trackPaymentEvent("payment_confirmation_failed", { locale, mode: undefined }); setMessage(en ? "Approval could not be confirmed. Retry confirmation; do not pay again. Contact us if this continues." : "승인 결과를 확인하지 못했습니다. 다시 결제하지 말고 승인 확인을 재시도해 주세요. 계속되면 고객센터로 문의해 주세요."); }
    finally { confirming.current = false; setBusy(false); }
  }, [en, locale]);
  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get("payment");
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      setReturnStatus(status);
      if (status === "confirm") confirm();
      if (["failed", "cancelled"].includes(status)) {
        trackPaymentEvent(status === "cancelled" ? "payment_cancelled" : "payment_failed", { locale });
        window.history.replaceState(null, "", `${window.location.pathname}#purchase`);
        setMessage(en ? "Payment was cancelled or did not complete. You can try again." : "결제가 취소되었거나 완료되지 않았습니다. 다시 시도할 수 있습니다.");
      }
    });
    return () => { active = false; };
  }, [confirm, en, locale]);
  const prepare = useCallback(async () => {
    if (preparing.current) return;
    preparing.current = true;
    setBusy(true); setMessage("");
    try {
      if (config.provider === "nicepay") {
        widgets.current = await loadNicepaySdk();
        setReady(true);
        return;
      }
      const TossPayments = await loadPaymentSdk();
      // UI preparation is not purchase intent and must not create an order.
      widgets.current = TossPayments(config.clientKey).widgets({ customerKey: crypto.randomUUID() });
      await widgets.current.setAmount({ currency: "KRW", value: config.product?.amount ?? SUBSCRIPTION.monthlyKrw });
      await widgets.current.renderPaymentMethods({ selector: "#toss-payment-methods", variantKey: "DEFAULT" });
      await widgets.current.renderAgreement({ selector: "#toss-payment-agreement", variantKey: "AGREEMENT" });
      setReady(true);
    } catch (error) { trackPaymentEvent("checkout_failed", { locale, mode: config?.mode }); setMessage(error.message === "RATE_LIMITED" ? (en ? "Too many requests. Wait one minute before trying again." : "요청이 많습니다. 1분 후 다시 시도해 주세요.") : (en ? "Checkout could not load. Please retry." : "결제 화면을 불러오지 못했습니다. 다시 시도해 주세요.")); }
    finally { preparing.current = false; setBusy(false); }
  }, [config, locale, en]);
  useEffect(() => {
    if (!config?.enabled || !checkoutOpen || waitingOrder || (config.requiresAccount && !checkoutAccount) || autoPrepared.current || new URLSearchParams(window.location.search).get("payment") === "confirm") return;
    autoPrepared.current = true;
    prepare();
  }, [config, checkoutOpen, prepare, checkoutAccount, waitingOrder]);
  const checkStatus = async () => {
    setBusy(true); setMessage(""); setNeedsStatusCheck(true);
    try {
      const result = await jsonRequest("access");
      if (result.entitlement?.offline) throw new Error("PAYMENT_UNVERIFIED");
      rememberPaymentAccess(result.entitlement || null);
      await refreshAccount();
      setNeedsStatusCheck(false);
      if (result.status === "waiting_for_deposit") {
        setWaitingOrder(result.orderId); setDeposit(result.deposit || null);
        setMessage(en ? "Your account is issued. Your new pass starts after the deposit is confirmed." : "입금 계좌가 발급됐습니다. 입금 확인 후 새 이용권이 시작됩니다.");
        return;
      }
      setMessage(result.entitlement
        ? (en ? "Your purchased pass is confirmed. Continue your work below." : "구매 이용권을 확인했습니다. 아래에서 작업을 이어가세요.")
        : (en ? "No active purchased pass was found. If your card was charged, contact support before paying again." : "활성화된 구매 이용권이 없습니다. 카드 승인 내역이 있다면 다시 결제하지 말고 고객센터로 문의해 주세요."));
    } catch {
      setMessage(en ? "Could not verify payment status. Retry this check; do not pay again." : "결제 상태를 확인하지 못했습니다. 다시 결제하지 말고 상태 확인을 재시도해 주세요.");
    } finally { setBusy(false); }
  };
  const pay = async () => {
    if (paying.current) return;
    paying.current = true;
    let handedOff = false;
    setBusy(true); setMessage("");
    trackPaymentEvent("checkout_requested", { locale, mode: config?.mode });
    try {
      await saveCheckoutSnapshot(Date.now(), isReportReturn ? guided.state.pending : null);
      order.current = await jsonRequest("order", {});
      if (order.current.provider && (order.current.provider !== (config.provider || "toss") || order.current.mode !== config.mode)) throw new Error("CHECKOUT_CHANGED");
      // Revalidate identity just before handing control to the payment provider.
      if (config?.requiresAccount) {
        if (order.current.accountId !== checkoutAccount?.id) throw new Error("ACCOUNT_CHANGED");
      }
      trackPaymentEvent("begin_checkout", { locale, mode: config?.mode, transaction: order.current });
      trackProductEvent("checkout_started", { locale, source: "subscription_page", state: config.mode });
      trackPaymentEvent("payment_submitted", { locale, mode: config?.mode });
      if (config.provider === "nicepay") {
        handedOff = true;
        widgets.current.requestPay({ clientId: config.clientKey, ...nicepayMethodOptions(paymentMethod), currency: "KRW",
          orderId: order.current.orderId, amount: order.current.amount,
          ...(order.current.buyerEmail ? { buyerEmail: order.current.buyerEmail } : {}),
          goodsName: "Growth Opt Playbook Pro 1 month", language: en ? "EN" : "KO",
          returnUrl: `${location.origin}/api/payments/nicepay/return?locale=${locale}`,
          fnError: () => {
            paying.current = false; setBusy(false);
            trackPaymentEvent("payment_failed", { locale, mode: config.mode });
            setNeedsStatusCheck(true);
            setMessage(en ? "The payment window closed. Check payment status before trying again." : "결제창이 닫혔습니다. 다시 결제하기 전에 결제 상태를 확인해 주세요.");
          },
        });
        return;
      }
      await widgets.current.requestPayment({ orderId: order.current.orderId, orderName: order.current.orderName, successUrl: `${location.origin}/api/payments/return?locale=${locale}`, failUrl: `${location.origin}/api/payments/failure?locale=${locale}` });
    } catch (error) { handedOff = false; trackPaymentEvent(paymentFailureEvent(error), { locale, mode: config?.mode }); setMessage(error.message === "CHECKOUT_CHANGED" ? (en ? "Checkout settings changed. Refresh this page before paying. No payment was submitted." : "결제 설정이 변경됐습니다. 페이지를 새로고침한 뒤 결제해 주세요. 결제는 요청하지 않았습니다.") : error.message === "LINK_PURCHASE_FIRST" ? (en ? "Link your existing purchased pass in My account before renewing so its remaining days are kept." : "남은 기간을 유지하려면 마이페이지에서 기존 구매 이용권을 계정에 연결한 뒤 연장해 주세요.") : ["LOGIN_REQUIRED", "ACCOUNT_CHANGED"].includes(error.message) ? (en ? "Your sign-in changed. Sign in again before paying; no new payment was submitted." : "로그인 상태가 바뀌었습니다. 다시 로그인한 뒤 결제해 주세요. 새 결제는 요청하지 않았습니다.") : error.message === "PAYMENT_PENDING" ? (en ? "An earlier payment is still pending. Check its status before starting another payment." : "처리 중인 이전 결제가 있습니다. 다시 결제하기 전에 기존 결제 상태를 확인해 주세요.") : error.message === "RATE_LIMITED" ? (en ? "Too many requests. Wait one minute before trying again." : "요청이 많습니다. 1분 후 다시 시도해 주세요.") : (en ? "Payment did not complete. Check browser storage and your payment method, then retry. Your current analysis remains open." : "결제가 완료되지 않았습니다. 브라우저 저장 공간과 결제수단을 확인하고 다시 시도해 주세요. 현재 분석은 그대로 열려 있습니다.")); }
    finally { if (!handedOff) { paying.current = false; setBusy(false); } }
  };
  const restore = async () => {
    setBusy(true);
    try { const result = await jsonRequest("access", { recoveryCode: restoreCode.trim() }); if (!result.entitlement) throw new Error("INVALID_CODE"); rememberPaymentAccess(result.entitlement); setRestoreCode(""); setMessage(en ? "Report pass restored. Project files stay on their original device; import a project backup to move them." : "이용권을 복원했습니다. 프로젝트 데이터는 원래 기기에 남아 있으므로 옮기려면 프로젝트 백업을 가져오세요."); }
    catch { setMessage(en ? "Could not restore this pass. Check the code, expiry date, and connection." : "이용권을 복원하지 못했습니다. 코드·만료일·연결 상태를 확인해 주세요."); }
    finally { setBusy(false); }
  };
  const saveRecovery = async () => {
    try {
      const code = recoveryCode || (await jsonRequest("access")).recoveryCode;
      if (!code) throw new Error("NO_RECOVERY_CODE");
      downloadFile(new Blob([`${en ? "Keep this code private. It restores your paid access, not project data." : "이 코드는 이용권을 복원합니다. 다른 사람에게 공유하지 마세요. 프로젝트 데이터는 별도로 백업하세요."}\n\n${code}`], { type: "text/plain;charset=utf-8" }), "growthopt-pass-recovery.txt");
    } catch { setMessage(en ? "Could not save the recovery code. Reconnect and try again." : "복원 코드를 보관하지 못했습니다. 연결 상태를 확인하고 다시 시도해 주세요."); }
  };
  return <div className="subscription-checkout">
    {isReportReturn && !paid && config?.enabled && <p>{en
      ? "Starting payment temporarily stores this Meta report and your draft in this browser. Reopen them here within 24 hours. CRM and change history files are excluded."
      : "결제를 실행하면 메타 리포트와 편집한 메모를 이 브라우저에 임시 보관합니다. 24시간 안에 이 탭에서 돌아올 수 있어요. CRM과 변경 이력 파일은 제외합니다."}</p>}
    {paid && !renewing && config?.enabled && !waitingOrder && <button type="button" className="btn primary" onClick={() => setRenewing(true)}>{en ? "Extend by 1 month" : "1개월 연장하기"}</button>}
    {renewing && <p>{en ? "One-time extension; no automatic renewal. Your remaining days are kept. By purchasing, you agree to the terms and refund policy below. Your analysis is temporarily saved in this browser before checkout; nothing is uploaded." : "남은 기간을 유지하는 1회 연장 결제이며 자동 갱신되지 않습니다. 구매 시 아래 이용약관과 환불정책에 동의합니다. 결제 전에 분석을 이 브라우저에 임시 보관하며 서버로 보내지 않습니다."}</p>}
    {paid ? <div className="checkout-access-card"><p role="status">{en ? "Your report pass is active until" : "보고서 이용권 사용 중 · 만료일"} {new Date(entitlement.expiresAt).toLocaleDateString(en ? "en-US" : "ko-KR")}</p>{(recoveryCode || entitlement?.payment) && <button type="button" className="btn" onClick={saveRecovery}>{en ? "Save pass recovery code" : "이용권 복원 코드 보관"}</button>}</div> : config?.enabled ? <><p>{en ? "One-time payment. No automatic renewal. By purchasing, you agree to the terms and refund policy below." : "자동 갱신 없는 1회 결제입니다. 구매 시 아래 이용약관과 환불정책에 동의합니다."}</p>{config.mode === "test" && <p>{en ? "Test checkout · no actual charge" : "테스트 결제 · 실제 청구되지 않음"}</p>}</> : <p>{config ? (en ? "Purchases are currently unavailable. You can keep analyzing or try a free sample report." : "지금은 구매할 수 없습니다. 분석을 계속하거나 무료 샘플 보고서를 확인하세요.") : (en ? "Checking checkout availability…" : "구매 가능 여부 확인 중…")} {config && <a href="#report-preview-title">{en ? "Free sample reports" : "무료 샘플 보고서"}</a>}</p>}
    {waitingOrder && <section role="status"><h3>{en ? "Waiting for your deposit" : "입금 확인을 기다리고 있습니다"}</h3><p>{en ? "This payment has not activated new Pro time yet. Do not pay again. Sign in after depositing and check the status below." : "이 결제로 추가될 Pro 기간은 아직 활성화되지 않았습니다. 다시 결제하지 마세요. 입금 후 로그인해 아래에서 상태를 확인해 주세요."}</p><p>{en ? "Order" : "주문번호"}: {waitingOrder}</p><button className="btn" disabled={busy} onClick={async () => { setBusy(true); try { const result = await jsonRequest("access"); if (result.entitlement && result.status !== "waiting_for_deposit") { rememberPaymentAccess(result.entitlement); setWaitingOrder(null); setRenewing(false); if (result.transaction) trackPaymentEvent("purchase", { locale, mode: result.mode, transaction: result.transaction }); } else setMessage(en ? "Deposit has not been confirmed. Keep your order number and contact support if needed." : "아직 입금 완료가 확인되지 않았습니다. 주문번호를 보관하고 필요하면 고객센터로 문의해 주세요."); } catch { setMessage(en ? "Status could not be checked. Please retry; do not pay again." : "상태를 확인하지 못했습니다. 다시 결제하지 말고 조회를 재시도해 주세요."); } finally { setBusy(false); } }}>{en ? "Check deposit status" : "입금 상태 확인"}</button></section>}
    <div className="checkout-widgets" hidden={config?.provider === "nicepay" || !config?.enabled || !checkoutOpen || Boolean(waitingOrder)}><div id="toss-payment-methods" /><div id="toss-payment-agreement" /></div>
    {config?.provider === "nicepay" && config.enabled && checkoutOpen && !waitingOrder && <fieldset className="checkout-methods" disabled={busy}><legend>{en ? "Payment method" : "결제수단"}</legend><div className="checkout-method-grid">{availableMethods.map(item => <label key={item.id} className={`checkout-method${paymentMethod === item.id ? " is-selected" : ""}`}><input type="radio" name="nicepay-method" value={item.id} checked={paymentMethod === item.id} onChange={() => setSelectedMethod(item.id)} /><span>{en ? item.en : item.ko}</span><span className="checkout-method-mark" aria-hidden="true">{paymentMethod === item.id ? "✓" : ""}</span></label>)}</div>{paymentMethod === "vbank" && <p>{en ? "Deposit within 24 hours. Your pass starts after payment is confirmed." : "24시간 안에 입금해 주세요. 입금 확인 후 이용권이 시작됩니다."}</p>}{paymentMethod === "naverpayCard" && <p>{en ? "Card payment only; Naver Pay points are not supported." : "네이버페이에 등록된 카드로 결제하며, 포인트는 사용할 수 없습니다."}</p>}{!paymentMethod && <p>{en ? "No payment methods are available." : "현재 사용 가능한 결제수단이 없습니다."}</p>}<p>{en ? "Continue in NICEPAY's secure checkout." : "나이스페이 결제창에서 결제를 진행합니다."}</p></fieldset>}
    {waitingOrder && deposit && <dl aria-label={en ? "Deposit details" : "입금 안내"}><dt>{en ? "Bank / account" : "입금 은행·계좌"}</dt><dd>{deposit.bank} {deposit.number}</dd><dt>{en ? "Account holder" : "예금주"}</dt><dd>{deposit.holder || (en ? "Check the payment window" : "결제창에서 확인")}</dd><dt>{en ? "Amount" : "입금 금액"}</dt><dd>{deposit.amount?.toLocaleString()} KRW</dd><dt>{en ? "Deposit deadline" : "입금 기한"}</dt><dd>{deposit.expiresAt || (en ? "Check the payment window" : "결제창에서 확인")}</dd></dl>}
    {checkoutAccount && checkoutOpen && <div className="checkout-account-summary"><strong>{en ? "Purchase account" : "이용권을 받을 계정"}</strong><span>{checkoutAccount.email}</span><small>{en ? "This email is sent to NICEPAY for the payment record. No CSV data is sent." : "결제 내역 확인을 위해 이 이메일을 나이스페이에 전달합니다. CSV는 전송하지 않습니다."}</small></div>}
    {checkoutOpen && config?.enabled && config?.requiresAccount && !checkoutAccount && <div className="checkout-signin"><p>{en ? "Sign in to link this purchase to your verified email. Marketing consent is not required." : "구매 이용권을 검증된 이메일에 연결하려면 로그인해 주세요. 마케팅 수신 동의는 필요하지 않습니다."}</p><AccountArchive locale={locale} profile /></div>}
    {checkoutOpen && !waitingOrder && !needsStatusCheck && config?.enabled && (!config.requiresAccount || checkoutAccount) && <button className="btn primary" type="button" disabled={busy || (config.provider === "nicepay" && !paymentMethod)} onClick={ready ? pay : prepare}>{busy ? (en ? "Processing…" : "처리 중…") : ready ? (en ? `Pay KRW ${SUBSCRIPTION.monthlyKrw.toLocaleString("en-US")}` : `${SUBSCRIPTION.monthlyKrw.toLocaleString("ko-KR")}원 결제하기`) : (en ? "Reload checkout" : "결제 화면 다시 불러오기")}</button>}
    {message && <p className="checkout-status" role="status">{message}</p>}
    {(checkoutAccount || needsStatusCheck) && <button type="button" className="btn" disabled={busy} onClick={checkStatus}>{en ? "Check payment status" : "결제 상태 확인"}</button>}
    {paid && <nav className="checkout-next-actions" aria-label={en ? "Continue with Pro" : "Pro로 작업 이어가기"}>{!returnPath && <Link className="btn primary" href={en ? "/en/start" : "/start"}>{en ? "Continue to your report" : "보고서 작업 이어가기"}</Link>}<Link className="btn" href={en ? "/en/weekly-review" : "/weekly-review"}>{en ? "Review decisions and next actions" : "결정과 다음 액션 검토"}</Link></nav>}
    {returnStatus === "confirm" && <button type="button" className="btn" disabled={busy} onClick={confirm}>{en ? "Retry approval check" : "승인 확인 재시도"}</button>}
    {returnPath && <button className="btn" disabled={busy} onClick={async () => {
      try {
        await restoreCheckoutSnapshot(Date.now(), pending => {
          if (!reportHome || guided.state.pending || guided.state.run) return;
          guided.update({screen:"input", tab:"file", pending});
        });
        router.push(returnPath);
      } catch { setMessage(en ? "Could not restore this project's temporary copy. Reopen the original project; your current work was not replaced." : "이 프로젝트의 임시본을 복원하지 못했습니다. 원래 프로젝트를 다시 열어 주세요. 현재 작업은 덮어쓰지 않았습니다."); }
    }}>{en ? "Return to your analysis" : "진행하던 분석으로 돌아가기"}</button>}
    {!config?.enabled && config?.reviewClientKey && <PaymentReviewCheckout clientKey={config.reviewClientKey} product={config.product} locale={locale} />}
    <section className="checkout-purchase-info"><h3>{en ? "Purchase details" : "구매·이용 안내"}</h3>
    <p>{en ? "Renewing adds one calendar month after your current expiry. After expiry, the month starts at payment approval. Pro stops at expiry; existing records remain readable and exportable." : "재구매하면 현재 만료일 뒤에 1개월이 추가됩니다. 이미 만료됐다면 결제 승인일부터 시작합니다. 만료 즉시 Pro 기능은 잠기지만 기존 기록은 계속 읽고 내보낼 수 있습니다."}</p>
    <p>{en ? "Paying first saves a temporary copy of this project's inputs and settings in this browser. Return to your analysis to restore it. Unrestored copies expire after 24 hours and are removed on the next cleanup. Nothing is uploaded." : "결제하기를 누르면 이 프로젝트의 입력·설정을 먼저 이 브라우저에 임시 보관합니다. 분석 복귀 버튼으로 복원할 수 있습니다. 미복원본은 24시간 뒤 다음 정리 때 삭제하며 서버로 보내지 않습니다."}</p>
    <p>{en ? "Sign in before purchasing. Your purchase is linked to that account and can be restored by signing in. Private recovery codes remain supported for older anonymous purchases." : "구매 시 로그인이 필요하며 이용권은 해당 계정에 연결됩니다. 같은 계정으로 로그인해 복원할 수 있습니다. 과거 익명 구매는 기존 복원 코드를 사용할 수 있습니다."}</p>
    </section>
    <button type="button" className="checkout-recovery-link" aria-haspopup="dialog" onClick={() => setRecoveryOpen(true)}>{en ? "Restore an existing purchase" : "이미 구매한 이용권 복원"} →</button>
    <ModalDialog open={recoveryOpen} onClose={() => setRecoveryOpen(false)} ariaLabel={en ? "Restore your pass" : "이용권 복원"} overlayClassName="tutorial-overlay" panelClassName="checkout-recovery-panel">
    <header><h2>{en ? "Restore an existing purchase" : "이미 구매한 이용권 복원"}</h2><button type="button" className="btn" onClick={() => setRecoveryOpen(false)}>{en ? "Close" : "닫기"}</button></header>
    <div className="purchase-project-transfer">
      <p>{en ? "Moving to another device? Restore your pass here, then import the backup exported from Projects on your original device. Your files and review history do not sync automatically." : "다른 기기로 옮기시나요? 여기서 이용권을 복원한 뒤, 원래 기기의 프로젝트 보관함에서 내보낸 백업을 가져오세요. 파일과 검토 이력은 자동 동기화되지 않습니다."}</p>
      <Link className="btn" href={en ? "/en/projects#project-backup" : "/projects#project-backup"}>{en ? "Import project backup" : "프로젝트 백업 가져오기"}</Link>
    </div>
    <section className="checkout-restore" aria-labelledby="checkout-restore-title"><h4 id="checkout-restore-title">{en ? "Restore a purchased pass on this device" : "구매한 이용권을 이 기기에서 복원"}</h4><div className="checkout-restore__form"><label className="wr-field">{en ? "Private recovery code" : "이용권 복원 코드"}<input type="password" autoComplete="off" maxLength={150} value={restoreCode} onChange={event => setRestoreCode(event.target.value)} /></label><button type="button" className="btn" disabled={busy || !restoreCode.trim()} onClick={restore}>{en ? "Restore access" : "이용권 복원"}</button></div></section>
    <PassRecoveryHelp locale={locale} />
    </ModalDialog>
  </div>;
}
