import { isTextEntry } from "../isTextEntry";

const el = (props: object) => props as unknown as EventTarget;

describe("isTextEntry", () => {
  it("is true for whatever brings up a keyboard", () => {
    expect(isTextEntry(el({ tagName: "TEXTAREA" }))).toBe(true);
    expect(isTextEntry(el({ tagName: "INPUT", type: "text" }))).toBe(true);
    expect(isTextEntry(el({ tagName: "INPUT", type: "url" }))).toBe(true);
    expect(isTextEntry(el({ tagName: "DIV", isContentEditable: true }))).toBe(
      true,
    );
  });
  it("is false for toggles, buttons, plain elements and the page itself", () => {
    expect(isTextEntry(el({ tagName: "INPUT", type: "checkbox" }))).toBe(false);
    expect(isTextEntry(el({ tagName: "BUTTON" }))).toBe(false);
    expect(isTextEntry(el({ tagName: "DIV", isContentEditable: false }))).toBe(
      false,
    );
    expect(isTextEntry(el({}))).toBe(false);
    expect(isTextEntry(null)).toBe(false);
  });
});
