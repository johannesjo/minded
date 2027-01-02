# MindedWidget - the iOS companion sun (WidgetKit)

This is the iOS implementation of the home-screen **companion sun** - "option 1"
from `docs/ios-platform-fit.md` and the WidgetKit twin of the Android App Widget
(`android/.../widget/MyAppWidget.kt`). It is **presence and invitation, never an
interrupt**: it never detects, blocks, or fires on its own. Tapping it opens the app
and runs the _same_ interaction overlay as tapping the in-app dashboard sun.

Two faces, one widget (mirroring Android's responsive faces):

- **`systemSmall`** - the wordless floating sun: warm by day, the cool moon by night.
- **`systemMedium`** - the prompt card: a miniature still of the in-app intervention
  screen (the app's time-of-day sky, one quiet serif line stepping every 15 minutes
  through the waking day, the sun beneath it). At night the moon carries the card
  alone. Tapping lands on the exact interaction whose line is showing.

See `docs/sun-companion-widget.md` for the full spec and the shared architecture,
and `docs/widget-prompts-concept.md` for the card's rationale and guardrails.

## How it works

```
[home-screen sun widget]  --tap (minded://sun)-->  app opens
        (this folder)                                   |
   SceneDelegate (openURLContexts) posts "OPEN_SUN"     |
                                                         v
   MainViewController sets WebView hash = "/?sun=open"   |
                                                         v
        [MainWrapper reads ?sun=open]  → setIsShowQuestionOverlay(true)
              (shared web, already built - RouteCmp.tsx)
```

The web side already consumes `?sun=open` and `&widgetLine=…` (both ship on Android
today), so the only iOS-specific parts are: this SwiftUI widget, the `minded://` URL
scheme (already registered in `App/Info.plist`), and the small native edits in
`App/SceneDelegate.swift` + `App/MainViewController.swift`.

The prompt card carries the exact line it is showing as `minded://sun?line=…`.
`SceneDelegate.encodedWidgetLine` re-encodes it to alphanumerics+`%` (the iOS twin of
Android's intent-extra allow-list: `minded://` is open to any app and the hash is set
via a JS string literal, so nothing that could break out of it may pass), and the
shell appends it to the hash as `&widgetLine=…` on both the cold (user script) and
warm (notification) paths. The exact-pool match stays on the web (`matchWidgetLine`);
an unknown line falls through to the normal open.

## Files in this folder

- `MindedWidget.swift` - the `@main` widget bundle, `StaticConfiguration`, timeline
  provider (every face change pre-placed as an entry with `.atEnd`: quarter-hour
  prompt steps by day, three wordless entries across the night - nightfall,
  deep night, then the blue hour), the two faces (`SunOnly`, `PromptCard`), and the `minded://sun` `widgetURL`.
- `CompanionSun.swift` - the SwiftUI sun/moon. The day sun is drawn with radial
  gradients ported 1:1 from the two Android day vectors
  (`ic_sun_widget_day{,_on_sky}.xml`); the night moon is drawn the same way from
  `ic_sun_widget_night.xml`. It draws both faces and turns between them on
  `isNight` (the moon fades in over the opaque sun - one disc, never two), and
  `onOwnSky` picks the
  bloom's colour: white on the prompt card (the app paints its own sky there, so
  the in-app halo rule applies) and amber on the small widget, which floats on the
  user's wallpaper. See `docs/sun-halo.md`.
- `SunWidgetPhase.swift` - the pure, clock-driven day/night decision (the Swift twin
  of the Android `SunWidgetPhase.kt`): the sun by day, the moon by night, by the real
  sun (`WidgetSun`; the local hour only as the no-location fallback) - **not** the
  system colour scheme.
- `WidgetSky.swift` - the card's time-of-day sky (the Swift twin of `WidgetSky.kt`),
  stepping through the app's ambient keyframes as the real sun moves.
- `WidgetStars.swift` - the night card's stars, with the constellation of the season
  among them (the Swift twin of `WidgetStars.kt`). Drawn at the card's own size over
  the baked sky, so nothing is stretched; the figures come from the app's
  `sky/constellations.ts` and `widgetSolarMirror.test.ts` pins them.
- `WidgetSun.swift` - the true sky: the Swift port of the app's `solarSky.ts`, so the
  moon, the dark sky and the wordless card arrive at the real dusk, like the app.
  `WidgetTimeZones.swift` is its generated time zone → place table (regenerate with
  `extension/scripts/generate-timezone-coordinates.mjs`; `widgetSolarMirror.test.ts`
  pins both to the TS).
