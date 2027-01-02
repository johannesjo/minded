type InstalledListener = (details: { reason: string }) => void;
type MessageListener = (
  message: unknown,
  sender: { tab?: { id?: number; windowId?: number } },
) => unknown;

const onInstalled = jest.fn<void, [InstalledListener]>();
const createTab = jest.fn();
const queryTabs = jest.fn();
const executeScript = jest.fn();
const removeTab = jest.fn();
const onMessage = jest.fn<void, [MessageListener]>();

jest.mock("@src/util/browser", () => ({
  bro: {
    storage: { onChanged: { addListener: jest.fn() } },
    action: { onClicked: { addListener: jest.fn() } },
    tabs: {
      create: (...args: unknown[]) => createTab(...args),
      query: (...args: unknown[]) => queryTabs(...args),
      remove: (...args: unknown[]) => removeTab(...args),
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
      onMessage: {
        addListener: (listener: MessageListener) => onMessage(listener),
      },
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

describe("letting go of a site", () => {
  const letGo = async () => {
    onMessage.mock.calls[0][0](
      { closeTab: true },
      { tab: { id: 7, windowId: 3 } },
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
  };

  beforeEach(() => {
    createTab.mockReset();
    removeTab.mockReset();
    queryTabs.mockReset();
  });

  it("closes its tab", async () => {
    queryTabs.mockResolvedValue([{ id: 7 }, { id: 8 }]);
    await letGo();
    expect(queryTabs).toHaveBeenCalledWith({ windowId: 3 });
    expect(createTab).not.toHaveBeenCalled();
    expect(removeTab).toHaveBeenCalledWith(7);
  });

  it("leaves a new tab behind when it was the window's last", async () => {
    const order: string[] = [];
    queryTabs.mockResolvedValue([{ id: 7 }]);
    createTab.mockImplementation(async () => order.push("new tab"));
    removeTab.mockImplementation(async () => order.push("closed"));
    await letGo();
    expect(createTab).toHaveBeenCalledWith({ windowId: 3 });
    expect(order).toEqual(["new tab", "closed"]);
  });
});
