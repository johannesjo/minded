import { readFileSync } from "fs";
import { resolve } from "path";
import { runInNewContext } from "vm";
import {
  AMBIENT_SKY_KEYFRAMES,
  ambientSkyGradient,
  daySkyAt,
} from "@src/shared/skyTimeline";
import { skyMomentAt } from "./solarSky";
import { locationForTimeZone } from "./timeZoneLocation";
import {
  buildSkyNightCache,
  resetSkyNightCacheThrottle,
  SKY_NIGHT_CACHE_KEY,
  type SkyNightCache,
  writeSkyNightCache,
} from "./skyNightCache";

jest.mock("@src/dataInterface/commonSyncDataInterface", () => ({
  IS_ANDROID: true,
}));
const saveSkyCache = jest.fn();
jest.mock("@src/dataInterface/android/androidInterface", () => ({
  androidInterface: { saveSkyCache: (json: string) => saveSkyCache(json) },
}));

const source = (file: string): string =>
  readFileSync(resolve(process.cwd(), file), "utf8");

// The styleguide's pages keep a small reader of their own (they honour
// `?theme=`, and only tell light from dark).
const STYLEGUIDE_PAGES = [
  "src/pages/styleguide/index.html",
  "src/pages/styleguide/dashboard.html",
];

const BERLIN = locationForTimeZone("Europe/Berlin")!;
const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

const loadingSkyScript = source("public/loading-sky.js");

/** Run the real public/loading-sky.js at `now`, as a page would. */
const runLoadingSky = (
  now: Date,
  cache: Partial<SkyNightCache> | null,
  { isBelowWrapper = false } = {},
) => {
  const element = () => {
    const classes: string[] = [];
    const style: Record<string, unknown> = {
      setProperty: (name: string, value: string) => void (style[name] = value),
    };
    return {
      classes,
      style,
      classList: { add: (c: string) => classes.push(c) },
    };
  };
  const root = element();
  const wrapper = element();
  const posted: string[] = [];
  const RealDate = Date;
  runInNewContext(loadingSkyScript, {
    Date: class extends RealDate {
      constructor() {
        super(now.getTime());
      }
    },
    document: {
      documentElement: root,
      getElementById: () => (isBelowWrapper ? wrapper : null),
    },
    localStorage: { getItem: () => cache && JSON.stringify(cache) },
    window: {
      webkit: {
        messageHandlers: {
          mindedLoadingSky: { postMessage: (m: string) => posted.push(m) },
        },
      },
    },
  });
  return { root, wrapper, posted };
};

