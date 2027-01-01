/**
 * Shared type declarations for the dataInterface abstraction pattern.
 * All platform implementations (extension, android, ios) must conform to these interfaces.
 */

import type { Answer, SyncData } from "@src/dataInterface/syncData";

/**
 * Platform detection flags
 */
export interface PlatformFlags {
  IS_ANDROID: boolean;
  IS_IOS: boolean;
  IS_APP: boolean;
  IS_WEB_EXT: boolean;
}

/**
 * Sync data interface contract - all platforms must implement these
 */
export interface SyncDataInterface {
  getSyncDataN: () => Promise<SyncData>;
  saveSyncDataN: (syncData: SyncData) => Promise<void>;
  saveAnswerN: (answer: Answer) => Promise<void>;
}

/**
 * System interface contract - platform-specific system functions
 */
export interface SystemInterface extends PlatformFlags {
  requestFocusAndShowKeyboard: () => void;
}

/**
 * Android native bridge interface
 * Maps to the JavaScript interface exposed by Android WebView
 */
export interface AndroidMindedBridge {
  onSuccessSunTap: () => void;
  showLittleSun: () => void;
  saveDataString: (value: string) => void;
  retrieveDataString: () => string | null;
  setQuestion: (questionAsString: string) => void;
  unsetQuestion: () => void;
  setAnswerTxt: (txt: string) => void;
  onSkip: () => void;
  hideWindow: () => void;
  closeCurrentApp: () => void;
  requestFocusAndShowKeyboard: () => void;
  getAllApps: () => string;
  getMissingCapabilities: () => string;
  /** JSON of the native DetectionHealth - see android/util/detectionHealth.ts. */
  getDetectionHealth?: () => string;
  saveTextFile?: (filename: string, content: string) => void;
  onMissingCapabilityClick: (capability: string) => void;
  triggerHaptic: (type: "light" | "medium" | "heavy") => void;
  /**
   * One faint system tick (EFFECT_TICK) as the sun is caught. Optional: older
   * native builds don't ship it. Skipped natively when touch feedback is off.
   */
  triggerSoftTick?: () => void;
  setSessionLimit: (payloadJson: string) => void;
  /**
   * Media-stream volume in percent (0–100), -1 when unreadable. Optional:
   * only present on app builds that ship it - callers must treat "missing"
   * as audible (see getIsMediaAudible).
   */
  getMediaVolume?: () => number;
  /**
   * The sun's hours for the native loading sky (shared/sky/skyNightCache.ts),
   * as JSON; "" when there is no location to time it by. Optional: older native
   * builds won't have it - guard with `?.()`.
   */
  saveSkyCache?: (cacheJson: string) => void;
  test: () => void;
}
