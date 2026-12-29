import { Marked } from "marked";

const createMarkdown = (checkedLabel, uncheckedLabel) => new Marked({
  gfm: true,
  breaks: false,
  renderer: {
    // Editorial checklists are read-only. The marker and formatted sentence
    // stay in the same list item, with no disabled form field or tab stop.
    checkbox({ checked }) {
      const label = checked ? checkedLabel : uncheckedLabel;
      const tick = checked ? '<path d="m4 8 3 3 5-6"/>' : "";
      return `<svg role="img" aria-label="${label}" data-task-status="${checked ? "checked" : "unchecked"}" width="1em" height="1em" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="1.5" y="1.5" width="13" height="13" rx="2"/>${tick}</svg> `;
    },
  },
  tokenizer: {
    del(src) {
      // 날짜·수치 범위의 물결표는 본문이다. 취소선은 ~~로 명시한다.
      if (src.startsWith("~") && !src.startsWith("~~")) {
        return { type: "text", raw: "~", text: "~" };
      }
      return false;
    },
  },
});

export const articleMarkdown = createMarkdown("완료", "미완료");
const english = createMarkdown("Checked", "Unchecked");
export const articleMarkdownFor = locale => locale === "en" ? english : articleMarkdown;
