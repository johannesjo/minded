import { QUESTIONS } from "@src/shared/data/questions";
import { formatQuestionText } from "@src/util/formatQuestionText";

// The closing "?" is added on display, but not to a text that already has one
// inside: a question in two parts has to bring its own.
it("shows every question with its closing mark", () => {
  const unfinished = QUESTIONS.map((q) => formatQuestionText(q.t)).filter(
    (text) => !/[?.!…)]$/.test(text),
  );
  expect(unfinished).toEqual([]);
});
