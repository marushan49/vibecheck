/**
 * VibeCheck Background Service Worker
 * Handles extension lifecycle, badge updates, and cross-tab communication
 */

// Set default settings on install
chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install') {
    chrome.storage.sync.set({
      vibeCheckSettings: {
        enabled: true,
        professionalMode: false,
        interceptSend: true,
        cautionThreshold: 70,
        dangerThreshold: 40
      }
    });

    chrome.storage.local.set({
      vibeHistory: []
    });
  }
});

// Update badge based on latest vibe level
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && changes.vibeHistory) {
    const history = changes.vibeHistory.newValue || [];
    if (history.length > 0) {
      const latest = history[history.length - 1];
      updateBadge(latest.vibeLevel, latest.vibeScore);
    }
  }
});

function updateBadge(level, score) {
  const colors = {
    safe: '#10B981',
    caution: '#F59E0B',
    danger: '#EF4444'
  };

  chrome.action.setBadgeBackgroundColor({ color: colors[level] || '#8B5CF6' });
  chrome.action.setBadgeText({ text: score !== undefined ? String(score) : '' });
}

// Listen for messages from content scripts
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'vibeUpdate') {
    updateBadge(message.vibeLevel, message.vibeScore);
    sendResponse({ success: true });
  }

  if (message.type === 'getSettings') {
    chrome.storage.sync.get(['vibeCheckSettings'], (result) => {
      sendResponse(result.vibeCheckSettings || {});
    });
    return true; // async response
  }
});