- `Newsreader-Regular.ttf` - the app's serif voice, pinned to a static Regular from
  the web font by `scripts/gen_widget_font.py`, registered via `UIAppFonts`.
- `WidgetPrompts.swift` - the curated waking-hours prompt pool and the deterministic
  15-minute-slot rotation (the Swift twin of `WidgetPrompts.kt`; the jest parity test
  `widgetPromptsMirror.test.ts` pins both to the TS pools and to each other).
- `Assets.xcassets` - the eight card-sized sky renders (dawn → dusk, nightfall,
  night, blue hour), generated (dithered at target
  size, same colours as the app and Android) by `android/tools/gen_loading_sky.py`.
- `Info.plist` - the WidgetKit extension Info.plist.

The sun and the moon are both drawn with SwiftUI gradients; only the card skies ship
as images. The asset catalog is bundled into the `.appex` - no App Group, so this is
still not shared *app data*, just resources compiled into the widget.

## Adding the target

**CI already does this.** The _iOS TestFlight_ workflow runs
`scripts/add_widget_target.rb` (Option A below) before `pod install`, so every
TestFlight archive embeds the widget - no action needed to ship it. The sections
below are for wiring it into a checked-in `project.pbxproj` (run the script once
locally and commit the diff) or for doing it by hand in Xcode.

The source files are ready, but a **new app-extension target** must be created that
builds and embeds them. Two equivalent one-time paths - pick one:

### Option A - programmatic (`xcodeproj` gem, works on Linux/CI)

```bash
gem install xcodeproj            # one-time
ruby scripts/add_widget_target.rb   # from extension/ios/App/
```

`scripts/add_widget_target.rb` adds the `MindedWidget` app-extension target with the
settings below, embeds it into `App`, and is idempotent (a no-op once the target
exists). This is the path RELEASING.md endorses for wiring it in without a Mac.
Like the widget Swift, the script was written without a macOS/Xcode build available,
so **treat the first `xcodebuild`/Xcode build as the real verification** - review the
resulting `project.pbxproj` diff before committing.

### Option B - Xcode GUI

Editing `project.pbxproj` by hand is error-prone, so use the GUI rather than a manual
edit. One-time setup:

1. **File ▸ New ▸ Target… ▸ Widget Extension.**
   - Product name: `MindedWidget`
   - Uncheck **Include Live Activity** and **Include Configuration App Intent**
     (we use a plain `StaticConfiguration`).
   - Embed in the `App` target when prompted.
2. Xcode generates placeholder `MindedWidget.swift`/`Info.plist` and asset files in a
   new group. **Delete the generated files** and instead **Add Files…** everything in
   this folder (the five `.swift` files, `Assets.xcassets`, and `Info.plist`), with
   **Target Membership = MindedWidget**. The `.xcassets` catalog must be in the
   target's **Copy Bundle Resources** phase (Xcode does this automatically for asset
   catalogs).
3. Target settings for `MindedWidget`:
   - **Bundle Identifier:** `com.minded.app.widget` (must be the app id +
     `.something`; the app is `com.minded.app`).
   - **Deployment Target:** iOS 16.0 (matches the app).
   - **Signing:** same team as the app (`363FAFK383`).
4. Build & run the **App** scheme on a device/simulator.

No special entitlement and no App Group is required - the widget only carries a deep
link, it shares no data with the app.

## Verify

1. `cd extension && npm run buildIOS` then `npx cap sync ios` (bundles the shared web
   shell into the iOS app).
2. Run the app once so the widget extension installs.
3. Long-press the Home Screen ▸ **+** ▸ search "minded" ▸ add the small sun and the
   medium card; and on the Lock Screen (Customize ▸ add widget) the circular sun.
4. **Tap the sun** → the app opens and the sun interaction begins, exactly like
   tapping the in-app dashboard sun. Tap again while the app is already open (warm
   start) → it should re-open the overlay too.
5. **Tap the card** → the interaction opens on the exact line the card was showing
   (a NOTICE cue → that NOTICE screen, a "How about…" line → that ACTION_ADVICE),
   on both cold and warm starts.
