// Keep the reading position in this document only. Hard reloads and direct
// article visits should not focus a button from a previous history entry.
let requested = null;
const positions = new Map();

export function practicePosition(button) {
  if (!button?.dataset.placement) return null;
  const top = button.getBoundingClientRect().top;
  return { placement: button.dataset.placement, top: Math.round(top) };
}

export function rememberPractice(slug, locale, position) {
  requested = null;
  let key = window.navigation?.currentEntry?.key;
  if (!position) {
    positions.delete(key || history.state?.blogPracticeKey);
    return;
  }
  if (!key) {
    key = crypto.randomUUID();
    history.replaceState({ ...history.state, blogPracticeKey: key }, "");
  }
  positions.set(key, { slug, locale, ...position });
  if (positions.size > 24) positions.delete(positions.keys().next().value);
}

export function requestPracticeReturn(arrival, locale) {
  if (arrival.practicePosition) requested = { ...arrival.practicePosition, slug: arrival.slug, locale };
}

export function restorePractice(slug, locale, formId) {
  return restorePracticeButtons(slug, locale, document.getElementById(formId)?.elements);
}

export function restorePracticeButtons(slug, locale, buttons) {
  const marker = requested ?? positions.get(window.navigation?.currentEntry?.key || history.state?.blogPracticeKey);
  if (!marker || marker.slug !== slug || marker.locale !== locale) return;
  const button = Array.from(buttons ?? []).find(el =>
    el.dataset.placement === marker.placement && el.getClientRects().length && !el.disabled);
  if (!button) return;
  const frame = requestAnimationFrame(() => {
    // Back to a fragment can focus its section before React restores the
    // launch point. Only refine that default focus, never a user's next control.
    const active = document.activeElement;
    const hashTarget = marker.placement === "article_inline" && location.hash === "#blog-practice" &&
      active?.id === "blog-practice" && active.contains(button);
    if (!button.isConnected || (active !== document.body && active !== button && !hashTarget)) return;
    if (requested === marker) rememberPractice(slug, locale, marker);
    const rect = button.getBoundingClientRect();
    const top = Math.max(72, Math.min(marker.top, window.innerHeight - rect.height - 16));
    button.focus({ preventScroll: true });
    window.scrollBy({ top: rect.top - top, behavior: "instant" });
  });
  return () => cancelAnimationFrame(frame);
}
