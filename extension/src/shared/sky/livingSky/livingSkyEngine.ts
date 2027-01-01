import {
  ambientSkyStops,
  type DaySky,
  type SkyColors,
} from "@src/shared/skyTimeline";
import {
  LIVING_SKY_FRAGMENT,
  LIVING_SKY_VERTEX,
  SKY_SAMPLES,
} from "./livingSkyShader";

/**
 * THE LIVING DAY SKY - the sun rests in a sea of clouds, and lights it.
 *
 * It lies over the stylesheet's own sky and takes its colours from the same
 * palette (skyTimeline.ts), so where it can't be drawn - no WebGL, a lost
 * context, the moments before it is ready - the plain gradient stands there
 * and nothing is missing. Day only: the night sky is the stars', and none of
 * this touches it.
 *
 * Two rules carry it:
 * - **The sky only moves when the sun does.** Frames are drawn while the disc
 *   travels, fades or is dragged, and then they stop. Nothing drifts by itself,
 *   so a resting sky is calm and costs nothing.
 * - **There is one sky.** Every surface that shows it (shell, pause, grounding)
 *   is a copy of the same picture, so one can fade over another unseen.
 */

type Rgb = [number, number, number];
/** Linear-light colours: the gradient's samples, then cloud light and shade. */
export type LivingSkyPalette = Rgb[];

/** On the app root while the sky is drawn: the flat drag washes step aside. */
export const LIVING_SKY_CLASS = "minded-living-sky";
/** On a canvas once it holds a picture. */
export const LIVING_SKY_LIT_CLASS = "is-lit";

const toLinear = (hex: string): Rgb =>
  [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  }) as Rgb;

const mixRgb = (a: Rgb, b: Rgb, t: number): Rgb =>
  a.map((v, i) => v + (b[i] - v) * t) as Rgb;

export const mixPalettes = (
  a: LivingSkyPalette,
  b: LivingSkyPalette,
  t: number,
): LivingSkyPalette => a.map((c, i) => mixRgb(c, b[i], t));

/** The palette gradient, evenly sampled, with the clouds' light and shade. */
export const livingSkyPalette = (
  colors: SkyColors,
  light: string,
  shade: string,
): LivingSkyPalette => {
  const stops = ambientSkyStops(colors).map(
    ([hex, at]) => [toLinear(hex), at / 100] as const,
  );
  const samples = Array.from({ length: SKY_SAMPLES }, (_, n): Rgb => {
    const y = n / (SKY_SAMPLES - 1);
    const i = Math.max(
      1,
      stops.findIndex(([, at]) => y <= at),
    );
    const [[from, a], [to, b]] = [stops[i - 1], stops[i]];
    return mixRgb(from, to, (y - a) / (b - a));
  });
  return [...samples, toLinear(light), toLinear(shade)];
};

// Where the sky leans while the sun is dragged: down gathers the evening in,
// up clears toward the zenith - which at dusk is still an evening's blue.
const EVENING = livingSkyPalette(
  ["#33457f", "#8a6aa0", "#ee9a86", "#ffb765"],
  "#ffe0b0",
  "#6f5588",
);
const ZENITH = livingSkyPalette(
  ["#2f86df", "#6fb4f2", "#bcd9f8", "#e8e2f4"],
  "#ffffff",
  "#7fb2e6",
);
const DUSK_ZENITH = livingSkyPalette(
  ["#4a63b4", "#7d92d6", "#c3b8dc", "#f0c4b4"],
  "#ffeada",
  "#7d78b8",
);

/** Each day has its own clouds; the number itself means nothing. */
export const livingSkySeed = (date: Date): number => {
  const day = Math.floor(
    (date.getTime() - date.getTimezoneOffset() * 60_000) / 86_400_000,
  );
  return 3.7 + (day % 97) * 1.618;
};

// --- Painting -------------------------------------------------------------

// Clouds are soft, so they are painted small and scaled up. The cap keeps a
// large desktop window from costing more than a phone does.
const RENDER_SCALE = 0.5;
const MAX_PIXELS = 160_000;

type Picture = {
  palette: LivingSkyPalette;
  /** Disc centre, CSS px. */
  sun: [number, number];
  power: number;
  seed: number;
  width: number;
  height: number;
};

type Painter = {
  canvas: HTMLCanvasElement;
  /** False while the driver is still compiling; never blocks on it. */
  isReady: () => boolean;
  paint: (picture: Picture) => void;
  release: () => void;
};

