import { LivingSky } from "@src/shared/sky/livingSky/LivingSky";
import RoutesCmp from "@src/shared/RouteCmp";
import { createSignal, onCleanup, onMount } from "solid-js";
import {
  ANDROID_EV_RESUME,
  ANDROID_EV_START,
  ANDROID_EV_STOP,
  androidInterface,
} from "@src/dataInterface/android/androidInterface";
import { REFRESH_DASHBOARD_EV } from "@src/ev.const";
import {
  markAppForegrounded,
  reGreetAfterRealLook,
} from "@src/shared/components/dashboard/greetingMemory";
import {
  addWrapperClasses,
  companionWord,
  setIsDarkModeIfApplies,
} from "@src/shared/addWrapperClasses";
import { safeJsonParse } from "@src/util/safeJsonParse";
import { SyncData } from "@src/dataInterface/syncData";
import { getSyncData } from "@src/dataInterface/commonSyncDataInterface";
import { OnboardingAndroid } from "@src/android/components/onboardingAndroid/OnboardingAndroid";
import {
  MissingCapabilityView,
  REQUIRED_CAPABILITIES,
} from "@src/android/components/missingCapabilities/MissingCapabilities";
import { readIsWidgetPlaced } from "@src/android/util/widgetPlacement";
import {
  DetectionHealth,
  isDetectionSilent,
  parseDetectionHealth,
} from "@src/android/util/detectionHealth";
import { Ico } from "@src/shared/components/ui/Ico";
import Btn from "@src/shared/components/ui/Btn";
import { fadeOutThen } from "@src/util/animation";

// Kept in sync with the `.setupInvitationMsg` opacity transition in
// indexMainAndroid.scss so the element finishes fading before it unmounts.
const INVITE_FADE_MS = 300;
// Second detection-health read after mount (see refresh).
const DETECTION_RECHECK_MS = 2500;