6. Confirm day/night tracks the **real sun, not the theme**: set the device time
   past today's dusk (in a placed time zone, e.g. Europe/Berlin - in June that's
   ~22:00, in December ~16:30) and check the sun gives way to the moon and back,
   in step with the app - and that the card's sky steps through the day and goes
   wordless at night. Toggling system Dark Mode alone must _not_ change any of it.
   Wait across a quarter hour with the card visible: the line should cross-fade.
   Watch the dusk (and dawn) entry change with both widgets on screen: the sun
   must turn into the moon as **one disc** over ~1.6 s - the moon fading in over a
   sun that stays solid, never two discs dissolving through each other or a
   translucent dip - and the leaving moon keeps its phase as it fades at dawn.
   About an hour after dusk the card's warm nightfall horizon gives way to the
   deep night sky, and some 40 minutes before dawn that to the blue hour.
7. On iOS 18+, check both faces under a **tinted and a clear Home Screen**
   (long-press ▸ Edit ▸ Customize): there the sky is dropped and the sun becomes the
   monochrome `SunGlyph` (a solid disc by day, a hollow one at night), with the line
   in the system's tint; at the dusk/dawn change the glyph turns too, one glyph
   easing into the other. Check StandBy (landscape, charging) with the small sun too.
8. The card's line should be set in **Newsreader** (the app's serif), not New York -
   if it isn't, the font didn't register (`UIAppFonts` / the target's resources).

You can validate the _shared_ trigger with zero native build in the browser
extension: `npm start`, then load `#/?sun=open`.

## Lock Screen, tinted and clear Home Screens: the glyph

Accessory widgets (the Lock Screen's `accessoryCircular`) render in the system's
_vibrant_ mode, and a tinted or clear Home Screen (iOS 18) in _accented_ mode. Both
discard colour and rebuild the view from its **alpha channel** - the colour sun's
near-opaque disc + low-alpha bloom would collapse to a flat tinted blob. So those
modes draw `SunGlyph` instead: a solid disc inside a faint ring by day, a hollow,
faintly filled disc at night - the one shift everyone reads as the world, at the
same 2/3-of-the-tile size as the colour sun. The card keeps its line over the
glyph, without the sky (the system removes it there anyway).

## Cold-start open + the launch fade

A **cold** widget launch opens the sun **synchronously, in the first render**. The
scene delegate flags the launch (`minded://sun` in the connection options →
`MainViewController.launchedFromSunWidget`), and `MainViewController.capacitorDidLoad()`
injects an `.atDocumentStart` user script that sets the `?sun=open` hash _before_ the
web bundle evaluates - so `RouteCmp` reads it at mount and the interaction overlay is
in the very first paint, with no dashboard frame flashing past first. The
`handleOpenSun`/`applyPendingOpenSun` retry (holding the flag across
`willEnterForeground` / `didBecomeActive`) is the path for **warm re-taps** (app
already running); iOS never delivers a cold launch's URL that way.

On top of that, every cold launch - the widget's and a plain one alike - **fades**
in softly rather than hard-cutting. The launch screen is the app's own loading sky
(`App/Assets.xcassets/LaunchSky`, the same dithered renders as Android's
`loading_sky_light`/`_dark`, by system appearance - generated by
`android/tools/gen_loading_sky.py`) with no disc on it, and `installLaunchFade`
holds that same image over the loading WebView, so the system launch screen is
replaced without a visible swap. It eases out on the real first paint: the web
posts a `mindedSunReady` message once its first surface - dashboard, onboarding, or
the pause - has painted (see `MainIOS`), which is accurate where page-load progress
is not (it only signals resources finished, not render). A hard timeout always
clears the overlay, so a stalled or silent load can never strand the launch sky on
top. A launch screen can only follow the system appearance while the app's sky
follows the clock, so `index.html`'s first script posts the sky it is really
painting (`mindedLoadingSky`) and the held sky turns to that face early
(`turnLaunchSky`) - Light mode at 23:00 doesn't hold a morning sky until the end.
The held sky also takes the touches, so a tap can't reach the app it still hides.
From the widget that reads as: the system's launch zoom carries the widget's sun
out, and the app's sun fades in where the pause holds it - a fade rather than a
morph (a static launch screen can't know where the sun will be), but one sun,
never a logo disc in between. The fade timing wants one pass on a device.

> Note: these native files were written without a Mac. CI compiles and signs them on
> every push to `main`, but they have not yet been run on a device - treat the first
> TestFlight install as the real verification.
