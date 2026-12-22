type InstalledListener = (details: { reason: string }) => void;

const onInstalled = jest.fn<void, [InstalledListener]>();
const createTab = jest.fn();
const queryTabs = jest.fn();
const executeScript = jest.fn();

jest.mock("@src/util/browser", () => ({
  bro: {
    storage: { onChanged: { addListener: jest.fn() } },
    action: { onClicked: { addListener: jest.fn() } },
    tabs: {
      create: (...args: unknown[]) => createTab(...args),
      query: (...args: unknown[]) => queryTabs(...args),
    },
    scripting: {
      executeScript: (...args: unknown[]) => executeScript(...args),
    },
    runtime: {
      getURL: (path: string) => path,
      getManifest: () => ({ content_scripts: [{ js: ["content.js"] }] }),
      onInstalled: {
        addListener: (listener: InstalledListener) => onInstalled(listener),
      },
      onMessage: { addListener: jest.fn() },
    },
  },
}));
jest.mock("@src/dataInterface/commonSyncDataInterface", () => ({
  getSyncData: () => Promise.resolve({}),
  patchSyncData: jest.fn(),
}));

import "./background";

const fireInstalled = async (reason: string) => {
  onInstalled.mock.calls[0][0]({ reason });
  await new Promise((resolve) => setTimeout(resolve, 0));
};

describe("onInstalled", () => {
  beforeEach(() => {
    createTab.mockReset();
    executeScript.mockReset().mockResolvedValue([]);
    queryTabs.mockReset().mockResolvedValue([{ id: 1 }, {}, { id: 2 }]);
  });

  it("welcomes a new user and reaches every open tab, even if one refuses", async () => {
    executeScript.mockRejectedValueOnce(new Error("protected page"));

    await fireInstalled("install");

    expect(createTab).toHaveBeenCalledTimes(1);
    expect(executeScript.mock.calls.map(([arg]) => arg)).toEqual([
      { target: { tabId: 1 }, files: ["content.js"] },
      { target: { tabId: 2 }, files: ["content.js"] },
    ]);
  });

  it.each(["update", "chrome_update"])("stays quiet on %s", async (reason) => {
    await fireInstalled(reason);

    expect(createTab).not.toHaveBeenCalled();
    expect(executeScript).not.toHaveBeenCalled();
  });
});
