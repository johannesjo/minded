/**
 * Words that stand on two pages are one thing: turning from one to the other,
 * they glide to their new place while everything around them fades. An element
 * says which words it holds with `data-carried` (an answer's id, a category's);
 * the browser's own view transition does the gliding (carriedWords.scss).
 */
const MARK = "data-carried";
const CLASS = "isCarryingWords";
/** The pages that show someone's own words; no other has any to take over. */
const WORD_PAGES = /^\/(?:$|lookBack$|questionCategory\/)/;
/** How far a line may be off, as a share of the widest, and be the same line. */
const SAME_LINE = 0.05;

const nextTask = () => new Promise((resolve) => setTimeout(resolve));

/** The marked words in sight, clear of the foot where pages fade out. */
const wordsInSight = (): Map<string, HTMLElement> => {
  const foot =
    document.querySelector("[data-bottom-bar]")?.getBoundingClientRect().top ??
    window.innerHeight;
  const words = new Map<string, HTMLElement>();
  document.querySelectorAll<HTMLElement>(`main [${MARK}]`).forEach((el) => {
    const { top, bottom, height } = el.getBoundingClientRect();
    if (height && top >= 0 && bottom <= foot)
      words.set(el.getAttribute(MARK) ?? "", el);
  });
  return words;
};

/** How wide each line is. */
const lineWidths = (el: HTMLElement): number[] => {
  const range = document.createRange();
  range.selectNodeContents(el);
  return [...range.getClientRects()].map(({ width }) => width).filter(Boolean);
};

/** Words broken into other lines would lie across themselves on the way. */
export const areLinesAlike = (a: number[], b: number[]): boolean => {
  const [widestA, widestB] = [Math.max(...a), Math.max(...b)];
  return (
    a.length === b.length &&
    a.every(
      (width, i) => Math.abs(width / widestA - b[i] / widestB) < SAME_LINE,
    )
  );
};

/** One thing on its way, no wider than its words: its width is what scales. */
const hold = (el: HTMLElement, name: string, lines: number[]) => {
  el.style.viewTransitionName = name;
  el.style.width = `${Math.ceil(Math.max(...lines))}px`;
};
const letGo = (el: HTMLElement) => {
  el.style.viewTransitionName = "";
  el.style.width = "";
};

/** What eases in by itself would do it a second time, inside the glide. */
const finishEntrances = () =>
  document.getAnimations().forEach((animation) => {
    const el = (animation.effect as KeyframeEffect | null)?.target;
    if (
      el?.closest("main, [data-bottom-bar]") &&
      animation.effect?.getComputedTiming().endTime !== Infinity
    )
      animation.finish();
  });

/**
 * Turn the page with the words in sight, if there are any. False when nothing
 * can be carried: the caller then fades from page to page as ever.
 * `whenRead` settles once the new page has read what it shows.
 */
export const carryWords = (
  path: string,
  turn: () => void,
  whenRead: () => Promise<unknown>,
): boolean => {
  if (
    !WORD_PAGES.test(path) ||
    !document.startViewTransition ||
    document.hidden
  )
    return false;
  const from = wordsInSight();
  if (!from.size) return false;

  const left = [...from].map(([key, el], i) => {
    const name = `carried-${i}`;
    const lines = lineWidths(el);
    hold(el, name, lines);
    return { el, key, name, lines };
  });
  const landed: HTMLElement[] = [];

  document.documentElement.classList.add(CLASS);
  const transition = document.startViewTransition(async () => {
    turn();
    await nextTask();
    await whenRead().catch(() => undefined);
    await nextTask();
    finishEntrances();
    left.forEach(({ el }) => letGo(el));
    const to = wordsInSight();
    left.forEach(({ key, name, lines }) => {
      const el = to.get(key);
      const landing = el ? lineWidths(el) : [];
      if (!el || !areLinesAlike(lines, landing)) return;
      hold(el, name, landing);
      landed.push(el);
    });
  });
  transition.ready.catch(() => undefined);
  void transition.finished
    .catch(() => undefined)
    .then(() => {
      document.documentElement.classList.remove(CLASS);
      landed.forEach(letGo);
    });
  return true;
};