const MainAndroid = () => {
  const [getMissingCapabilities, setMissingCapabilities] = createSignal<
    string[]
  >([]);
  // Whether the accessibility service is actually bound - not merely enabled.
  // Starts as "watching" so the quiet line can never flash before the first
  // native read (see detectionHealth.ts).
  const [getDetectionHealth, setDetectionHealth] =
    createSignal<DetectionHealth>({
      accessibilityEnabled: true,
      serviceConnected: true,
    });
  const readDetectionHealth = () =>
    setDetectionHealth(
      parseDetectionHealth(androidInterface.getDetectionHealth?.()),
    );
  let detectionRecheckT: NodeJS.Timeout | undefined;
  const [getIsShowOnboarding, setIsShowOnboarding] = createSignal(false);
  const [getIsShowMissingCapabilities, setIsShowMissingCapabilities] =
    createSignal(false);
  // Setup deferral state. `getHasBlockedApps` starts true so the invitation
  // never flashes before the first read. `getIsShowSetup` re-opens the setup
  // flow (app picker onwards) from the dashboard invitation. Dismiss is a quiet
  // "not now": it hides the invitation for the current visit and is reset when
  // the user returns to the app (see the resume handler), so it recurs gently
  // and is never a permanent hide that would bury setup.
  const [getHasBlockedApps, setHasBlockedApps] = createSignal(true);
  // The home-screen widget counts as a chosen place too: a widget-only user
  // has told the sun where to appear, so the setup invitation must not keep
  // re-offering forever. Starts true (like getHasBlockedApps) so the
  // invitation never flashes before the first read.
  const [getIsWidgetPlaced, setIsWidgetPlaced] = createSignal(true);
  const [getIsShowSetup, setIsShowSetup] = createSignal(false);
  const [getIsInviteDismissed, setIsInviteDismissed] = createSignal(false);
  const [getIsInviteDismissing, setIsInviteDismissing] = createSignal(false);
  // Onboarding has just offered the optional permissions on their own step, so
  // the dashboard it lands on must not ask again straight away. Rests until the
  // next return to the app, like the invitation's dismiss.
  const [getIsOptionalInviteResting, setIsOptionalInviteResting] =
    createSignal(false);

  let dismissT: NodeJS.Timeout | undefined;
  const dismissInvite = () => {
    setIsInviteDismissing(true);
    dismissT = setTimeout(() => setIsInviteDismissed(true), INVITE_FADE_MS);
  };
  onCleanup(() => clearTimeout(dismissT));

  // Fade the current top-level surface fully out, then run the state change that
  // swaps it - so the leaving surface eases out before the next eases in via its
  // own pageTransitionIn (a clean sequential fade, never a hard cut). The
  // top-level surfaces (missing-capabilities, onboarding/setup, dashboard) share
  // the id below and unmount the instant the signal flips, so the faded node is
  // simply discarded - nothing to reset. The guard stops a second tap stacking a
  // fade mid-flight. (The onboarding→dashboard exit deliberately bypasses this -
  // see onGoDashboard.)
  let isTopLevelLeaving = false;
  const fadeTopLevelThen = (mutate: () => void) => {
    if (isTopLevelLeaving) return;
    isTopLevelLeaving = true;
    fadeOutThen(document.getElementById("minded-6622-coloured-wrapper"), () => {
      isTopLevelLeaving = false;
      mutate();
    });
  };

  onMount(() => {
    addWrapperClasses();
  });

  const refresh = () => {
    setIsDarkModeIfApplies();

    getSyncData().then((syncData: SyncData) => {
      // Only ever *enter* onboarding from here - never leave it. Reaching the
      // optional step marks onboarding complete (so a force-quit won't replay
      // the welcome), yet the flow is still on screen and keeps sending the user
      // out to system settings to grant permissions. Each return fires a
      // resume → refresh; honouring the flag here would tear the flow down and
      // drop the user onto the dashboard mid-step. Leaving is driven only by
      // onGoDashboard.
      if (!syncData.cfg.isOnboardingComplete) {
        setIsShowOnboarding(true);
      }
      setHasBlockedApps((syncData.cfg.blockedApps?.length ?? 0) > 0);
      setIsWidgetPlaced(readIsWidgetPlaced());
    });

    setTimeout(() => {
      setMissingCapabilities(
        safeJsonParse<string[]>(androidInterface.getMissingCapabilities(), []),
      );
      readDetectionHealth();
    });
    // A cold start can race the system re-binding the accessibility service:
    // the first read would say "unbound" for a beat and the line would sit
    // there, stale, until the next resume. Read again shortly after, so a
    // transient state clears itself and the line only stands on a settled fact.
    clearTimeout(detectionRecheckT);
    detectionRecheckT = setTimeout(readDetectionHealth, DETECTION_RECHECK_MS);
  };

  onMount(() => {
    refresh();

    const startHandler = () => {
      // The app is visible again - start (or restart) timing this visible
      // session. onStart, not onResume, so a transient focus flicker (a dialog
      // over the app) doesn't reset the clock mid-session.
      markAppForegrounded();
    };

    const stopHandler = () => {
      // The app is now genuinely hidden (onStop, not onPause) - the moment to
      // re-greet, offscreen. Shared with the iOS shell so the rule can't drift
      // between them (see reGreetAfterRealLook).
      reGreetAfterRealLook();
    };

    const resumeHandler = () => {
      // A fresh return to the app re-offers the (dismissible) setup invitation;
      // the render still gates it on there being no blocked apps.
      setIsInviteDismissed(false);
      setIsInviteDismissing(false);
      setIsOptionalInviteResting(false);
      // Sync any data that changed while away, preserving the current
      // arrangement - the greeting itself was already re-rolled on stop, hidden.
      window.dispatchEvent(new Event(REFRESH_DASHBOARD_EV));
      refresh();
    };
    window.addEventListener(ANDROID_EV_START, startHandler);
    window.addEventListener(ANDROID_EV_STOP, stopHandler);
    window.addEventListener(ANDROID_EV_RESUME, resumeHandler);

    onCleanup(() => {
      clearTimeout(detectionRecheckT);
      window.removeEventListener(ANDROID_EV_START, startHandler);
      window.removeEventListener(ANDROID_EV_STOP, stopHandler);
      window.removeEventListener(ANDROID_EV_RESUME, resumeHandler);
    });
  });

  // Distinguishes a banner that must alarm (a required permission is missing, so
  // minded can't intervene at all) from one that should merely invite (only the
  // advisory extras remain - minded already works).
  const hasMissingRequired = () =>
    getMissingCapabilities().some((c) => REQUIRED_CAPABILITIES.includes(c));

  return (
    <>
      {getIsShowMissingCapabilities() ? (
        <div id="minded-6622-coloured-wrapper" class="pageWrapper">
          <MissingCapabilityView
            onAllConfigured={() =>
              fadeTopLevelThen(() => setIsShowMissingCapabilities(false))
            }
            onPermissionDenied={() =>
              fadeTopLevelThen(() => setIsShowMissingCapabilities(false))
            }
          />
        </div>
      ) : getIsShowOnboarding() || getIsShowSetup() ? (
        <div id="minded-6622-coloured-wrapper" class="pageWrapper">
          <LivingSky />
          <OnboardingAndroid
            initialStep={getIsShowSetup() ? 1 : 0}
            onGoDashboard={() => {
              // Sole exit from the flow: refresh() never lowers this flag (see
              // above), so the onboarding/setup screens stay up until the user
              // actually finishes here. Deliberately NOT fadeTopLevelThen: the
              // flow has already faded its own chrome and glided the ONE disc
              // onto the companion anchor (leaveToDashboard), so fading the
              // wrapper here would take that landed sun down with it and dip
              // the screen to black before the dashboard pops in. The bare swap
              // is seamless instead - both wrappers share the id that paints
              // the sky, the shell sun takes over the disc in place, and the
              // dashboard content eases in via its own pageTransitionIn.
              setIsShowOnboarding(false);
              setIsShowSetup(false);
              setIsOptionalInviteResting(true);
              refresh();
            }}
          />
        </div>
      ) : (
        <RoutesCmp>
          {!getHasBlockedApps() ? (
            !getIsInviteDismissed() &&
            !getIsWidgetPlaced() && (
              <div
                classList={{
                  setupInvitationMsg: true,
                  isDismissing: getIsInviteDismissing(),
                }}
              >
                <div
                  class="setupInvitationMsgText"
                  role="button"
                  tabindex="0"
                  onClick={() => fadeTopLevelThen(() => setIsShowSetup(true))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fadeTopLevelThen(() => setIsShowSetup(true));
                    }
                  }}
                >
                  The {companionWord()} rests here whenever you open{" "}
                  <em>minded</em>. To have it meet you in your apps too, tell it
                  where to appear.
                </div>
                <Btn
                  variant="icon"
                  plain
                  class="setupInvitationMsgClose"
                  aria-label="Dismiss"
                  onClick={dismissInvite}
                >
                  <Ico name="close" />
                </Btn>
              </div>
            )
          ) : /* No apps configured means permissions are moot (nothing to
                intervene on), so the missing-permissions banner is intentionally
                suppressed until at least one app is chosen - the invitation above
                is the single, calm entry point into setup. */
          hasMissingRequired() ? (
            <div
              onClick={() =>
                fadeTopLevelThen(() => setIsShowMissingCapabilities(true))
              }
              class="missingCapabilitiesMsg"
            >
              <em>minded</em> needs a few permissions before it can meet you.
              Tap to finish setting up.
            </div>
          ) : isDetectionSilent(getDetectionHealth()) ? (
            /* Accessibility is switched on, so no permission is "missing" - but
               the service isn't bound, so the sun can't meet the user in any app
               and nothing else would ever say so. Observed fact, present tense,
               and the tap goes to the one place that fixes it (switching the
               service off and on again re-binds it). Re-read on every resume
               (and once more shortly after mount), so it leaves on its own once
               the service is back. Sits above the optional-permissions invite:
               "minded already works" is exactly what isn't true here. */
            <div
              onClick={() =>
                androidInterface.onMissingCapabilityClick("Accessibility")
              }
              class="missingCapabilitiesMsg"
            >
              <em>minded</em> can’t see your apps right now. Tap to switch its
              accessibility service off and on again.
            </div>
          ) : getMissingCapabilities().length > 0 &&
            !getIsOptionalInviteResting() ? (
            // Only the advisory extras are missing → quiet outline, not an
            // alarm: minded already works, so the banner invites rather than
            // warns.
            <div
              onClick={() =>
                fadeTopLevelThen(() => setIsShowMissingCapabilities(true))
              }
              class="missingCapabilitiesMsg missingCapabilitiesMsgSoft"
            >
              Optional permissions can help the {companionWord()} appear more
              reliably. Tap to add them.
            </div>
          ) : null}
        </RoutesCmp>
      )}
    </>
  );
};

export default MainAndroid;
