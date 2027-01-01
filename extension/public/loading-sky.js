// The loading sky: what stands on screen before the app's JS and CSS are in.
//
// A classic, render-blocking script, so the right sky is there on the very
// first frame: dawn at dawn, blue in the blue hour, night at night, and nothing left to jump when the
// app mounts over it.
//
// - In the <head> (the app's own pages) it paints <html>.
// - Below #minded-6622 (the Android overlay pages) it sets that element's sky.
//
// Why a file instead of an inline <script>: the extension's pages inherit the
// MV3 CSP (`script-src 'self'`), which forbids inline scripts. Living in
// public/ means it's copied verbatim and served from the page's own origin.
//
// It can't import anything, so the two things it repeats are pinned by
// skyNightCache.test.ts: the day's palette (src/shared/skyTimeline.ts) and the
// shape of what the app leaves behind (src/shared/sky/skyNightCache.ts).
(function () {
  // The palette's keyframes, top to horizon, and where each colour stands (%).
  var DAY = [
    // dawn
    [
      6,
      "8d9fd4 94a4d7 99a8d9 a1aedb a9b4de b2b9e0 bcbee0 c7c2de d2c6dc dcc8d8 e4c9d4 ebcacf f0cac9 f2cac5 fcc6ac",
    ],
    // morning
    [
      9,
      "82b5ec 89b9ed 8fbdee 97c2f0 9fc7f1 a8ccf2 b2d1f3 bbd5f3 c5d9f2 cddcf0 d6deee dde0ea e3e0e6 e7e0e2 fbdccb",
    ],
    // toward midday
    [
      11,
      "7ab3ec 81b7ed 86baef 8dbef0 95c3f2 9ec8f3 a7ccf4 b0d0f5 b9d5f6 c2d8f6 cadbf6 d1ddf6 d7dff5 dbdff4 efe1f0",
    ],
    // midday
    [
      13,
      "72b0ec 78b4ed 7db7ee 84bbf0 8bc0f1 93c5f3 9bc9f4 a3cef5 acd2f6 b3d6f6 bad9f6 c0dcf7 c6dff7 c9e0f7 d9e7f6",
    ],
    // toward afternoon
    [
      14.25,
      "7aaee9 81b2ea 87b5eb 8fb9ed 98beee a2c3ef abc7f0 b6cbf0 c0d0f1 cad3f0 d2d6f0 d9d8ef ded9ee e1daed efdbe8",
    ],
    // afternoon
    [
      16.5,
      "82ade4 8ab1e5 91b5e6 9abae8 a5bfe9 b0c4e9 bbc8e8 c6cbe6 d2cfe3 ddd1de e5d2d9 ecd2d2 f1d2cb f4d1c5 fdcaa2",
    ],
    // dusk
    [
      19,
      "7a88c8 848dca 8c91cc 9696cf a39cd1 afa1d1 bba5ce c7a8ca d3abc4 ddadbc e6afb4 ecb0ad f1b1a5 f4b1a0 fdb480",
    ],
  ];
  var STOPS = [0, 6, 12, 18, 24, 30, 36, 42, 48, 54, 60, 66, 72, 76, 100];

  var now = new Date();
  // The first launch: no sun to go by yet, just the clock.
  var hour = now.getHours() + now.getMinutes() / 60;
  var night = hour >= 19 || hour < 6;
  var twilight = 0;
  try {
    var c = JSON.parse(localStorage.getItem("minded-sky-night") || "null");
    var since = c ? now.getTime() - c.from : -1;
    // The sun keeps nearly the same hours from day to day, so an older answer
    // is still read, at the same time of day, for a month.
    if (since >= 0 && since < 30 * 86400000) {
      since %= c.to - c.from;
      night = c.nights.some(function (n) {
        return c.from + since >= n[0] && c.from + since < n[1];
      });
      var at = since / c.hoursStepMs;
      hour = c.hours[Math.round(at)];
      if (night && c.twilights) {
        // Read between two answers: the light goes quickly. Across the turn
        // itself there is only the night's side of it to go by.
        var before = c.twilights[Math.floor(at)];
        var after = c.twilights[Math.ceil(at)];
        twilight =
          before && after
            ? before + (after - before) * (at % 1)
            : Math.max(before, after);
      }
    }
  } catch (e) {
    /* no storage, or an older app's answer: what we have by now will do */
  }

  var root = document.documentElement;
  var wrapper = document.getElementById("minded-6622");
  if (night) {
    (wrapper || root).classList.add(
      wrapper ? "minded-6622-dark" : "minded-loading-dark",
    );
    (wrapper || root).style.setProperty("--night-twilight", twilight);
  } else {
    var i = 1;
    while (i < DAY.length - 1 && hour > DAY[i][0]) i++;
    var from = DAY[i - 1];
    var to = DAY[i];
    var mix = (hour - from[0]) / (to[0] - from[0]);
    mix = Math.min(1, Math.max(0, mix));
    var channel = function (hex, at) {
      return parseInt(hex.slice(at, at + 2), 16);
    };
    var toColors = to[1].split(" ");
    var sky = from[1].split(" ").map(function (a, n) {
      var rgb = [0, 2, 4].map(function (at) {
        var start = channel(a, at);
        return Math.round(start + (channel(toColors[n], at) - start) * mix);
      });
      return "rgb(" + rgb.join(", ") + ") " + STOPS[n] + "%";
    });
    sky =
      "linear-gradient(to bottom var(--sky-interpolation,), " +
      sky.join(", ") +
      ")";
    if (wrapper) wrapper.style.setProperty("--day-sky-base", sky);
    else root.style.background = sky;
  }

  // iOS holds its launch picture over this page until the app paints, and that
  // can only follow the phone's light/dark setting - so name the sky this
  // really is, and it turns to match early (MainViewController's turnLaunchSky).
  try {
    window.webkit.messageHandlers.mindedLoadingSky.postMessage(
      night ? "dark" : "light",
    );
  } catch (e) {
    /* not iOS, or the launch sky has already eased out */
  }
})();
