/**
 * Walks the real app (the styleguide's dashboard simulation) through its
 * moments, once as it is now and once as it was at another commit, and shows
 * what looks different:
 *
 *   npm run screens:compare              # against origin/main
 *   npm run screens:compare -- <commit>
 *
 * (needs `npm run screenshots:install` once, or CHROMIUM_PATH)
 *
 * It judges nothing and fails on nothing it sees: a change may well be the
 * point. It is here so that no screen changes without somebody looking.
 *
 * The browser's clock and dice are held still, so the same code gives the same
 * picture. Where the sun still lands a hair off now and then, both sides are
 * taken again: only what never once looked the same is reported.
 */
import { chromium } from "playwright";
import { execFile } from "node:child_process";
import { createReadStream, existsSync } from "node:fs";
import {
  appendFile,
  mkdir,
  mkdtemp,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const run = promisify(execFile);
const extensionDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const outDir = path.join(extensionDir, "screenshots", "compare");
const baseRef = process.argv[2] || "origin/main";

// A half moon, so its face is in the picture too.
const NOW = new Date("2026-06-21T15:00:00+02:00");
const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };
/** Below this a channel has not moved to the eye (the sky is dithered). */
const VISIBLE_STEP = 6;
/** Under about 100 pixels on a phone is the sun's edge landing a hair off. */
const VISIBLE_SHARE = 0.0003;
const PARALLEL = 4;
const TAKES = 4;

const sunCentre = (page) =>
  page.evaluate(() => {
    const r = document.querySelector(".minded-sun").getBoundingClientRect();
    return [r.x + r.width / 2, r.y + r.height / 2, r.width];
  });
const pass = (page, ms) => page.clock.runFor(ms);

/**
 * Layout is measured on the browser's own frames, which the held clock does not
 * hold, so the sun can learn where to land late. Go on until it lies still.
 */
const untilSunRests = async (page) => {
  let last = "";
  for (let still = 0, i = 0; still < 4 && i < 60; i++) {
    await page.waitForTimeout(25);
    await pass(page, 250);
    const at = (await sunCentre(page)).join();
    still = at === last ? still + 1 : 0;
    last = at;
  }
};

const openPause = async (page) => {
  const [x, y] = await sunCentre(page);
  await page.mouse.click(x, y);
  await untilSunRests(page);
};
const drag = async (page, dx, dy) => {
  const [x, y] = await sunCentre(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let i = 1; i <= 12; i++) {
    await page.mouse.move(x + (dx * i) / 12, y + (dy * i) / 12);
    await pass(page, 16);
  }
};
const openStage = async (page, phase) => {
  await page.getByText("open sun stage").click();
  await pass(page, 500);
  await page.getByText(phase, { exact: true }).last().click();
};
const release = async (page, ms) => {
  await page.mouse.up();
  await pass(page, ms);
};

/**
 * `dice` is what every Math.random() answers. It picks which pause opens (see
 * the *_PROBABILITY order in getInteractionMode.ts).
 */
const MOMENTS = [
  { name: "rest", go: () => undefined },
  { name: "rest-touched", go: (page) => drag(page, 30, -80) },
  { name: "look-back", hash: "#/lookBack", go: () => undefined },
  {
    name: "look-back-opened",
    hash: "#/questionCategory/Gratitude",
    go: () => undefined,
  },
  { name: "settings", hash: "#/settings", go: () => undefined },
  { name: "pause-feelings", dice: 0.02, go: openPause },
  { name: "pause-question", dice: 0.9, go: openPause },
  {
    name: "drag-up",
    go: async (page) => {
      await openPause(page);
      await drag(page, 0, -220);
      await untilSunRests(page);
    },
  },
  {
    name: "let-go",
    go: async (page) => {
      await openPause(page);
      await drag(page, 0, -330);
      await release(page, 2000);
    },
  },
  {
    name: "drag-down",
    go: async (page) => {
      await openPause(page);
      await drag(page, 0, 180);
      await untilSunRests(page);
    },
  },
  {
    name: "stay",
    go: async (page) => {
      await openPause(page);
      await drag(page, 0, 260);
      await release(page, 6000);
      await untilSunRests(page);
    },
  },
  {
    name: "stay-how-long",
    go: async (page) => {
      await openPause(page);
      await drag(page, 0, 260);
      await release(page, 6000);
      await page.getByText("Meditate with a timer").click();
      await pass(page, 1500);
      await untilSunRests(page);
    },
  },
  // These only ever open over another site or app, so the gallery stands in.
  {
    name: "breath",
    page: "index",
    go: async (page) => {
      await openStage(page, "breathing");
      await pass(page, 3000);
    },
  },
  {
    name: "time-choice",
    page: "index",
    go: async (page) => {
      await openStage(page, "resting");
      await untilSunRests(page);
    },
  },
  {
    // Next to each other in the gallery, so one picture holds both.
    name: "bell-and-skip-check-in",
    page: "index",
    go: async (page) => {
      await page
        .getByRole("button", { name: "Ring it" })
        .scrollIntoViewIfNeeded();
      await pass(page, 3000);
    },
  },
];

