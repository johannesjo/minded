import type { JSX } from "solid-js";
import { prefersReducedMotion } from "@src/util/prefersReducedMotion";
import { getSunRect } from "@src/shared/components/interaction/sun/sunOnScreen";

/** One word (or line, or dot) on its way from where it stood into the sun. */
export interface GivenPiece {
  /** Absent for a rating's dot. */
  text?: string;
  style: JSX.CSSProperties;
}

export interface Given {
  pieces: GivenPiece[];
  light: JSX.CSSProperties;
}

/** When the sun has the words (GivenToSun.scss): what follows waits for it. */
export const GIVEN_ARRIVES_MS = 1550;

/** Copied onto the travelling word, so it leaves looking as it stood. */
const TYPE_PROPS = [
  "color",
  "font-family",
  "font-size",
  "font-weight",
  "letter-spacing",
  "line-height",
  "padding",
  "text-transform",
] as const;

/**
 * What the person just said, as it stands on the screen: the line they wrote,
 * else the words they chose, else the one they tapped. A button that only moves
 * things along ("continue") is chrome, and gives nothing.
 */
export const findGivenEls = (content: Element): HTMLElement[] => {
  const all = (selector: string): HTMLElement[] =>
    Array.from(content.querySelectorAll<HTMLElement>(selector));
  const lines = all("textarea").filter(
    (el) =>
      (el as HTMLTextAreaElement).value.trim() &&
      getComputedStyle(el).visibility !== "hidden",
  );
  if (lines.length) return lines;
  const chosen = all(".isSelected");
  if (chosen.length) return chosen;
  return all(
    "button:is(.isVoice, .isPlain):is(:focus, :hover), .ratingButton:is(:focus, :hover) .ratingDot",
  ).slice(0, 1);
};

/** Small enough to go in: a written line is wider than the sun. */
export const scaleInto = (width: number, sunWidth: number): number =>
  Math.min(0.55, Math.max(0.2, (sunWidth * 0.8) / width));

/**
 * Lift what was said out of the pause's words (`content`), to be carried into
 * the sun while the rest fades. Undefined when nothing was said in words, when
 * there is no sun to take it, or when motion is unwelcome.
 */
export const takeGiven = (content: Element | undefined): Given | undefined => {
  if (prefersReducedMotion()) return undefined;
  const box = content?.parentElement;
  const sun = getSunRect(box);
  const boxRect = box?.getBoundingClientRect();
  if (!content || !sun || !boxRect) return undefined;
  const sunX = sun.left + sun.width / 2;
  const sunY = sun.top + sun.height / 2;
  // Measured from the foot of the pause, where the sun is: a keyboard closing
  // behind a written answer moves both, and the words still meet it.
  const fromX = boxRect.left + boxRect.width / 2;
  const fromY = boxRect.bottom;

  const pieces = findGivenEls(content).map((el): GivenPiece => {
    const rect = el.getBoundingClientRect();
    // Read it as it will look, not half way into its pressed look.
    el.style.transition = "none";
    const computed = getComputedStyle(el);
    const isDot = el.classList.contains("ratingDot");
    const style: JSX.CSSProperties = {
      left: `${rect.left - fromX}px`,
      top: `${rect.top - fromY}px`,
      width: `${rect.width}px`,
      height: `${rect.height}px`,
      "--to-x": `${sunX - rect.left - rect.width / 2}px`,
      "--to-y": `${sunY - rect.top - rect.height / 2}px`,
      "--to-scale": scaleInto(rect.width, sun.width),
    };
    if (isDot) {
      const piece = {
        style: {
          ...style,
          "background-color": computed.backgroundColor,
          filter: `opacity(${computed.opacity})`,
        },
      };
      el.style.opacity = "0";
      return piece;
    }
    TYPE_PROPS.forEach((prop) => {
      style[prop] = computed.getPropertyValue(prop) as never;
    });
    // The word itself leaves; its box stays and fades with the rest.
    el.style.color = "transparent";
    return {
      text:
        (el instanceof HTMLTextAreaElement ? el.value : el.textContent) ?? "",
      style,
    };
  });
  if (!pieces.length) return undefined;

  return {
    pieces,
    light: {
      left: `${sunX - fromX}px`,
      top: `${sunY - fromY}px`,
      "--sun-d": `${sun.width}px`,
    },
  };
};
