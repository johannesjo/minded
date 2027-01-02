import { bro } from "@src/util/browser";
import type { Runtime } from "webextension-polyfill";
import {
  getSyncData,
  patchSyncData,
} from "@src/dataInterface/commonSyncDataInterface";
import { formatBadgeTime } from "@src/util/formatTime";
import { SyncData } from "@src/dataInterface/syncData";
import { updateSyncDataField } from "@src/dataInterface/updateSyncDataHelpers";
import { isAddUsageTimeMessage } from "@src/dataInterface/extension/extensionMessages";
import { addUsageTime } from "@src/shared/components/interaction/appUsageOrBrowsingBehavior/usageStats";

let badgeInterval: ReturnType<typeof setInterval> | null = null;
let syncUpdateQueue: Promise<void> = Promise.resolve();

type ActiveTimer = SyncData["activeTimer"];

const enqueueSyncUpdate = (task: () => Promise<void>): Promise<void> => {
  const nextTask = syncUpdateQueue.then(task, task);
  syncUpdateQueue = nextTask.catch(() => undefined);
  return nextTask;
};

function updateBadge(timer: ActiveTimer) {
  if (badgeInterval) {
    clearInterval(badgeInterval);
    badgeInterval = null;
  }

  if (!timer) {
    bro.action.setBadgeText({ text: "" });
    return;
  }

  const isRestOfDay = timer.durationS === -1;

  // Rest-of-day mode: no badge (unlimited time)
  if (isRestOfDay) {
    bro.action.setBadgeText({ text: "" });
    return;
  }

  const tick = () => {
    const now = Date.now();

    if (timer.endTS <= now) {
      bro.action.setBadgeText({ text: "" });
      if (badgeInterval) {
        clearInterval(badgeInterval);
        badgeInterval = null;
      }
      return;
    }

    const seconds = Math.max(Math.floor((timer.endTS - now) / 1000), 0);
    const text = formatBadgeTime(seconds);
    bro.action.setBadgeText({ text });
    bro.action.setBadgeBackgroundColor({ color: "#E8A03E" });
  };

  tick();
  badgeInterval = setInterval(tick, 1000);
}

// Listen for timer changes in storage
bro.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "sync" && changes.activeTimer) {
    updateBadge(changes.activeTimer.newValue as ActiveTimer);
  }
});

// Initialize badge on startup
getSyncData().then((syncData) => {
  if (syncData.activeTimer) {
    updateBadge(syncData.activeTimer);
  }
});

// The browser adds the content script to pages loaded from now on only. Bring it
// to the ones that were open already, most likely the very reason for installing.
const injectIntoOpenTabs = async (): Promise<void> => {
  const files = bro.runtime.getManifest().content_scripts?.[0]?.js ?? [];
  const tabs = await bro.tabs.query({ url: ["http://*/*", "https://*/*"] });
  await Promise.allSettled(
    // Rejects for pages the browser protects, e.g. its extension store.
    tabs.map(({ id }) =>
      id === undefined
        ? undefined
        : bro.scripting.executeScript({ target: { tabId: id }, files }),
    ),
  );
};

bro.action.onClicked.addListener(function () {
  bro.tabs.create({
    url: bro.runtime.getURL("src/pages/newtab/index.html"),
  });
});
bro.runtime.onInstalled.addListener(({ reason }) => {
  // Also fires for updates of minded and of the browser: only welcome new users.
  if (reason !== "install") return;
  bro.tabs.create({
    url: bro.runtime.getURL("src/pages/newtab/index.html"),
  });
  void injectIntoOpenTabs();
});

// Letting go of a site is not closing the browser: a window's last tab leaves
// a new one behind.
const leaveTab = async (tabId: number, windowId?: number): Promise<void> => {
  try {
    const tabs = await bro.tabs.query({ windowId });
    if (tabs.length === 1) await bro.tabs.create({ windowId });
  } finally {
    await bro.tabs.remove(tabId);
  }
};

const isCloseTabMessage = (message: unknown): boolean =>
  typeof message === "object" &&
  message !== null &&
  (message as { closeTab?: unknown }).closeTab === true;

bro.runtime.onMessage.addListener(
  (request: unknown, sender: Runtime.MessageSender) => {
    if (isCloseTabMessage(request) && sender.tab?.id) {
      // Deliberately NO countSunTap here: closeTab is the LEAVE path (fling,
      // drag-down, Little-Sun tap). Sun taps feed friction escalation and the
      // return-loop insight - counting leaves would punish exactly the choice
      // the sun invites, and Android's leave path counts nothing either. Taps
      // are counted on completed interactions only (onInteractionSubmitted).
      void leaveTab(sender.tab.id, sender.tab.windowId);
      return undefined;
    }

    if (isAddUsageTimeMessage(request)) {
      return enqueueSyncUpdate(() =>
        updateSyncDataField(getSyncData, patchSyncData, (syncData) => ({
          usageStats: addUsageTime(
            syncData.usageStats,
            request.host,
            request.seconds,
          ),
        })),
      );
    }

    return undefined;
  },
);
