import { setupKeyboardScrolling } from "./setupKeyboardScrolling";

class FakeElement extends EventTarget {}

describe("setupKeyboardScrolling", () => {
  const saved = { ...globalThis } as Record<string, unknown>;
  const fakes = [
    "window",
    "document",
    "HTMLElement",
    "HTMLInputElement",
    "HTMLTextAreaElement",
  ];
  afterEach(() => {
    jest.useRealTimers();
    for (const key of fakes) {
      (globalThis as Record<string, unknown>)[key] = saved[key];
    }
  });

  /** A focused field on a page whose height the test moves. */
  const setup = () => {
    jest.useFakeTimers();
    const field = Object.assign(new FakeElement(), {
      tagName: "DIV",
      isContentEditable: true,
      blur: jest.fn(),
    });
    const viewport = Object.assign(new EventTarget(), {
      height: 800,
      offsetTop: 0,
    });
    Object.assign(globalThis, {
      HTMLElement: FakeElement,
      HTMLInputElement: class {},
      HTMLTextAreaElement: class {},
      window: { visualViewport: viewport, innerHeight: 800 },
      document: Object.assign(new EventTarget(), {
        activeElement: field,
        body: { classList: { toggle: jest.fn() } },
      }),
    });
    setupKeyboardScrolling();
    const resize = (height: number) => {
      viewport.height = height;
      viewport.dispatchEvent(new Event("resize"));
    };
    return { field, resize };
  };

  it("leaves the field when an animated keyboard gives the height back bit by bit", () => {
    const { field, resize } = setup();
    for (let h = 800; h >= 500; h -= 20) resize(h);
    expect(field.blur).not.toHaveBeenCalled();
    for (let h = 500; h <= 800; h += 20) resize(h);
    expect(field.blur).toHaveBeenCalled();
  });

  it("stays in the field when the keyboard only changes its height a little", () => {
    const { field, resize } = setup();
    for (const h of [500, 540, 500, 545, 505]) resize(h);
    expect(field.blur).not.toHaveBeenCalled();
  });
});
