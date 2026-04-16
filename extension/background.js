// background.js - complete service worker for AI Phishing Detector (Manifest V3)
console.log("AI Phishing Detector background worker starting...");

// --- Configuration ---
const BACKEND_URL = "http://127.0.0.1:5000/predict"; // change if hosted remotely
const ICONS = {
  phishing: "icons/icon_red.png",
  legit: "icons/icon_green.png",
  default: "icons/icon_default.png"
};

// map notificationId -> tabId so onClicked knows which tab to act on
const notifTabMap = {};

// --- Helper: set icon, badge and persist state per tab ---
async function setTabState(tabId, state) {
  try {
    const iconPath = ICONS[state] || ICONS.default;
    await chrome.action.setIcon({ path: iconPath, tabId });
    if (state === "phishing") {
      await chrome.action.setBadgeText({ text: "!", tabId });
      await chrome.action.setBadgeBackgroundColor({ color: "#FF0000", tabId });
    } else if (state === "legit") {
      await chrome.action.setBadgeText({ text: "✓", tabId });
      await chrome.action.setBadgeBackgroundColor({ color: "#00AA00", tabId });
    } else {
      await chrome.action.setBadgeText({ text: "", tabId });
    }
    const key = `tab_${tabId}`;
    await chrome.storage.local.set({ [key]: state });
  } catch (e) {
    console.error("setTabState error:", e);
  }
}

// --- Helper: clear saved state for tab ---
async function clearTabState(tabId) {
  try {
    const key = `tab_${tabId}`;
    await chrome.storage.local.remove(key);
    await chrome.action.setIcon({ path: ICONS.default, tabId });
    await chrome.action.setBadgeText({ text: "", tabId });
  } catch (e) {
    console.error("clearTabState error:", e);
  }
}

// --- Backend call: check URL and apply prediction ---
async function checkUrlAndApply(tabId, url) {
  if (!url) return;
  try {
    const resp = await fetch(BACKEND_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url })
    });
    if (!resp.ok) throw new Error("Bad response from backend");
    const data = await resp.json();
    console.log("Prediction for", url, "=>", data);
    const state = (data.prediction === "phishing") ? "phishing" : "legit";
    await setTabState(tabId, state);

    // Show notification on phishing
    if (state === "phishing") {
      showNotification(tabId, url, data.triggers || null);
    }
  } catch (err) {
    console.error("Error checking URL:", err);
    // keep default icon if backend fails but persist default
    await setTabState(tabId, "default");
  }
}

// --- Reapply icon from storage for a tab ---
async function reapplyForTab(tabId) {
  try {
    const key = `tab_${tabId}`;
    const item = await chrome.storage.local.get(key);
    const state = item[key];
    if (state) {
      const iconPath = ICONS[state] || ICONS.default;
      await chrome.action.setIcon({ path: iconPath, tabId });
      if (state === "phishing") {
        await chrome.action.setBadgeText({ text: "!", tabId });
        await chrome.action.setBadgeBackgroundColor({ color: "#FF0000", tabId });
      } else if (state === "legit") {
        await chrome.action.setBadgeText({ text: "✓", tabId });
        await chrome.action.setBadgeBackgroundColor({ color: "#00AA00", tabId });
      } else {
        await chrome.action.setBadgeText({ text: "", tabId });
      }
    } else {
      await chrome.action.setIcon({ path: ICONS.default, tabId });
      await chrome.action.setBadgeText({ text: "", tabId });
    }
  } catch (e) {
    console.error("reapplyForTab error:", e);
  }
}

// --- Notifications ---
// create a notification and map it to tabId
function showNotification(tabId, url, triggers = null) {
  try {
    const notifId = `phish_${tabId}_${Date.now()}`;
    const message = triggers ? `Triggers: ${JSON.stringify(triggers)}` : `The site may be a phishing page.`;
    chrome.notifications.create(notifId, {
      type: "basic",
      iconUrl: ICONS.phishing,
      title: "⚠️ Phishing website detected!",
      message: `${url}\n${message}`,
      priority: 2
    }, function(id) {
      // store mapping
      notifTabMap[id] = tabId;
    });

    // auto-clear after 10s
    setTimeout(() => {
      chrome.notifications.clear(notifId);
      delete notifTabMap[notifId];
    }, 10000);
  } catch (e) {
    console.error("showNotification error:", e);
  }
}

// when user clicks notification, focus the tab and optionally redirect/close it
chrome.notifications.onClicked.addListener(async function(notificationId) {
  try {
    const tabId = notifTabMap[notificationId];
    if (typeof tabId === "number") {
      // focus the tab
      await chrome.tabs.update(tabId, { active: true });
      // optionally redirect to safe page or close:
      // await chrome.tabs.update(tabId, { url: "about:blank" });
      // await chrome.tabs.remove(tabId);
      chrome.notifications.clear(notificationId);
      delete notifTabMap[notificationId];
    }
  } catch (e) {
    console.error("notifications.onClicked error:", e);
  }
});

// clear mapping if notifications are cleared by other means
chrome.notifications.onClosed.addListener(function(notificationId, byUser) {
  if (notifTabMap[notificationId]) delete notifTabMap[notificationId];
});

// --- Listeners ---
// Tab updated -> check URL when load completes
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === "complete" && tab.url && !tab.url.startsWith("chrome://")) {
    console.log("onUpdated complete:", tabId, tab.url);
    checkUrlAndApply(tabId, tab.url);
  }
});

// Tab activated -> reapply stored icon state (so icon persists)
chrome.tabs.onActivated.addListener(async (activeInfo) => {
  console.log("onActivated tab:", activeInfo.tabId);
  await reapplyForTab(activeInfo.tabId);
});

// Tab removed -> clear saved state
chrome.tabs.onRemoved.addListener((tabId) => {
  console.log("tab removed:", tabId);
  clearTabState(tabId);
});

// Service worker start/installed -> reapply for all tabs
chrome.runtime.onStartup.addListener(async () => {
  console.log("runtime.onStartup -> reapply icons for all tabs");
  const tabs = await chrome.tabs.query({});
  for (const t of tabs) await reapplyForTab(t.id);
});
chrome.runtime.onInstalled.addListener(async () => {
  console.log("runtime.onInstalled -> reapply icons for all tabs");
  const tabs = await chrome.tabs.query({});
  for (const t of tabs) await reapplyForTab(t.id);
});

// storage changes -> reapply if tab state changed externally
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local") {
    for (const key in changes) {
      if (key.startsWith("tab_")) {
        const tabId = parseInt(key.split("_")[1], 10);
        if (!isNaN(tabId)) reapplyForTab(tabId);
      }
    }
  }
});