/** Every channel of every stop in a sky gradient, top to horizon. */
const channelsOf = (gradient: string): number[] =>
  [...gradient.matchAll(/#([0-9a-f]{6})|rgb\((\d+), (\d+), (\d+)\)/g)].flatMap(
    ([, hex, ...rgb]) =>
      hex
        ? [0, 2, 4].map((at) => parseInt(hex.slice(at, at + 2), 16))
        : rgb.map(Number),
  );

const furthestApart = (a: string, b: string): number => {
  const [x, y] = [channelsOf(a), channelsOf(b)];
  expect(x).toHaveLength(15 * 3);
  expect(y).toHaveLength(x.length);
  return Math.max(...x.map((v, i) => Math.abs(v - y[i])));
};

/** The plain sky the app mounts over the loading page at this moment. */
const appSkyAt = (date: Date): string | "night" => {
  const moment = skyMomentAt(date, BERLIN);
  return moment.isNight
    ? "night"
    : ambientSkyGradient(daySkyAt(moment.hour, moment.blend).colors);
};

describe("the loading sky (public/loading-sky.js)", () => {
  it.each([
    "src/pages/newtab/index.html",
    "src/pages/options/index.html",
    "src/android/main/index.html",
    "src/ios/main/index.html",
  ])("runs in the head of %s, before the first paint", (page) => {
    const html = source(page);
    const at = html.indexOf('<script src="/loading-sky.js"></script>');
    expect(at).toBeGreaterThan(0);
    expect(at).toBeLessThan(html.indexOf("</head>"));
  });

  it("runs below the wrapper whose sky it sets in the Android pause", () => {
    const html = source("src/android/interaction/index.html");
    const at = html.indexOf('<script src="/loading-sky.js"></script>');
    expect(at).toBeGreaterThan(html.indexOf('<div id="minded-6622">'));
    expect(at).toBeLessThan(html.indexOf('type="module"'));
  });

  it("knows the palette's own skies, stop for stop", () => {
    const from = Date.UTC(2026, 0, 1);
    for (const { hour, colors } of AMBIENT_SKY_KEYFRAMES) {
      const { root } = runLoadingSky(new Date(from), {
        from,
        to: from + DAY,
        nights: [],
        hours: [hour],
        hoursStepMs: DAY,
      });
      const sky = root.style.background as string;
      expect(furthestApart(sky, ambientSkyGradient(colors))).toBe(0);
      expect(sky.replace(/rgb\([^)]*\)/g, "_")).toBe(
        ambientSkyGradient(colors).replace(/#[0-9a-f]{6}/g, "_"),
      );
    }
  });

  it.each(["2026-01-20", "2026-04-10", "2026-06-21", "2026-10-30"])(
    "stands in the same sky the app mounts over it, all through %s",
    (day) => {
      const from = new Date(`${day}T04:17:00Z`);
      const cache = buildSkyNightCache(from, BERLIN);
      for (let min = 0; min < 2 * 24 * 60; min += 7) {
        const at = new Date(from.getTime() + min * MINUTE);
        const app = appSkyAt(at);
        const { root, posted } = runLoadingSky(at, cache);
        expect([at, posted]).toEqual([
          at,
          [app === "night" ? "dark" : "light"],
        ]);
        if (app === "night") {
          expect(root.classes).toEqual(["minded-loading-dark"]);
          expect(root.style.background).toBeUndefined();
          const twilight = root.style["--night-twilight"] as number;
          expect(
            Math.abs(twilight - skyMomentAt(at, BERLIN).twilight),
          ).toBeLessThanOrEqual(0.2);
        } else {
          expect(root.classes).toEqual([]);
          // Of 255, at the fastest minute of dusk - and it is eased over.
          expect(
            furthestApart(root.style.background as string, app),
          ).toBeLessThanOrEqual(6);
        }
      }
    },
  );

  it("reads an older answer at the same time of day, for a month", () => {
    const from = new Date("2026-11-02T12:00:00Z");
    const cache = buildSkyNightCache(from, BERLIN);
    // Ten days on, at a dusk the clock would call mid-afternoon.
    const dusk = new Date("2026-11-12T15:20:00Z");
    expect(
      furthestApart(
        runLoadingSky(dusk, cache).root.style.background as string,
        appSkyAt(dusk),
      ),
    ).toBeLessThanOrEqual(12);
    const evening = new Date("2026-11-12T16:30:00Z");
    expect(runLoadingSky(evening, cache).posted).toEqual(["dark"]);

    const tooLate = new Date(from.getTime() + 31 * DAY + 4.5 * 60 * MINUTE);
    expect(runLoadingSky(tooLate, cache).root).toEqual(
      expect.objectContaining({
        classes: runLoadingSky(tooLate, null).root.classes,
      }),
    );
  });

  it("goes by the clock before the app has ever run", () => {
    const at = (h: number, m = 0) =>
      runLoadingSky(new Date(2026, 2, 20, h, m), null);
    expect(at(5, 59).posted).toEqual(["dark"]);
    expect(at(19).posted).toEqual(["dark"]);
    for (const h of [6, 7.5, 12, 18.5]) {
      const sky = at(Math.floor(h), (h % 1) * 60).root.style.background;
      expect(
        furthestApart(sky as string, ambientSkyGradient(daySkyAt(h).colors)),
      ).toBeLessThanOrEqual(1);
    }
  });

  it("still tells night from day by an older version's answer", () => {
    const from = new Date("2026-12-01T12:00:00Z");
    const { nights, to } = buildSkyNightCache(from, BERLIN);
    const old = { from: from.getTime(), to, nights };
    expect(runLoadingSky(new Date("2026-12-01T16:30:00Z"), old).posted).toEqual(
      ["dark"],
    );
    const noon = runLoadingSky(new Date("2026-12-02T11:00:00Z"), old);
    expect(noon.posted).toEqual(["light"]);
    expect(channelsOf(noon.root.style.background as string)).toHaveLength(45);
  });

  it("sets the wrapper's own sky on the pages that stand it below one", () => {
    const from = new Date("2026-12-01T12:00:00Z");
    const cache = buildSkyNightCache(from, BERLIN);
    const options = { isBelowWrapper: true };
    const day = runLoadingSky(from, cache, options);
    expect(
      channelsOf(day.wrapper.style["--day-sky-base"] as string),
    ).toHaveLength(45);
    expect(day.root.style.background).toBeUndefined();
    const night = runLoadingSky(
      new Date("2026-12-01T20:00:00Z"),
      cache,
      options,
    );
    expect(night.wrapper.classes).toEqual(["minded-6622-dark"]);
    expect(night.root.classes).toEqual([]);
  });
});

describe("skyNightCache", () => {
  it.each(STYLEGUIDE_PAGES)(
    "%s reads the cache and falls back to the clock",
    (f) => {
      const src = source(f);
      expect(src).toContain(`localStorage.getItem("${SKY_NIGHT_CACHE_KEY}")`);
      expect(src).toContain("t >= c.from && t < c.to");
      expect(src).toContain("c.nights[i][0]");
      expect(src).toContain("h >= 19 || h < 6");
    },
  );

  it("is found by the loading sky under the same key", () => {
    expect(loadingSkyScript).toContain(
      `localStorage.getItem("${SKY_NIGHT_CACHE_KEY}")`,
    );
  });

  it("covers two days of night windows", () => {
    const now = new Date("2026-06-21T12:00:00Z");
    const cache = buildSkyNightCache(
      now,
      locationForTimeZone("Europe/Berlin")!,
    );
    expect(cache.from).toBe(now.getTime());
    expect(cache.to - cache.from).toBe(48 * 3_600_000);
    expect(cache.nights).toHaveLength(2);
  });

  it("writes the cache, or clears it when there is no location", () => {
    const store = new Map<string, string>();
    (globalThis as unknown as { localStorage: Storage }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    } as Storage;
    resetSkyNightCacheThrottle();
    const now = new Date("2026-06-21T12:00:00Z");
    writeSkyNightCache(now, locationForTimeZone("Europe/Berlin"));
    expect(JSON.parse(store.get(SKY_NIGHT_CACHE_KEY)!)).toEqual(
      buildSkyNightCache(now, locationForTimeZone("Europe/Berlin")!),
    );
    // Android's own loading sky is timed by the same answer.
    expect(saveSkyCache).toHaveBeenLastCalledWith(
      store.get(SKY_NIGHT_CACHE_KEY),
    );
    resetSkyNightCacheThrottle();
    writeSkyNightCache(new Date(), null);
    expect(store.has(SKY_NIGHT_CACHE_KEY)).toBe(false);
    expect(saveSkyCache).toHaveBeenLastCalledWith("");
  });
});
