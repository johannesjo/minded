import { moveFocusWithin } from "../moveFocusWithin";

describe("moveFocusWithin", () => {
  const globals = globalThis as unknown as Record<string, unknown>;
  const before = globals.getComputedStyle;
  let root: { activeElement: unknown; querySelectorAll: () => unknown[] };

  type Kind = { tabIndex?: number; off?: boolean; gone?: boolean };
  const stop = (name: string, kind: Kind = {}) => {
    const el = {
      name,
      tabIndex: kind.tabIndex ?? 0,
      matches: () => !!kind.off,
      getClientRects: () => (kind.gone ? [] : [{}]),
      visibility: "visible",
      focus: () => {
        root.activeElement = el;
      },
    };
    return el;
  };

  const walk = (els: unknown[], steps: number, isBackward = false) => {
    root = { activeElement: null, querySelectorAll: () => els };
    return Array.from({ length: steps }, () => {
      moveFocusWithin(root as unknown as ShadowRoot, isBackward);
      return (root.activeElement as { name: string } | null)?.name;
    });
  };

  beforeEach(() => {
    globals.getComputedStyle = (el: unknown) => el;
  });
  afterEach(() => {
    globals.getComputedStyle = before;
  });

  it("goes from one to the next and around, either way", () => {
    const els = [stop("question"), stop("sun"), stop("back")];
    expect(walk(els, 4)).toEqual(["question", "sun", "back", "question"]);
    expect(walk(els, 4, true)).toEqual(["back", "sun", "question", "back"]);
  });

  it("passes what can't be used right now", () => {
    const els = [
      stop("surface", { tabIndex: -1 }),
      stop("fading out", { off: true }),
      stop("sun"),
      stop("not laid out", { gone: true }),
      { ...stop("hidden"), visibility: "hidden" },
      stop("back"),
    ];
    expect(walk(els, 3)).toEqual(["sun", "back", "sun"]);
  });

  it("stays put when there is nothing to go to", () => {
    expect(walk([], 1)).toEqual([undefined]);
  });
});