const SHOTS = MOMENTS.flatMap((moment) => [
  { ...moment, id: `${moment.name}-day`, viewport: PHONE, isNight: false },
  { ...moment, id: `${moment.name}-night`, viewport: PHONE, isNight: true },
]).concat(
  MOMENTS.filter(({ name }) => ["rest", "let-go", "stay"].includes(name)).map(
    (moment) => ({
      ...moment,
      id: `${moment.name}-desktop-night`,
      viewport: DESKTOP,
      isNight: true,
    }),
  ),
);

const MIME = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".woff2": "font/woff2",
};
const serve = (dir) =>
  new Promise((resolve) => {
    const server = createServer((req, res) => {
      const name = path.basename(new URL(req.url, "http://x").pathname);
      const file = [path.join(dir, name), path.join(dir, "assets", name)].find(
        (candidate) => name && existsSync(candidate),
      );
      if (!file) return res.writeHead(404).end();
      res.setHeader(
        "content-type",
        MIME[path.extname(file)] ?? "application/octet-stream",
      );
      createReadStream(file).pipe(res);
    }).listen(0, "127.0.0.1", () => resolve(server));
  });

const capture = async (browser, server, shot) => {
  const context = await browser.newContext({
    viewport: shot.viewport,
    timezoneId: "Europe/Berlin",
  });
  try {
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    await page.clock.install({ time: NOW });
    await page.addInitScript((dice) => {
      Math.random = () => dice;
    }, shot.dice ?? 0.42);
    const sky = shot.isNight
      ? "theme=dark&skyHour=22"
      : "theme=light&skyHour=15";
    await page.goto(
      `http://127.0.0.1:${server.address().port}/${shot.page ?? "dashboard"}.html?${sky}${shot.hash ?? ""}`,
      { waitUntil: "networkidle" },
    );
    if (!shot.page) await page.waitForSelector(".minded-sun");
    await page.clock.pauseAt(new Date(NOW.getTime() + 60000));
    await page.evaluate(() => document.fonts.ready);
    await (shot.page ? pass(page, 2000) : untilSunRests(page));
    await shot.go(page);
    // CSS runs on its own clock: land what ends, hold what loops at its start.
    await page.evaluate(() => {
      for (const animation of document.getAnimations()) {
        if (animation.effect?.getComputedTiming().endTime === Infinity) {
          animation.pause();
          animation.currentTime = 0;
        } else animation.finish();
      }
    });
    return await page.screenshot();
  } finally {
    await context.close();
  }
};

/**
 * Both sides, taken until one picture of each agree (undefined) or the takes
 * run out (the closest pair).
 */
const captureBoth = async (browser, servers, bench, shot) => {
  const takes = [[], []];
  let closest;
  for (let i = 0; i < TAKES; i++) {
    const fresh = await Promise.all(
      servers.map((server) => capture(browser, server, shot)),
    );
    fresh.forEach((picture, side) => takes[side].push(picture));
    for (const [before, after] of [
      ...takes[1].map((after) => [fresh[0], after]),
      ...takes[0].slice(0, -1).map((before) => [before, fresh[1]]),
    ]) {
      const result = await compare(bench, before, after);
      if (result.share < VISIBLE_SHARE) return undefined;
      if (!closest || result.share < closest.share) closest = result;
    }
  }
  return closest;
};

