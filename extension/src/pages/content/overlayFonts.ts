import interPath from "@src/assets/fonts/inter-latin-variable.woff2";
import newsreaderPath from "@src/assets/fonts/newsreader-latin-variable.woff2";
import { bro } from "@src/util/browser";

/** The families `_fonts.scss` declares for our own pages. */
const OVERLAY_FONTS = [
  ["minded Inter", interPath],
  ["minded Newsreader", newsreaderPath],
] as const;

/**
 * Gives the overlay on other websites its two typefaces.
 *
 * Browsers ignore @font-face inside a shadow root; text in there can only use
 * fonts registered on the page itself. They are handed over as bytes, since a
 * font loaded by address would be up to the website's `font-src` rule. If that
 * fails, the overlay stays in the system fonts.
 */
export const loadOverlayFonts = async (): Promise<void> => {
  await Promise.all(
    OVERLAY_FONTS.map(async ([family, path]) => {
      try {
        const response = await fetch(bro.runtime.getURL(path));
        const face = new FontFace(family, await response.arrayBuffer(), {
          weight: "100 900",
        });
        document.fonts.add(await face.load());
      } catch (error) {
        console.error(`Could not load ${family}`, error);
      }
    }),
  );
};