const createPainter = (onLost: () => void): Painter | null => {
  if (typeof WebGLRenderingContext === "undefined") return null;
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    powerPreference: "low-power",
  });
  const program = gl?.createProgram();
  if (!gl || !program) return null;

  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  for (const [type, source] of [
    [gl.VERTEX_SHADER, LIVING_SKY_VERTEX],
    [gl.FRAGMENT_SHADER, LIVING_SKY_FRAGMENT],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  canvas.addEventListener("webglcontextlost", onLost);

  let uniforms: Record<string, WebGLUniformLocation | null> | null = null;
  const prepare = (): boolean => {
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      onLost();
      return false;
    }
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    // One triangle that covers the view.
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const position = gl.getAttribLocation(program, "aPos");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    uniforms = Object.fromEntries(
      ["uRes", "uSun", "uPower", "uSeed", "uSky", "uLight", "uShade"].map(
        (name) => [name, gl.getUniformLocation(program, name)],
      ),
    );
    return true;
  };

  return {
    canvas,
    isReady: () =>
      uniforms !== null ||
      ((!parallel ||
        gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) &&
        prepare()),
    paint: ({ palette, sun, power, seed, width, height }) => {
      if (!uniforms) return;
      const scale = Math.min(
        RENDER_SCALE,
        Math.sqrt(MAX_PIXELS / (width * height)),
      );
      const w = Math.max(1, Math.round(width * scale));
      const h = Math.max(1, Math.round(height * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(uniforms.uRes, w, h);
      gl.uniform2f(uniforms.uSun, sun[0] / height, sun[1] / height);
      gl.uniform1f(uniforms.uPower, power);
      gl.uniform1f(uniforms.uSeed, seed);
      gl.uniform3fv(uniforms.uSky, palette.slice(0, SKY_SAMPLES).flat());
      gl.uniform3fv(uniforms.uLight, palette[SKY_SAMPLES]);
      gl.uniform3fv(uniforms.uShade, palette[SKY_SAMPLES + 1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    release: () => {
      canvas.removeEventListener("webglcontextlost", onLost);
      // In a content script this is the host page's context to give back.
      gl.getExtension("WEBGL_lose_context")?.loseContext();
    },
  };
};

// --- The one sky ------------------------------------------------------------

/** How long the disc must hold still before the frames stop. */
const STILL_MS = 400;
/** A bigger colour step than a minute's (a resume hours later) eases over. */
const PALETTE_EASE_MS = 260;
const PALETTE_JUMP = 0.01;
/**
 * A surface often leaves a moment before the next arrives (onboarding hands over
 * to the shell), so the painter outlives the last one briefly.
 */
const REST_MS = 1000;
/** The light follows the disc's own fade; this only rounds off its corners. */
const POWER_EASE_MS = 60;
/** Soft enough that a pause closing mid-drag lets its colours go, not drops them. */
const LEAN_EASE_MS = 80;

const surfaces = new Set<HTMLCanvasElement>();
let painter: Painter | null = null;
/** Set after a failure: don't retry on every frame, only on a fresh start. */
let isUnavailable = false;

let day: { palette: LivingSkyPalette; dusk: number; seed: number } | null =
  null;
let lean = 0;
let shownLean = 0;

let shown: LivingSkyPalette | null = null;
let sunAt: [number, number] | null = null;
let power = 0;
let lastDrawn = "";
let lastPicture: Picture | null = null;

let frame: number | undefined;
let lastFrameAt = 0;
let stillSince = 0;
let stopWatching: (() => void) | null = null;
let watchedRoot: HTMLElement | null = null;
let restTimeout: number | undefined;

const appRootOf = (canvas: HTMLCanvasElement): HTMLElement | null =>
  canvas.closest<HTMLElement>("#minded-6622");

const markLit = (isLit: boolean) => {
  for (const surface of surfaces) {
    surface.classList.toggle(LIVING_SKY_LIT_CLASS, isLit);
    appRootOf(surface)?.classList.toggle(LIVING_SKY_CLASS, isLit);
  }
};

const dropPainter = () => {
  painter?.release();
  painter = null;
  lastDrawn = "";
  lastPicture = null;
};

const onPainterLost = () => {
  dropPainter();
  isUnavailable = true;
  markLit(false);
};

const findSun = (): HTMLElement | null => {
  const [surface] = surfaces;
  const suns =
    (surface && appRootOf(surface))?.querySelectorAll<HTMLElement>(
      ".minded-sun",
    ) ?? [];
  return suns[suns.length - 1] ?? null;
};

/** The disc's visible strength: its own opacity and its layer's. */
const visibleOpacity = (sun: HTMLElement): number => {
  let opacity = 1;
  let el: HTMLElement | null = sun;
  for (let depth = 0; el && depth < 4; depth++, el = el.parentElement) {
    opacity *= Number(getComputedStyle(el).opacity);
  }
  return Number.isFinite(opacity) ? opacity : 1;
};

/** The day's palette, leaned toward where the drag is taking it. */
export const leanPalette = (
  palette: LivingSkyPalette,
  towards: number,
  dusk: number,
): LivingSkyPalette => {
  if (towards === 0) return palette;
  return towards > 0
    ? mixPalettes(palette, EVENING, Math.min(1, towards))
    : mixPalettes(
        palette,
        mixPalettes(ZENITH, DUSK_ZENITH, dusk),
        Math.min(1, -towards),
      );
};

const easeStep = (dt: number, tau: number) => 1 - Math.exp(-dt / tau);

const easeTo = (from: number, to: number, dt: number, tau: number): number => {
  const next = from + (to - from) * easeStep(dt, tau);
  return Math.abs(to - next) < 0.004 ? to : next;
};

const easePalette = (dt: number) => {
  if (!day) return;
  const target = day.palette;
  const gap = shown
    ? Math.max(
        ...shown.flatMap((c, i) => c.map((v, k) => Math.abs(v - target[i][k]))),
      )
    : 0;
  shown =
    !shown || gap < PALETTE_JUMP
      ? target
      : mixPalettes(shown, target, easeStep(dt, PALETTE_EASE_MS));
};

const copyTo = (surface: HTMLCanvasElement, source: HTMLCanvasElement) => {
  if (surface.width !== source.width || surface.height !== source.height) {
    surface.width = source.width;
    surface.height = source.height;
  }
  surface.getContext("2d", { alpha: false })?.drawImage(source, 0, 0);
};

/**
 * The drawing buffer is only readable in the frame it was painted in, so a late
 * surface gets the picture painted again rather than an empty copy.
 */
const copyPicture = (surface: HTMLCanvasElement, from: Painter) => {
  if (!lastPicture) return;
  from.paint(lastPicture);
  copyTo(surface, from.canvas);
  surface.classList.add(LIVING_SKY_LIT_CLASS, "is-instant");
  appRootOf(surface)?.classList.add(LIVING_SKY_CLASS);
  requestAnimationFrame(() =>
    requestAnimationFrame(() => surface.classList.remove("is-instant")),
  );
};

const tick = (now: number) => {
  frame = undefined;
  if (!day || surfaces.size === 0 || isUnavailable) return;
  const dt = Math.min(64, Math.max(0, now - lastFrameAt));
  lastFrameAt = now;

  painter ??= createPainter(onPainterLost);
  if (!painter) {
    isUnavailable = true;
    return;
  }
  if (!painter.isReady()) {
    if (!isUnavailable) frame = requestAnimationFrame(tick);
    return;
  }

  const sun = findSun();
  if (sun) {
    const box = sun.getBoundingClientRect();
    sunAt = [box.x + box.width / 2, box.y + box.height / 2];
  }
  const wantedPower = sun ? visibleOpacity(sun) : 0;
  power = easeTo(power, wantedPower, dt, POWER_EASE_MS);
  shownLean = easeTo(shownLean, lean, dt, LEAN_EASE_MS);
  easePalette(dt);

  // The topmost surface's box, not the window's: the shell keeps its height
  // while a keyboard is open, and its sky should too.
  const top = [...surfaces][surfaces.size - 1];
  const width = top.offsetWidth;
  const height = top.offsetHeight;
  if (!width || !height) return;
  const at: [number, number] = sunAt ?? [width / 2, height];
  const palette = leanPalette(shown ?? day.palette, shownLean, day.dusk);
  // Quarter pixels and 1/250 steps: finer than that can't be seen.
  const next = [
    ...at.map((v) => Math.round(v * 4)),
    Math.round(power * 250),
    width,
    height,
    day.seed,
    ...palette.flat().map((v) => Math.round(v * 1000)),
  ].join();

  if (next !== lastDrawn) {
    lastDrawn = next;
    stillSince = now;
    lastPicture = { palette, sun: at, power, seed: day.seed, width, height };
    painter.paint(lastPicture);
    for (const surface of surfaces) copyTo(surface, painter.canvas);
    markLit(true);
  }
  if (now - stillSince < STILL_MS) frame = requestAnimationFrame(tick);
};

/** Look again: draw until the sun rests, then stop. */
const wake = () => {
  stillSince = performance.now();
  if (!day || surfaces.size === 0 || isUnavailable) return;
  // A frame already on its way keeps its clock. The disc moves just before it in
  // the same frame, so restarting it here would put the clock ahead of that
  // frame: time ran backwards, and the light eased below zero into deep blue.
  if (frame !== undefined) return;
  lastFrameAt = stillSince;
  frame = requestAnimationFrame(tick);
};

/** Coming back to the page: a context lost in the background gets another go. */
const wakeAfresh = () => {
  if (document.hidden) return;
  isUnavailable = false;
  // The copies may have been dropped with it.
  lastDrawn = "";
  wake();
};

/**
 * Wake whenever the disc may have begun to move. Its travel is inline styles,
 * class-driven transitions on it or a layer above it, or it arriving at all -
 * so those are watched, rather than the disc being measured every frame.
 */
const watch = (root: HTMLElement): (() => void) => {
  const concernsSun = (node: Node): boolean => {
    const sun = findSun();
    return !!sun && (node === sun || node.contains(sun));
  };
  const observer = new MutationObserver((mutations) => {
    if (mutations.some(({ target }) => concernsSun(target))) wake();
  });
  observer.observe(root, {
    subtree: true,
    childList: true,
    attributes: true,
    attributeFilter: ["style", "class"],
  });
  const onMotion = (event: Event) => {
    if (event.target instanceof Node && concernsSun(event.target)) wake();
  };
  const motionEvents = [
    "transitionstart",
    "transitionend",
    "animationstart",
    "animationend",
  ];
  for (const type of motionEvents) root.addEventListener(type, onMotion);
  window.addEventListener("resize", wake);
  document.addEventListener("visibilitychange", wakeAfresh);
  return () => {
    observer.disconnect();
    for (const type of motionEvents) root.removeEventListener(type, onMotion);
    window.removeEventListener("resize", wake);
    document.removeEventListener("visibilitychange", wakeAfresh);
  };
};

/** The present day's sky, or null at night. Called with every sky update. */
export const setLivingSkyDay = (
  sky: DaySky | null,
  dusk = 0,
  date = new Date(),
) => {
  if (!sky) {
    day = null;
    shown = null;
    markLit(false);
    // The night needs no painter; morning makes a new one.
    dropPainter();
    return;
  }
  day = {
    palette: livingSkyPalette(
      sky.colors,
      sky.accents.horizonGlow,
      sky.accents.cloudShade,
    ),
    dusk,
    seed: livingSkySeed(date),
  };
  wake();
};

/** How far the drag leans the sky: 1 the evening, -1 the zenith, 0 now. */
export const setLivingSkyLean = (towards: number) => {
  if (towards === lean) return;
  lean = towards;
  wake();
};

const rest = () => {
  if (frame !== undefined) cancelAnimationFrame(frame);
  frame = undefined;
  stopWatching?.();
  stopWatching = null;
  watchedRoot = null;
  dropPainter();
  isUnavailable = false;
  sunAt = null;
  power = 0;
  shownLean = lean;
};

/** Show the sky on a canvas; returns the way to stop. */
export const showLivingSkyOn = (canvas: HTMLCanvasElement): (() => void) => {
  window.clearTimeout(restTimeout);
  surfaces.add(canvas);
  const root = appRootOf(canvas);
  if (root && root !== watchedRoot) {
    stopWatching?.();
    stopWatching = watch(root);
    watchedRoot = root;
  }
  if (day && painter && lastDrawn) {
    // A picture exists already: start on it, so a surface fading in over
    // another one shows the same clouds from its first frame.
    copyPicture(canvas, painter);
  }
  wake();

  return () => {
    surfaces.delete(canvas);
    if (surfaces.size > 0) return;
    root?.classList.remove(LIVING_SKY_CLASS);
    restTimeout = window.setTimeout(rest, REST_MS);
  };
};