/** Share of pixels that visibly moved, and a before | after | where picture. */
const compare = async (page, before, after) =>
  page.evaluate(
    async ([beforeUrl, afterUrl, step]) => {
      const load = async (url) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        return image;
      };
      const [a, b] = [await load(beforeUrl), await load(afterUrl)];
      const { width, height } = b;
      const canvas = document.createElement("canvas");
      canvas.width = width * 3 + 16;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      ctx.fillStyle = "#888";
      ctx.fillRect(0, 0, canvas.width, height);
      ctx.drawImage(a, 0, 0);
      ctx.drawImage(b, width + 8, 0);
      const was = ctx.getImageData(0, 0, width, height).data;
      const is = ctx.getImageData(width + 8, 0, width, height).data;
      const where = ctx.createImageData(width, height);
      let moved = 0;
      for (let i = 0; i < is.length; i += 4) {
        const by = Math.max(
          Math.abs(is[i] - was[i]),
          Math.abs(is[i + 1] - was[i + 1]),
          Math.abs(is[i + 2] - was[i + 2]),
        );
        if (by >= step) moved++;
        where.data[i] =
          where.data[i + 1] =
          where.data[i + 2] =
            by >= step ? Math.min(255, 80 + by * 3) : 0;
        where.data[i + 3] = 255;
      }
      ctx.putImageData(where, width * 2 + 16, 0);
      return { share: moved / (width * height), sheet: canvas.toDataURL() };
    },
    [
      ...[before, after].map(
        (b) => `data:image/png;base64,${b.toString("base64")}`,
      ),
      VISIBLE_STEP,
    ],
  );

const build = async (dir) => {
  await run("npm", ["run", "styleguide:build"], {
    cwd: dir,
    maxBuffer: 1 << 26,
  });
  return path.join(dir, "distStyleguide");
};

const main = async () => {
  const { stdout } = await run("git", ["rev-parse", `${baseRef}^{commit}`], {
    cwd: extensionDir,
  });
  const base = stdout.trim();
  const tree = await mkdtemp(path.join(tmpdir(), "minded-screens-"));
  const cleanup = [];
  try {
    await run("git", ["worktree", "add", "--detach", tree, base], {
      cwd: extensionDir,
    });
    cleanup.push(() =>
      run("git", ["worktree", "remove", "--force", tree], {
        cwd: extensionDir,
      }),
    );
    await symlink(
      path.join(extensionDir, "node_modules"),
      path.join(tree, "extension", "node_modules"),
    );
    const dirs = [
      await build(path.join(tree, "extension")),
      await build(extensionDir),
    ];
    const servers = await Promise.all(dirs.map(serve));
    cleanup.push(() => servers.forEach((server) => server.close()));
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH,
      // The day sky is drawn with WebGL, and a test machine has no GPU.
      args: ["--enable-unsafe-swiftshader"],
    });
    cleanup.push(() => browser.close());

    await rm(outDir, { recursive: true, force: true });
    await mkdir(outDir, { recursive: true });
    const lines = [];
    const queue = [...SHOTS];
    const worker = async () => {
      const bench = await browser.newPage();
      for (let shot = queue.shift(); shot; shot = queue.shift()) {
        const result = await captureBoth(browser, servers, bench, shot).catch(
          (error) => error,
        );
        if (result instanceof Error) {
          lines.push(
            `${shot.id}: not reached (${result.message.split("\n")[0]})`,
          );
          continue;
        }
        if (!result) continue;
        const { share, sheet } = result;
        lines.push(`${shot.id}: ${(share * 100).toFixed(2)}% of the screen`);
        await writeFile(
          path.join(outDir, `${shot.id}.png`),
          Buffer.from(sheet.split(",")[1], "base64"),
        );
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));

    const report = [
      lines.length
        ? `${lines.length} of ${SHOTS.length} screens look different from ${base.slice(0, 8)}:`
        : `All ${SHOTS.length} screens look the same as at ${base.slice(0, 8)}.`,
      ...lines.sort().map((line) => `- ${line}`),
    ].join("\n");
    console.log(report);
    if (lines.length) {
      console.log(
        `Before | after | where: ${path.relative(process.cwd(), outDir)}`,
      );
    }
    if (process.env.GITHUB_STEP_SUMMARY) {
      await appendFile(process.env.GITHUB_STEP_SUMMARY, `${report}\n`);
    }
  } finally {
    for (const undo of cleanup.reverse()) await undo();
    await rm(tree, { recursive: true, force: true });
  }
};

await main();
