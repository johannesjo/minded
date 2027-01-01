import { readFileSync } from "fs";
import { resolve } from "path";
import { loadOverlayFonts } from "./overlayFonts";

jest.mock("@src/assets/fonts/inter-latin-variable.woff2", () => "/inter.woff2");
jest.mock(
  "@src/assets/fonts/newsreader-latin-variable.woff2",
  () => "/newsreader.woff2",
);
jest.mock("@src/util/browser", () => ({
  bro: { runtime: { getURL: (path: string) => `ext://minded${path}` } },
}));

const read = (path: string) =>
  readFileSync(resolve(__dirname, "../..", path), "utf8");

describe("overlayFonts", () => {
  const registered: { family: string; source: unknown }[] = [];
  const globals = globalThis as unknown as Record<string, unknown>;
  const before = {
    fetch: globals.fetch,
    FontFace: globals.FontFace,
    document: globals.document,
  };

  beforeEach(() => {
    registered.length = 0;
    globals.fetch = jest.fn(async (url: string) => ({
      arrayBuffer: async () => `bytes of ${url}`,
    }));
    globals.FontFace = class {
      constructor(
        public family: string,
        public source: unknown,
      ) {}
      load = async () => this;
    };
    globals.document = {
      fonts: { add: (face: (typeof registered)[0]) => registered.push(face) },
    };
  });

  afterEach(() => {
    Object.assign(globals, before);
    jest.restoreAllMocks();
  });

  it("hands both typefaces to the page as bytes, not as addresses", async () => {
    await loadOverlayFonts();

    expect(registered.map(({ family, source }) => [family, source])).toEqual([
      ["minded Inter", "bytes of ext://minded/inter.woff2"],
      ["minded Newsreader", "bytes of ext://minded/newsreader.woff2"],
    ]);
  });

  it("still brings the one when the other fails, and never throws", async () => {
    jest.spyOn(console, "error").mockImplementation(() => undefined);
    const fetchBytes = globals.fetch as (url: string) => Promise<unknown>;
    globals.fetch = async (url: string) => {
      if (url.includes("/inter")) throw new Error("gone");
      return fetchBytes(url);
    };

    await expect(loadOverlayFonts()).resolves.toBeUndefined();
    expect(registered.map(({ family }) => family)).toEqual([
      "minded Newsreader",
    ]);
  });

  it("uses the names the stylesheets ask for", async () => {
    await loadOverlayFonts();

    for (const { family } of registered) {
      expect(read("styles/_fonts.scss")).toContain(`font-family: "${family}"`);
      expect(read("styles/_variables.scss")).toContain(`"${family}", `);
    }
  });

  it("keeps @font-face out of the overlay's own sheet", () => {
    // Ignored in a shadow root today; a browser that honoured it there would
    // look for the files on the host website and hide the registered ones.
    for (const sheet of [
      "styles/_sharedAll.scss",
      "styles/sharedInteractionOnly.scss",
      "pages/content/content-script.scss",
    ]) {
      expect(read(sheet)).not.toMatch(/@font-face|@import "[^"]*fonts"/);
    }
  });
});
