import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import { afterEach, it, expect, vi } from "vitest";
import QuestionBoard from "./QuestionBoard";
import { GuidedContext } from "./context";

const click = (name) => fireEvent.click(screen.getByRole("button", { name }));
const posted = {
  id: "5cb2af4a-d16f-45e2-8685-20f39776385f",
  title: "CPA가 올랐어요",
  body: "어떤 지표부터 볼까요?",
  createdAt: "2026-01-01",
  isPublic: false,
  version: 1,
};
function mount(admin) {
  const items = admin ? [{ ...posted }] : [];
  const calls = [];
  vi.stubGlobal("fetch", async (url, options) => {
    const body = options?.body && JSON.parse(options.body);
    if (body) calls.push(body);
    if (options?.method === "POST") {
      items.push({ ...posted, ...body, mine: true });
      return Response.json({ id: posted.id });
    }
    if (options?.method === "PATCH") {
      Object.assign(items[0], { answer: body.answer, version: 2, answeredAt: "2026-01-02" });
      return Response.json({ ok: true });
    }
    return Response.json({ admin, signedIn: admin, items, more: false });
  });
  render(
    <GuidedContext.Provider
      value={{
        t: (k) => k,
        locale: "ko",
        state: { pending: { basename: "personal.csv", parsed: { records: [["1234"]] } } },
      }}
    >
      <QuestionBoard />
    </GuidedContext.Provider>,
  );
  return calls;
}
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
it("defaults to a private post and sends only typed text, with no attached analysis", async () => {
  const calls = mount(false);
  await screen.findByText("질문 남기기");
  click("질문 남기기");
  fireEvent.change(screen.getByLabelText("제목"), { target: { value: posted.title } });
  fireEvent.change(screen.getByLabelText("질문 내용"), { target: { value: posted.body } });
  click("비공개 질문 등록");
  await screen.findByText(posted.body,{selector:"p"});
  expect(calls).toEqual([{ title: posted.title, body: posted.body, isPublic: false }]);
  expect(screen.queryByText("답변 달기")).toBeNull();
  expect(screen.getByText("글 삭제")).toBeTruthy();
});
it("offers a reply editor only to the operator and includes the revision", async () => {
  const calls = mount(true);
  await screen.findByText(posted.title);
  click(/CPA가 올랐어요/);
  click("답변 달기");
  const text = "광고별 클릭률을 먼저 확인하세요.";
  fireEvent.change(screen.getByLabelText("운영자 답변"), { target: { value: text } });
  click("답변 저장");
  await waitFor(() => expect(screen.getByText(text,{selector:"p"})).toBeTruthy());
  expect(calls).toEqual([{ id: posted.id, version: 1, answer: text }]);
  expect(screen.getByText("답변 수정")).toBeTruthy();
});
