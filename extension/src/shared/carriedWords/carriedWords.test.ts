import { readFileSync } from "fs";
import { resolve } from "path";
import { areLinesAlike, carryWords } from "./carriedWords";

const readSource = (path: string): string =>
  readFileSync(resolve(process.cwd(), "src", path), "utf8");

describe("carried words", () => {
  const setDocument = (value: unknown) =>
    Object.defineProperty(globalThis, "document", {
      configurable: true,
      value,
    });
  afterEach(() => setDocument(undefined));

  it("knows the same lines in another size", () => {
    expect(areLinesAlike([180, 120], [270, 181])).toBe(true);
  });

  it("does not take other line breaks for the same words", () => {
    expect(areLinesAlike([180, 120], [300])).toBe(false);
    expect(areLinesAlike([180, 120], [180, 60])).toBe(false);
    expect(areLinesAlike([180], [])).toBe(false);
  });

  it("leaves the page to its fade where nothing can be carried", () => {
    const turn = jest.fn();
    const startViewTransition = jest.fn();
    const whenRead = () => Promise.resolve();
    const page = {
      hidden: false,
      querySelector: () => null,
      querySelectorAll: () => [],
    };

    setDocument(page);
    expect(carryWords("/lookBack", turn, whenRead)).toBe(false);
    setDocument({ ...page, startViewTransition, hidden: true });
    expect(carryWords("/lookBack", turn, whenRead)).toBe(false);
    setDocument({ ...page, startViewTransition });
    expect(carryWords("/settings", turn, whenRead)).toBe(false);

    expect(turn).not.toHaveBeenCalled();
    expect(startViewTransition).not.toHaveBeenCalled();
  });

  it("marks the same words on the pages they stand on", () => {
    const look = readSource(
      "shared/components/dashboard/DashboardAnswerList.tsx",
    );
    const today = readSource("shared/components/dashboard/DashboardGroups.tsx");
    const opened = readSource(
      "shared/components/questionCategoryView/QuestionCategoryView.tsx",
    );
    const entry = readSource(
      "shared/components/questionCategoryView/AnswerEntry.tsx",
    );

    expect(look).toContain("data-carried={props.dashboardGroup.id}");
    expect(look).toContain("data-carried={answer.id}");
    expect(entry).toContain("data-carried={props.answer.id}");
    expect(today.match(/data-carried=\{`\$\{\w+\.id\}-read`\}/g)).toHaveLength(
      2,
    );
    expect(opened).toContain("data-carried={questionCategoryId}");
    expect(
      opened.match(/data-carried=\{`\$\{questionCategoryId\}-read`\}/g),
    ).toHaveLength(2);
  });

  it("stays out of the way of reduced motion", () => {
    const route = readSource("shared/RouteCmp.tsx");
    expect(route.indexOf("prefersReducedMotion()")).toBeLessThan(
      route.indexOf("carryWords("),
    );
  });
});
