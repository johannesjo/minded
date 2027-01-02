import { readFileSync } from "fs";
import { resolve } from "path";

describe("the overlay's own look on any website", () => {
  const sheet = readFileSync(resolve(__dirname, "content-script.scss"), "utf8");

  it("drops what the website sets for its own text, before its own rules", () => {
    const reset = sheet.indexOf("all: initial;");
    expect(reset).toBeGreaterThan(-1);
    expect(reset).toBeLessThan(sheet.indexOf("@import"));
    // Not part of `all`: a right-to-left site would put our "?" in front.
    expect(sheet).toContain("direction: ltr;");
  });

  it("still lets clicks beside the small sun through to the page", () => {
    // `all: initial` alone would make the root catch them.
    expect(sheet).toContain("pointer-events: inherit;");
  });

  it("keeps the small sun within reach of the Tab key", () => {
    const script = readFileSync(
      resolve(__dirname, "content-script.tsx"),
      "utf8",
    );
    // Either one on the host takes all of minded out of the tab order, or
    // puts an empty stop before it. A site's shortcuts only need it to read as
    // a field while one of ours is written in (#101).
    expect(script).not.toMatch(/hostEl\.setAttribute\("(tabindex|contented)/);
    expect(script).toContain('toggleAttribute("contenteditable", isTyping)');
  });
});
