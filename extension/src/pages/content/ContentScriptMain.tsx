/* @refresh reload */
import { createSignal, JSX, onCleanup, onMount } from "solid-js";
import { InteractionWeb } from "@src/shared/components/interaction/InteractionWeb";
import { LittleSunComponent } from "@src/shared/components/interaction/LittleSun";
import type { LittleSunSize } from "@src/shared/components/interaction/interactionCornerSettle";
import {
  loadDataForHost,
  updateHostsEntry,
  // @ts-ignore
} from "@dataInterface/localDataInterface";
import { getHostFromUrl } from "@src/util/getHostFromUrl";
import { addWrapperClasses } from "@src/shared/addWrapperClasses";
import { updateSyncData } from "@src/dataInterface/commonSyncDataInterface";
import { bro } from "@src/util/browser";
import { SyncData } from "@src/dataInterface/syncData";
import {
  getWebHostSessionTarget,
  isActiveTimerInScope,
} from "@src/util/activeTimerScope";
import { RESET_WEBSITE_USAGE_DURATION_THRESHOLD_MS } from "@src/util/sessionDuration";

export const ContentScriptMain: (props: {
  isShowFullMinderInitially: boolean;
  shadowRoot?: ShadowRoot;
  onTeardownShadow?: () => void;
}) => JSX.Element = (props) => {
  const host = getHostFromUrl(window.location.href);
  const [getIsShowFullMinder, setIsShowFullMinder] = createSignal(
    props.isShowFullMinderInitially,
  );
  // When we switch from the Little Sun back to the full intervention, let the
  // intervention sun glide in from the Little Sun's corner (the reverse of the
  // depart hand-off) instead of popping in. Unset on a first-load full
  // intervention (no Little Sun was on screen to morph from).
  const [getMorphInFromCorner, setMorphInFromCorner] =
    createSignal<LittleSunSize>();

  // Use shadow-aware teardown if available, otherwise fall back to document query
  const teardown = () => {
    if (props.onTeardownShadow) {
      props.onTeardownShadow();
    } else {
      document.getElementById("minded-6622")?.remove();
    }
  };

  // Listen for activeTimer changes from other tabs
  const handleStorageChange = (
    changes: { [key: string]: { newValue?: unknown; oldValue?: unknown } },
    areaName: string,
  ) => {
    if (areaName !== "sync" || !("activeTimer" in changes)) return;

    const newTimer = changes.activeTimer.newValue as SyncData["activeTimer"];
    const oldTimer = changes.activeTimer.oldValue as SyncData["activeTimer"];
    const now = Date.now();
    const target = getWebHostSessionTarget(host);
    const isNewTimerActiveForHost =
      !!newTimer &&
      newTimer.endTS > now &&
      isActiveTimerInScope(newTimer, target, "web");
    // Only a timer that was still running: one that already ran out is
    // cleared by the Little Sun of whichever tab saw it run out, and each tab
    // brings its own pause at its own natural break (naturalBreak.ts) - a
    // clean-up must never pop it into the middle of something elsewhere.
    const wasOldTimerForHost =
      !!oldTimer &&
      oldTimer.endTS > now &&
      isActiveTimerInScope(oldTimer, target, "web");

    if (isNewTimerActiveForHost) {
      // Timer was set (in this or another tab) → show LittleSun
      if (getIsShowFullMinder()) {
        setIsShowFullMinder(false);
      }
    } else if (wasOldTimerForHost && !getIsShowFullMinder()) {
      // Timer was cleared → morph the intervention back out of the Little Sun
      // corner that was showing in this tab.
      setMorphInFromCorner({});
      setIsShowFullMinder(true);
    }
  };

  onMount(async () => {
    addWrapperClasses(props.shadowRoot);

    // Register storage change listener for cross-tab sync
    bro.storage.onChanged.addListener(handleStorageChange);

    if (props.isShowFullMinderInitially) {
      setTimeout(() => {
        updateSyncData({
          lastBlockedTS: Date.now(),
          lastBlockedUrl: window.location.href,
        });
      }, 8000);
    }

    const dataForHost = await loadDataForHost(host);
    const now = Date.now();

    if (
      dataForHost &&
      now - RESET_WEBSITE_USAGE_DURATION_THRESHOLD_MS > dataForHost.lastUsedTS
    ) {
      updateHostsEntry(host, {
        lastUsedTS: now,
        sessionDurationInS: 0,
        pauseDueTS: 0,
      });
    } else if (props.isShowFullMinderInitially) {
      // Whatever pause was due (a chosen time run out) is here now.
      updateHostsEntry(host, { lastUsedTS: now, pauseDueTS: 0 });
    } else {
      updateHostsEntry(host, { lastUsedTS: now });
    }
  });

  onCleanup(() => {
    bro.storage.onChanged.removeListener(handleStorageChange);
  });

  return (
    <>
      {getIsShowFullMinder() ? (
        <InteractionWeb
          host={host}
          onHideAll={teardown}
          shadowRoot={props.shadowRoot}
          morphInFromCorner={getMorphInFromCorner()}
        />
      ) : (
        <LittleSunComponent
          host={host}
          onShowFreshInteraction={(from) => {
            setMorphInFromCorner(from);
            setIsShowFullMinder(true);
          }}
          teardown={teardown}
        ></LittleSunComponent>
      )}
    </>
  );
};
