import { Answer, CustomQuestion } from "@src/dataInterface/syncData";
import { createSignal, JSX, Show } from "solid-js";
import styles from "@src/shared/components/questionCategoryView/AnswerEntry.module.scss";
import { Ico } from "@src/shared/components/ui/Ico";
import Btn from "@src/shared/components/ui/Btn";
import { InputWithSend } from "@src/shared/components/ui/InputWithSend";
import { QUESTIONS } from "@src/shared/data/questions";
import { formatQuestionText } from "@src/util/formatQuestionText";

const formatDay = (ts: number): string =>
  new Date(ts).toLocaleDateString(undefined, {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

export const AnswerEntry: (props: {
  answer: Answer;
  /** The user's own questions, for answers whose qid isn't in the static pool. */
  customQuestions?: CustomQuestion[];
  isInitialEditMode?: boolean;
  /** Taken out, but its place is held so it can be put back where it was. */
  isRemoved?: boolean;
  onEdit: (upd: Answer) => void;
  onBlur?: () => void;
  onCancel?: () => void;
  onRemove: () => void;
  onUndoRemove?: () => void;
}) => JSX.Element = (props) => {
  let entryEl: HTMLDivElement = undefined!;
  let undoEl: HTMLDivElement = undefined!;

  const [getIsEditMode, setIsEditMode] = createSignal<boolean>(
    props.isInitialEditMode || false,
  );
  const [getIsShowEditBar, setIsShowEditBar] = createSignal<boolean>(false);
  const entryDomId = `answer-entry-${props.answer.id}`;
  const question = props.answer.qid
    ? (QUESTIONS.find((q) => q.id === props.answer.qid) ??
      props.customQuestions?.find((cq) => cq.id === props.answer.qid))
    : null;

  // Editing puts a field where the words were. Once that field is removed, put
  // keyboard users back on the same entry instead of dropping focus to the
  // document body. Look it up by its stable answer id because an edit replaces
  // the answer object and can remount this component before the focus callback
  // runs. Defer one turn so the non-edit tabindex is mounted.
  const restoreEntryFocus = () => {
    setTimeout(() => {
      entryEl.ownerDocument.getElementById(entryDomId)?.focus();
    });
  };

  const abortEdit = () => {
    const isCanceledByParent = props.onCancel !== undefined;
    setIsEditMode(false);
    props.onCancel?.();
    if (!isCanceledByParent) restoreEntryFocus();
  };

  // The single way an edit lands, whichever comes first: Enter, the check, or
  // leaving the field. Whatever follows finds the edit already closed.
  const commitEdit = (val: string, nextTarget: Node | null = null) => {
    if (!getIsEditMode()) return;
    // Keep an intentional move outside the entry intact; every other path
    // would leave focus on a node that is about to unmount.
    const shouldRestoreFocus = !nextTarget || entryEl.contains(nextTarget);
    setIsEditMode(false);
    props.onBlur?.();
    if (val.trim().length > 0) {
      props.onEdit({ ...props.answer, val });
    }
    if (shouldRestoreFocus) restoreEntryFocus();
  };

  return (
    <div
      id={entryDomId}
      ref={(el) => {
        entryEl = el;
      }}
      classList={{
        [styles.AnswerEntry]: true,
        [styles.isEditBarVisible]: getIsShowEditBar(),
        [styles.isRemoved]: props.isRemoved,
      }}
      role="group"
      aria-label={`Reflection from ${formatDay(props.answer.ts)}`}
      tabindex={getIsEditMode() || props.isRemoved ? undefined : 0}
      onClick={() => setIsShowEditBar(true)}
      onFocusIn={() => setIsShowEditBar(true)}
      onFocusOut={(ev) => {
        const nextTarget = ev.relatedTarget as Node | null;
        if (!nextTarget || !ev.currentTarget.contains(nextTarget)) {
          setIsShowEditBar(false);
        }
      }}
    >
      <div class={styles.entry} inert={props.isRemoved || undefined}>
        {question && (
          <div class={styles.question}>{formatQuestionText(question.t)}</div>
        )}

        <Show
          when={getIsEditMode()}
          fallback={
            <div class={styles.answer}>
              <span data-carried={props.answer.id}>
                {props.answer.val.toString()}
              </span>
            </div>
          }
        >
          <div class={styles.editLine}>
            <InputWithSend
              isAutoFocus
              maxLength={500}
              value={props.answer.val.toString()}
              aria-label="Your reflection"
              placeholder="in your own words…"
              onSubmit={async (val) => commitEdit(val)}
              onBlur={commitEdit}
              onEscape={abortEdit}
            />
          </div>
        </Show>

        {/* Stays through an edit, so nothing below it moves. */}
        <div class={styles.footer}>
          <Show when={!getIsEditMode()}>
            <Btn
              variant="icon"
              plain
              class={styles.editAction}
              aria-label="Edit answer"
              onClick={() => setIsEditMode(true)}
            >
              <Ico name="edit" />
            </Btn>
          </Show>
          <span class={styles.createdAt}>{formatDay(props.answer.ts)}</span>
          <Show when={!getIsEditMode()}>
            <Btn
              variant="icon"
              plain
              class={styles.editAction}
              aria-label="Delete answer"
              onClick={() => {
                props.onRemove();
                setTimeout(() => undoEl?.querySelector("button")?.focus());
              }}
            >
              <Ico name="deleteForever" />
            </Btn>
          </Show>
        </div>
      </div>

      <Show when={props.isRemoved}>
        <div
          class={styles.removed}
          aria-live="polite"
          ref={(el) => {
            undoEl = el;
          }}
        >
          <span>Removed.</span>
          <Btn
            plain
            onClick={() => {
              props.onUndoRemove?.();
              restoreEntryFocus();
            }}
          >
            undo
          </Btn>
        </div>
      </Show>
    </div>
  );
};
