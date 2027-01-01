import { readFileSync } from "fs";
import { resolve } from "path";

const readSource = (filename: string): string =>
  readFileSync(resolve(__dirname, "..", filename), "utf8");

const listComponent = readSource("AnswerListEditable.tsx");
const listStyles = readSource("AnswerListEditable.module.scss");
const entryComponent = readSource("AnswerEntry.tsx");
const pageComponent = readSource("QuestionCategoryView.tsx");
const entryStyles = readSource("AnswerEntry.module.scss");
const normalizedListComponent = listComponent.replace(/\s+/g, " ");
const normalizedEntryComponent = entryComponent.replace(/\s+/g, " ");

describe("reflection history journal presentation", () => {
  it("keeps reflections in one readable column", () => {
    expect(listStyles).toMatch(/\.AnswerListEditable\s*\{[\s\S]*?max-width:/);
    expect(listStyles).not.toContain("grid-template-columns");
  });

  it("shows a restrained empty-state invitation", () => {
    expect(listComponent).toContain(
      "props.answers.length === 0 && !getIsAddMode()",
    );
    expect(listComponent).toContain("Your reflections will gather here.");
    expect(listStyles).toContain(".emptyState");
  });

  it("reveals edit actions through the existing tap signal and keyboard focus", () => {
    expect(entryComponent).toContain(
      "[styles.isEditBarVisible]: getIsShowEditBar()",
    );
    expect(entryComponent).toContain("onFocusIn");
    expect(entryComponent).toContain("onFocusOut");
    expect(entryComponent).toContain('role="group"');
    expect(entryComponent).toContain(
      "tabindex={getIsEditMode() || props.isRemoved ? undefined : 0}",
    );
    expect(entryStyles).toContain(".AnswerEntry.isEditBarVisible &");
    expect(entryStyles).toContain(".AnswerEntry:focus-within &");
  });

  it("restores entry focus when editing is canceled or committed", () => {
    expect(entryComponent).toContain(
      "const entryDomId = `answer-entry-${props.answer.id}`;",
    );
    expect(entryComponent).toContain("id={entryDomId}");
    expect(normalizedEntryComponent).toContain(
      "entryEl.ownerDocument.getElementById(entryDomId)?.focus();",
    );
    expect(normalizedEntryComponent).toMatch(
      /const abortEdit = \(\) => \{[^}]*setIsEditMode\(false\);[^}]*restoreEntryFocus\(\);/,
    );
    expect(normalizedEntryComponent).toContain(
      "const shouldRestoreFocus = !nextTarget || entryEl.contains(nextTarget);",
    );
    expect(normalizedEntryComponent).toContain(
      "if (shouldRestoreFocus) restoreEntryFocus();",
    );
  });

  it("lands an edit once, however it ends", () => {
    // Enter, the check and leaving the field all arrive here, often in pairs.
    expect(normalizedEntryComponent).toMatch(
      /const commitEdit = \([^)]*\) => \{ if \(!getIsEditMode\(\)\) return;/,
    );
    expect(entryComponent).toContain("onBlur={commitEdit}");
    expect(entryComponent).toContain("commitEdit(val)");
  });

  it("keeps written line breaks, at rest and while editing", () => {
    // A plain <input> drops them, running the lines together on the next edit.
    expect(entryComponent).not.toContain("<input");
    expect(entryComponent).toContain("<InputWithSend");
    expect(entryStyles).toContain("white-space: pre-line");
  });

  it("holds the place of a removed reflection, with its undo in it", () => {
    expect(entryComponent).toContain("inert={props.isRemoved || undefined}");
    expect(normalizedListComponent).toContain(
      "isRemoved={props.removedIds.includes(answer.id)}",
    );
    // Never filtered out of the list: what follows would jump up.
    expect(pageComponent).not.toMatch(
      /removeAnswerI = [\s\S]{0,120}setAnswersForCategory/,
    );
  });

  it("stands the words in the sky, without a card around them", () => {
    expect(entryComponent).not.toContain('"card"');
    expect(entryStyles).toMatch(/\.answer\s*\{[\s\S]*?displayVoice/);
  });

  it("closes a newly-added reflection on Escape and returns focus to the Add action", () => {
    expect(entryComponent).toContain("onCancel?: () => void;");
    expect(normalizedEntryComponent).toMatch(
      /const abortEdit = \(\) => \{[^}]*props\.onCancel\?\.\(\)/,
    );
    expect(normalizedListComponent).toMatch(
      /const cancelAdd = \(\) => \{[^}]*setIsAddMode\(false\);[^}]*focus\(\)/,
    );
    expect(listComponent).toContain("onCancel={cancelAdd}");
  });
});
