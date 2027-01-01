import { Constellation, constellationAt } from "./constellations";
import { figureStars } from "./nightStarField";

/**
 * The constellations as the home-screen widgets carry them (WidgetStars.kt and
 * WidgetStars.swift): what each looks like, worked out here so that neither needs
 * the star catalogue. widgetSolarMirror.test.ts pins both copies to this, and
 * prints the lines to paste when they have changed.
 *
 * A figure is "scale x,y,brightness,rrggbb …", x and y in degrees from its
 * middle; the months are one digit each, January to December, the northern
 * half's and then the southern's: which figure stands there.
 */
export const packWidgetConstellations = (): {
  figures: string[];
  months: string;
} => {
  const seen: Constellation[] = [];
  let months = "";
  for (const isSouth of [false, true]) {
    for (let month = 0; month < 12; month++) {
      const figure = constellationAt(new Date(2027, month, 15, 22), isSouth);
      if (!seen.includes(figure)) seen.push(figure);
      months += seen.indexOf(figure);
    }
  }
  const figures = seen.map((constellation) =>
    [
      constellation.scale,
      ...figureStars(constellation).map(({ x, y, brightness, tint }) =>
        [
          x.toFixed(2),
          y.toFixed(2),
          brightness.toFixed(2),
          tint.replace("%23", ""),
        ].join(","),
      ),
    ].join(" "),
  );
  return { figures, months };
};
