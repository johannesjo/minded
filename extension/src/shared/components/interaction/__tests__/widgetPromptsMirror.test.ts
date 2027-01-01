import { readFileSync } from "fs";
import { resolve } from "path";
import { NOTICE_CUES } from "@src/shared/components/interaction/notice/notice.const";
import { ACTION_ADVICES } from "@src/shared/data/actionAdvices";
import { QUESTIONS } from "@src/shared/data/questions";
import { formatQuestionText } from "@src/util/formatQuestionText";

/**
 * The home-screen widgets mirror three interaction pools natively - Android
 * in Kotlin (`WidgetPrompts.WAKING_PROMPTS`), iOS in Swift
 * (`WidgetPrompts.wakingPrompts`) - so their cards show real interaction content
 * and tapping lands on that exact NOTICE/ACTION_ADVICE/QUESTION line. Those
 * native lists are hand-maintained copies; this is the drift guard.
 *
 * Every line a widget can show MUST still exist verbatim in the TS source -
 * NOTICE cues and ACTION_ADVICE lines as-is, questions in their
 * `formatQuestionText` display form ("?" included) - otherwise the tap's string
 * match (`matchWidgetLine` in InteractionCommon, and the native allow-listing on
 * the way in) silently stops recognising it and the user lands on a random pick
 * instead of the line they tapped. And the two native pools must match each
 * other one-to-one *in order* - same order + same slot arithmetic = the same
 * line at the same moment on both platforms. Keeping it a test (rather than
 * build-time codegen) is the KISS mirror; extracting a generated shared source
 * is the upgrade path if a fourth consumer appears.
 */

// jest runs with cwd = extension/, so the sibling android/ tree is one up and
// ios/ is here.
const readSource = (relPath: string): string =>
  readFileSync(resolve(process.cwd(), relPath), "utf8");

/** The double-quoted string literals inside a Kotlin/Swift list block. */
const extractLines = (
  source: string,
  blockPattern: RegExp,
): ReadonlyArray<string> => {
  const block = source.match(blockPattern)?.[0] ?? "";
  return [
    ...block.replace(/\/\/[^\n]*/g, "").matchAll(/"((?:[^"\\]|\\.)*)"/g),
  ].map((m) => m[1].replace(/\\"/g, '"'));
};

describe("widget prompt mirrors stay in sync with the interaction pools", () => {
  const kotlinSource = readSource(
    "../android/app/src/main/java/com/minded/minded/widget/WidgetPrompts.kt",
  );
  // Grab each pool's list body, up to the closing bracket alone at the
  // property's indentation (string entries never contain that, unlike the `)`
  // in the `// … (notice.const.ts)` comments, which extractLines strips first).
  const kotlinLines = extractLines(
    kotlinSource,
    /val WAKING_PROMPTS[\s\S]*?\n {4}\)/,
  );
  const swiftLines = extractLines(
    readSource("ios/App/MindedWidget/WidgetPrompts.swift"),
    /let wakingPrompts[\s\S]*?\n {4}\]/,
  );

  const known = new Set<string>([
    ...NOTICE_CUES.map((c) => c.cue),
    ...ACTION_ADVICES.map((a) => a.txt),
    // Questions ride the widget in their displayed form (with the "?"), which is
    // also exactly what matchWidgetLine compares against.
    ...QUESTIONS.map((q) => formatQuestionText(q.t)),
  ]);

  it("extracts the widget pools (guards against a broken regex)", () => {
    expect(kotlinLines.length).toBeGreaterThan(8);
    expect(swiftLines.length).toBeGreaterThan(8);
  });

  it("every Android widget line exists verbatim in NOTICE_CUES, ACTION_ADVICES, or QUESTIONS", () => {
    const missing = kotlinLines.filter((line) => !known.has(line));
    expect(missing).toEqual([]);
  });

  it("the iOS pool matches the Android pool one-to-one, in order", () => {
    // Order matters: both platforms index the pool by the same 15-minute slot
    // count, so equal order is what makes the same moment show the same line.
    expect(swiftLines).toEqual(kotlinLines);
  });

  it("the two platforms step the rotation with identical arithmetic", () => {
    // Same order is only half of "the same line at the same moment" - the other
    // half is the slot arithmetic, and nothing checked it. iOS has no Swift
    // test target, so mutating `slotMinutes`, dropping the `+1` from
    // `dailyStride` (reinstating the very same-time-of-day lock that constant
    // exists to fix), or flipping the slot term's sign were all invisible to
    // the whole repo while this file reported the mirror intact.
    const swiftSource = readSource("ios/App/MindedWidget/WidgetPrompts.swift");
    const num = (source: string, pattern: RegExp): number =>
      Number(source.match(pattern)?.[1]);

    expect(num(kotlinSource, /SLOT_MINUTES\s*=\s*(\d+)/)).toBe(
      num(swiftSource, /slotMinutes\s*=\s*(\d+)/),
    );
    // Both derive slots-per-day the same way and add exactly one.
    expect(kotlinSource).toMatch(
      /SLOTS_PER_DAY\s*=\s*24\s*\*\s*60\s*\/\s*SLOT_MINUTES/,
    );
    expect(swiftSource).toMatch(
      /slotsPerDay\s*=\s*24\s*\*\s*60\s*\/\s*slotMinutes/,
    );
    expect(kotlinSource).toMatch(/DAILY_STRIDE\s*=\s*SLOTS_PER_DAY\s*\+\s*1/);
    expect(swiftSource).toMatch(/dailyStride\s*=\s*slotsPerDay\s*\+\s*1/);
    // And index the pool identically - same terms, same signs.
    expect(kotlinSource).toMatch(
      /epochDay\s*\*\s*DAILY_STRIDE\s*\+\s*slotOfDay/,
    );
    expect(swiftSource).toMatch(
      /epochDay\s*\*\s*Int64\(dailyStride\)\s*\+\s*Int64\(slotOfDay\)|epochDay\s*\*\s*dailyStride\s*\+\s*slotOfDay/,
    );
  });

  it("the length cap agrees everywhere and every line fits it in bytes", () => {
    // Kotlin's MAX_PROMPT_LENGTH is JVM-tested against the pool; iOS has no
    // Swift test target, and its forwarding cap (SceneDelegate.encodedWidgetLine)
    // is a literal that silently drops longer lines (the tap degrades to a
    // random pick). Pin all three here so raising the cap on one platform
    // can't strand the other. The iOS cap counts UTF-8 bytes, and a ’ is three
    // of them, so the lines are measured in bytes here too. (The encoder
    // percent-escapes it: what reaches the hash is still ASCII.)
    const kotlinCap = Number(
      kotlinSource.match(/MAX_PROMPT_LENGTH\s*=\s*(\d+)/)?.[1],
    );
    const iosForwardCap = Number(
      readSource("ios/App/App/SceneDelegate.swift").match(
        /line\.utf8\.count\s*<=\s*(\d+)/,
      )?.[1],
    );
    expect(kotlinCap).toBeGreaterThan(0);
    expect(iosForwardCap).toBe(kotlinCap);
    for (const line of kotlinLines) {
      expect(Buffer.byteLength(line, "utf8")).toBeLessThanOrEqual(kotlinCap);
      expect(line).toMatch(/^[\x20-\x7e’]+$/);
    }
  });
});
