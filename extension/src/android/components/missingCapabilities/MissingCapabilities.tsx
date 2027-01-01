import {
  createMemo,
  createSignal,
  Match,
  onCleanup,
  onMount,
  Show,
  Switch,
} from "solid-js";
import type { JSX } from "solid-js";
import styles from "./MissingCapabilities.module.scss";
import {
  ANDROID_EV_RESUME,
  androidInterface,
} from "@src/dataInterface/android/androidInterface";
import { safeJsonParse } from "@src/util/safeJsonParse";
import Btn from "@src/shared/components/ui/Btn";
import { Reveal } from "@src/shared/components/ui/Reveal";
import { companionWord } from "@src/shared/addWrapperClasses";

// Capabilities minded cannot run without. Usage-access and battery-optimization
// are advisory - they improve detection reliability but must NOT block
// onboarding completion or the "fully configured" state - so they are
// intentionally excluded here while still being surfaced as fixable cards below.
export const REQUIRED_CAPABILITIES = ["Accessibility", "SystemAlertWindow"];

// Advisory capabilities - granting them improves detection reliability, but
// minded works without them (accessibility + overlay are enough). They are
// rendered below the required ones and clearly flagged as optional so users
// don't mistake them for mandatory setup steps.
const OPTIONAL_CAPABILITIES = ["UsageStats", "BatteryOptimization"];

const readMissingCapabilities = (): string[] =>
  safeJsonParse<string[]>(androidInterface.getMissingCapabilities(), []);

/** Whether the optional step would have anything to show. */
export const hasMissingOptionalCapability = (): boolean =>
  readMissingCapabilities().some((c) => OPTIONAL_CAPABILITIES.includes(c));

// How long a granted card takes to glide out. Matches --dur-soft so the JS
// unmount lines up with the CSS collapse - the card finishes easing away exactly
// as we drop it from the list (and as 0ms under reduced-motion, it's instant).
const EXIT_MS = 480;

