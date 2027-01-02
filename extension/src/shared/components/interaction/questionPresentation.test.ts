import { readFileSync } from "fs";
import { resolve } from "path";

const component = readFileSync(resolve(__dirname, "Question.tsx"), "utf8");
const styles = readFileSync(resolve(__dirname, "Question.scss"), "utf8");
const inputWithSend = readFileSync(
  resolve(__dirname, "../ui/InputWithSend.tsx"),
  "utf8",
);
const formMixin = readFileSync(
  resolve(__dirname, "../../../styles/mixins/form.scss"),
  "utf8",
);

const stripComments = (scss: string): string =>
  scss.replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");

describe("free-text question composition", () => {
  it("keeps the prompt visible while the response editor is open", () => {
    // The intervention question stays in view the whole time you write - it
    // must never collapse away once the input opens.
    expect(component).not.toContain('["input-shown"]: getShowInput()');
    expect(component).not.toContain('class="question-prompt-slot"');
    expect(styles).not.toMatch(/grid-template-rows:\s*0fr/);
  });

  it("keeps the prompt as the editor's accessible label", () => {
    expect(component).toContain(
      'role={hasChips || getShowInput() ? undefined : "button"}',
    );
    expect(component).toContain('aria-labelledby="minded-6622-question"');
    expect(inputWithSend).toContain('"aria-labelledby"?: string;');
    expect(inputWithSend).toContain(
      'aria-labelledby={props["aria-labelledby"]}',
    );
  });

  it("writes on one centred line that grows with the words", () => {
    expect(component).toContain('placeholder="write here…"');
    expect(component).toContain("isSubmitReady={isAnswerReady}");
    expect(inputWithSend).toContain("rows={1}");
    expect(inputWithSend).toContain("scrollHeight");
    // Set on the field itself: every textarea inherits its font.
    expect(styles).toMatch(
      /#minded-6622-inp\s*\{[^{}]*font-family:\s*var\(--font-display\);/,
    );
    expect(styles).toMatch(/textarea\s*\{[^{}]*text-align:\s*center;/);
    expect(styles).toMatch(/textarea\s*\{[^{}]*background:\s*transparent;/);
  });

  // "https://" stood there waiting, and a tap put the caret in its middle.
  it("starts empty, also for a website", () => {
    expect(inputWithSend).not.toContain("https://");
    expect(
      readFileSync(
        resolve(__dirname, "alternatives/SetAlternative.tsx"),
        "utf8",
      ),
    ).toContain('placeholder={IS_WEB_EXT ? "example.com" : "its name…"}');
  });

  it("keeps the words centred while the confirmation mark comes and goes", () => {
    // Equal columns either side; the mark eases in on its own.
    expect(styles).toMatch(
      /grid-template-columns:\s*var\(--field-side\) minmax\(0, 1fr\) var\(--field-side\);/,
    );
    expect(styles).toMatch(
      /\.send-button\.is-ready\s*\{[\s\S]*visibility:\s*visible;[\s\S]*translateY\(50%\) scale\(1\);/,
    );
    expect(styles).toMatch(
      /@media \(prefers-reduced-motion: reduce\)[\s\S]*#minded-6622-inp::after,[\s\S]*transition:\s*none;/,
    );
  });

  it("holds the field's room, so nothing moves when it opens", () => {
    expect(styles).toMatch(/\.question-body\s*\{[^{}]*min-height:/);
    // Choices trade places with the field instead of standing above its room.
    expect(component).toMatch(
      /class="question-body">\s*<Show when=\{hasChips\}>\s*<div\s*class="question-chips"/,
    );
    expect(styles).toMatch(/&\.is-exiting\s*\{[^{}]*visibility:\s*hidden;/);
  });

  it("keeps the question's measure a cap, never a fixed width", () => {
    // A fixed `width: 540px` renders the same as this, but it also becomes the
    // block's min-content size - which drags every ancestor that sizes itself
    // to its content out to 540px, leaving a percentage `max-width` as the only
    // thing holding the surface on screen. That clamp did not hold on iOS: the
    // question and its field ran off both edges of the daily-questions column.
    // Chromium renders both forms identically, so nothing but this catches a
    // regression here. Declarations only (the note above the rule quotes the
    // old form), and a lookbehind so the cap itself doesn't match.
    expect(stripComments(styles)).not.toMatch(/(?<!-)width:\s*540px/);
    expect(styles).toMatch(
      /#minded-6622-inp\s*\{[\s\S]*width:\s*100%;[\s\S]*max-width:\s*540px;/,
    );
    expect(styles).toMatch(
      /\.question-chips\s*\{[\s\S]*width:\s*100%;[\s\S]*max-width:\s*540px;/,
    );
    // The shared field mixin must not carry a measure of its own either - its
    // other consumers are flex rows that fill the width they are given.
    expect(stripComments(formMixin)).not.toMatch(/width:\s*540px/);
  });
});
