import { readFileSync } from "fs";
import { join } from "path";

// Source-text guards: "Put your phone down" runs on the dashboard, whose
// WebView only has the main activity's bridge. With lockScreen() on the overlay
// bridge alone the call threw, and the send-off screen never closed.
const ANDROID = join(
  __dirname,
  "../../../../../../android/app/src/main/java/com/minded/minded",
);
const overlay = readFileSync(join(__dirname, "GroundingOverlay.tsx"), "utf8");

describe("grounding lock wiring", () => {
  it("has lockScreen on the bridge the dashboard uses", () => {
    const bridge = readFileSync(
      join(ANDROID, "MainActivityJavaScriptInterface.kt"),
      "utf8",
    );
    expect(bridge).toMatch(/@JavascriptInterface\s+fun lockScreen\(\)/);
  });

  it("closes the send-off before asking for the lock", () => {
    expect(overlay).toMatch(
      /close\(\);\s*if \(IS_ANDROID\) androidInterface\.lockScreen\(\);/,
    );
  });
});