export const MissingCapabilityView = (props: {
  onAllConfigured?: () => void;
  onPermissionDenied?: () => void;
  // When true, show only the required capabilities (accessibility + overlay) and
  // gate onAllConfigured on them. Used by the first onboarding permission step so
  // the optional extras don't crowd the first impression or block completion.
  requiredOnly?: boolean;
  // When true, show only the advisory capabilities (usage-access,
  // battery-optimization). Used by the dedicated optional onboarding step that
  // follows the required one; never blocks - the user can always continue.
  optionalOnly?: boolean;
}) => {
  const [getIsShowManualInstructions, setIsShowManualInstructions] =
    createSignal<boolean>(false);

  const [getMissingCapabilities, setMissingCapabilities] = createSignal<
    string[]
  >([]);

  // Capabilities just granted and now gliding out: kept mounted so the
  // collapse/fade can play (see EXIT_MS), then dropped from the list.
  const [getExiting, setExiting] = createSignal<Set<string>>(new Set());
  let t0: NodeJS.Timeout | undefined;

  // Pending exit/advance timers, cleared on unmount so a late tap (e.g. "maybe
  // later" mid-animation) can't fire onAllConfigured after we've navigated away.
  const timers = new Set<NodeJS.Timeout>();
  const later = (fn: () => void, ms: number) => {
    const id = setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  };

  const refreshMissingCapabilities = () => {
    const mc = readMissingCapabilities();

    // Cards for just-granted capabilities glide out instead of vanishing: keep
    // them mounted via the exiting set so the CSS collapse can run, then drop
    // them once it has finished (EXIT_MS).
    const newlyGranted = getMissingCapabilities().filter(
      (c) => !mc.includes(c),
    );
    if (newlyGranted.length) {
      setExiting((prev) => new Set([...prev, ...newlyGranted]));
      later(() => {
        setExiting((prev) => {
          const next = new Set(prev);
          newlyGranted.forEach((c) => next.delete(c));
          return next;
        });
      }, EXIT_MS);
    }

    // A capability that's missing again before its exit finished (granted then
    // re-revoked within EXIT_MS) must leave the exiting set at once, so it shows
    // straight away instead of staying collapsed - a re-revoke must not hard-pop.
    // Keeps the invariant: exiting ⊆ not-currently-missing.
    setExiting((prev) =>
      [...prev].some((c) => mc.includes(c))
        ? new Set([...prev].filter((c) => !mc.includes(c)))
        : prev,
    );

    setMissingCapabilities(mc);

    // On the auto-advancing screens, hold the navigation until the last card has
    // finished gliding out, so completing the step never cuts the animation off.
    // Capture the callback now (synchronously) so the deferred timer doesn't read
    // props after the fact.
    const onAllConfigured = props.onAllConfigured;
    const finishAfterExit = () =>
      newlyGranted.length
        ? later(() => onAllConfigured?.(), EXIT_MS)
        : onAllConfigured?.();

    // Optional step never auto-concludes. Granting one advisory permission must
    // not skip past the other (devices vary in which of the two start missing),
    // and even granting all of them leaves the user here to move on at their own
    // pace via Continue - which is always available, since nothing blocks.
    if (props.optionalOnly) return;

    // Onboarding (requiredOnly) surfaces a Continue button instead of
    // auto-advancing: granting the required permissions must not skip past the
    // optional/recommended ones before the user can act on them. Elsewhere
    // (e.g. the dashboard banner) the view still auto-closes once everything
    // is resolved.
    if (mc.length === 0 && !props.requiredOnly) {
      finishAfterExit();
    }
  };

  onMount(() => {
    refreshMissingCapabilities();

    const resumeHandler = () => {
      refreshMissingCapabilities();
    };
    window.addEventListener(ANDROID_EV_RESUME, resumeHandler);

    onCleanup(() => {
      window.removeEventListener(ANDROID_EV_RESUME, resumeHandler);
    });
  });

  const isExiting = (cap: string) => getExiting().has(cap);

  // A card stays on screen while its capability is still missing or mid-exit.
  const isVisible = (cap: string) =>
    getMissingCapabilities().includes(cap) || isExiting(cap);

  const hasOptionalVisible = () =>
    OPTIONAL_CAPABILITIES.some((c) => isVisible(c));

  const onMissingCapabilityClick = (capability: string) => {
    if (capability === "Accessibility") {
      t0 = setTimeout(() => setIsShowManualInstructions(true), 1000);
    }
    androidInterface.onMissingCapabilityClick(capability);
  };

  onCleanup(() => {
    window.clearTimeout(t0);
    timers.forEach((id) => clearTimeout(id));
    timers.clear();
  });

  // Wraps each permission card in a collapsing slot so granting it glides the
  // card away (and eases the cards below up) instead of a hard pop.
  const PermissionCard = (cardProps: {
    capability: string;
    children: JSX.Element;
  }) => (
    <Show when={isVisible(cardProps.capability)}>
      <div
        classList={{
          [styles.cardSlot]: true,
          [styles.cardSlotExiting]: isExiting(cardProps.capability),
        }}
      >
        <div>{cardProps.children}</div>
      </div>
    </Show>
  );

  const AccessibilityAsk = () => (
    <>
      <p class={styles.permissionText}>
        <em>minded</em> uses accessibility capabilities only to notice which app
        is in the foreground: the moment you’ve opened one of the apps you
        chose. Nothing else is read.
      </p>
      <Btn onClick={() => onMissingCapabilityClick("Accessibility")}>
        Enable Accessibility Service
      </Btn>

      {/* The step people most often get lost in: the system list is long and
          phones file downloaded apps under different names, so say exactly
          where to look. */}
      <Reveal isOpen={getIsShowManualInstructions()}>
        <p class={styles.smallText}>
          Can’t find it? In Accessibility, look under <em>Downloaded apps</em>{" "}
          or <em>Installed apps</em>, open <em>minded</em> and switch it on.
        </p>
        <p class={styles.smallText}>
          If it’s on but nothing happens, switching it off and on again usually
          helps.
        </p>
      </Reveal>
    </>
  );

  const OverlayAsk = () => (
    <>
      <p class={styles.permissionText}>
        The overlay permission lets the {companionWord()} appear over that app.
        Your phone may call it “display over other apps” or “appear on top”.
      </p>
      <Btn onClick={() => onMissingCapabilityClick("SystemAlertWindow")}>
        Enable Overlay Permission
      </Btn>
    </>
  );

  const PrivacyNote = () => (
    <p class={styles.privacyNote}>
      Everything stays on your device. Nothing is ever sent anywhere.
    </p>
  );

  // Setup asks for one thing at a time: the first permission still missing,
  // the next once that one has faded away, and then only the way on.
  const getRequiredBeat = createMemo(
    () => REQUIRED_CAPABILITIES.find((c) => isVisible(c)) ?? "granted",
  );

  const RequiredSetup = () => (
    <Show when={getRequiredBeat()} keyed>
      {(beat) => (
        <div
          class={`${styles.beat} pageTransitionIn`}
          classList={{ [styles.beatLeaving]: isExiting(beat) }}
        >
          <Switch>
            <Match when={beat === "Accessibility"}>
              <div class={`txtBig ${styles.heading}`}>
                First, let the {companionWord()} notice when you open those
                apps.
              </div>
              <AccessibilityAsk />
            </Match>
            <Match when={beat === "SystemAlertWindow"}>
              <div class={`txtBig ${styles.heading}`}>
                Let the {companionWord()} meet you in those apps.
              </div>
              <OverlayAsk />
            </Match>
            <Match when={beat === "granted"}>
              <div class="txtBig" role="status">
                That’s all it needs.
              </div>
            </Match>
          </Switch>

          {/* Once everything is granted there is nothing left to decline. */}
          <div class={styles.footerBtn}>
            {beat === "granted" ? (
              <Btn big onClick={() => props.onAllConfigured?.()}>
                continue
              </Btn>
            ) : (
              <Btn plain onClick={() => props.onPermissionDenied?.()}>
                maybe later
              </Btn>
            )}
          </div>
          <Show when={beat === "Accessibility"}>
            <PrivacyNote />
          </Show>
        </div>
      )}
    </Show>
  );

  return (
    <div class={styles.container + " pageTransitionIn"}>
      <div class={styles.innerContainer}>
        <Show when={!props.requiredOnly} fallback={<RequiredSetup />}>
          <div class="txtBig">
            {props.optionalOnly ? (
              <Show when={hasOptionalVisible()} fallback="That’s everything.">
                Optional: these help the {companionWord()} appear more reliably.
              </Show>
            ) : (
              <>
                Two permissions let the {companionWord()} meet you in the apps
                you chose: one to notice the moment, one to appear in it.
              </>
            )}
          </div>
          <Show when={!props.optionalOnly}>
            <PermissionCard capability="Accessibility">
              <AccessibilityAsk />
            </PermissionCard>
            <PermissionCard capability="SystemAlertWindow">
              <OverlayAsk />
            </PermissionCard>
          </Show>
          {/* Setup defers these to a step of their own (optionalOnly), so a
              first-run user never meets all four at once. They also surface via
              the dashboard's missing-permissions banner. */}
          <Show when={hasOptionalVisible()}>
            <div class={styles.optionalSection}>
              {!props.optionalOnly && (
                <p class={styles.optionalHeading}>
                  Recommended. <em>minded</em> already works with the
                  permissions above; these only make it more reliable.
                </p>
              )}
              <PermissionCard capability="UsageStats">
                <p class={styles.permissionText}>
                  <em>minded</em> uses usage access only as a second way to
                  notice which app is in the foreground. It helps with apps that
                  take long to load.
                </p>
                <Btn
                  outline
                  onClick={() => onMissingCapabilityClick("UsageStats")}
                >
                  Enable Usage Access
                </Btn>
              </PermissionCard>
              <PermissionCard capability="BatteryOptimization">
                <p class={styles.permissionText}>
                  Battery optimization can quietly stop <em>minded</em> in the
                  background, and then the {companionWord()} no longer appears.
                </p>
                <Btn
                  outline
                  onClick={() =>
                    onMissingCapabilityClick("BatteryOptimization")
                  }
                >
                  Disable Battery Optimization
                </Btn>
              </PermissionCard>
            </div>
          </Show>

          {/* The optional step never blocks: its always-available continue is
              the skip, so it has no declining opt-out. */}
          <div class={styles.footerBtn}>
            {props.optionalOnly ? (
              <Btn big onClick={() => props.onAllConfigured?.()}>
                continue
              </Btn>
            ) : (
              <Btn plain onClick={() => props.onPermissionDenied?.()}>
                maybe later
              </Btn>
            )}
          </div>
          <PrivacyNote />
        </Show>
      </div>
    </div>
  );
};
