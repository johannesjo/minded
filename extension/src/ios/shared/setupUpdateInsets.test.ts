import { SafeArea } from "capacitor-plugin-safe-area";
import { setupUpdateInsets } from "./setupUpdateInsets";

jest.mock("@capacitor/keyboard", () => ({
  Keyboard: { addListener: jest.fn() },
}));
jest.mock("capacitor-plugin-safe-area", () => ({
  SafeArea: { getSafeAreaInsets: jest.fn(), addListener: jest.fn() },
}));

describe("setupUpdateInsets", () => {
  const originalWindow = globalThis.window;
  afterEach(() => {
    globalThis.window = originalWindow;
  });

  it("announces insets once they are readable, so the resting sun can re-measure", async () => {
    globalThis.window = new EventTarget() as Window & typeof globalThis;
    (SafeArea.getSafeAreaInsets as jest.Mock).mockResolvedValue({
      insets: { top: 62, right: 0, bottom: 34, left: 0 },
    });
    const vars: Record<string, string> = {};
    const appEl = {
      style: {
        setProperty: (key: string, value: string) => (vars[key] = value),
      },
    } as unknown as HTMLElement;
    const seenBottoms: string[] = [];
    window.addEventListener("androidSafeAreaChanged", () =>
      seenBottoms.push(vars["--safe-area-inset-bottom"]),
    );

    setupUpdateInsets(appEl);
    await Promise.resolve();
    const onChange = (SafeArea.addListener as jest.Mock).mock.calls[0][1];
    onChange({ insets: { top: 0, right: 62, bottom: 20, left: 62 } });

    expect(seenBottoms).toEqual(["34px", "20px"]);
  });
});
