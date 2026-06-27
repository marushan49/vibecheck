/**
 * VibeCheck Popup Dashboard
 * Stats, history, and settings management
 */

(function() {
  'use strict';

  // Default settings
  const DEFAULT_SETTINGS = {
    enabled: true,
    professionalMode: false,
    interceptSend: true,
    cautionThreshold: 70,
    dangerThreshold: 40
  };

  let settings = { ...DEFAULT_SETTINGS };
  let history = [];

  // Tab switching
  document.querySelectorAll('.popup-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.popup-tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
    });
  });

  // Load data
  function loadData() {
    chrome.storage.sync.get(['vibeCheckSettings'], (result) => {
      if (result.vibeCheckSettings) {
        settings = { ...DEFAULT_SETTINGS, ...result.vibeCheckSettings };
      }
      applySettings();
    });

    chrome.storage.local.get(['vibeHistory'], (result) => {
      history = result.vibeHistory || [];
      updateStats();
      updateHistory();
    });
  }

  // Apply settings to UI
  function applySettings() {
    document.getElementById('setting-enabled').checked = settings.enabled;
    document.getElementById('setting-professional').checked = settings.professionalMode;
    document.getElementById('setting-intercept').checked = settings.interceptSend;
    document.getElementById('threshold-caution').value = settings.cautionThreshold;
    document.getElementById('threshold-danger').value = settings.dangerThreshold;
    document.getElementById('threshold-caution-val').textContent = settings.cautionThreshold;
    document.getElementById('threshold-danger-val').textContent = settings.dangerThreshold;
  }

  // Save settings
  function saveSettings() {
    settings = {
      enabled: document.getElementById('setting-enabled').checked,
      professionalMode: document.getElementById('setting-professional').checked,
      interceptSend: document.getElementById('setting-intercept').checked,
      cautionThreshold: parseInt(document.getElementById('threshold-caution').value),
      dangerThreshold: parseInt(document.getElementById('threshold-danger').value)
    };
    chrome.storage.sync.set({ vibeCheckSettings: settings });
  }

  // Update stats display
  function updateStats() {
    const total = history.length;
    document.getElementById('stat-total').textContent = total;

    if (total > 0) {
      const avgScore = Math.round(history.reduce((sum, h) => sum + h.vibeScore, 0) / total);
      document.getElementById('stat-avg').textContent = avgScore;

      // Count regrets prevented (danger messages)
      const prevented = history.filter(h => h.vibeLevel === 'danger').length;
      document.getElementById('stat-prevented').textContent = prevented;

      // Calculate safe streak
      let streak = 0;
      for (let i = history.length - 1; i >= 0; i--) {
        if (history[i].vibeLevel === 'safe') streak++;
        else break;
      }
      document.getElementById('stat-streak').textContent = streak;

      // Distribution
      const safe = history.filter(h => h.vibeLevel === 'safe').length;
      const caution = history.filter(h => h.vibeLevel === 'caution').length;
      const danger = history.filter(h => h.vibeLevel === 'danger').length;

      const maxCount = Math.max(safe, caution, danger, 1);
      document.getElementById('dist-safe').style.width = `${(safe / maxCount) * 100}%`;
      document.getElementById('dist-caution').style.width = `${(caution / maxCount) * 100}%`;
      document.getElementById('dist-danger').style.width = `${(danger / maxCount) * 100}%`;
      document.getElementById('dist-safe-count').textContent = safe;
      document.getElementById('dist-caution-count').textContent = caution;
      document.getElementById('dist-danger-count').textContent = danger;
    }
  }

  // Update history display
  function updateHistory() {
    const listEl = document.getElementById('history-list');

    if (history.length === 0) {
      listEl.innerHTML = `
        <div class="history-empty">
          <div class="history-empty-icon">📝</div>
          <p>No tone history yet.<br>Start typing in any compose area!</p>
        </div>
      `;
      return;
    }

    // Show last 20 entries, newest first
    const recent = [...history].reverse().slice(0, 20);
    listEl.innerHTML = recent.map(item => {
      const time = formatTime(item.timestamp);
      return `
        <div class="history-item">
          <div class="history-dot history-dot-${item.vibeLevel}"></div>
          <div class="history-info">
            <div class="history-context">${item.url || 'Unknown'}</div>
            <div class="history-time">${time}</div>
          </div>
          <div class="history-score">${item.vibeScore}/100</div>
        </div>
      `;
    }).join('');
  }

  function formatTime(timestamp) {
    const now = Date.now();
    const diff = now - timestamp;
    
    if (diff < 60000) return 'Just now';
    if (diff < 3600000) return `${Math.floor(diff / 60000)}m ago`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)}h ago`;
    
    const date = new Date(timestamp);
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  }

  // Event listeners for settings
  document.getElementById('setting-enabled').addEventListener('change', saveSettings);
  document.getElementById('setting-professional').addEventListener('change', saveSettings);
  document.getElementById('setting-intercept').addEventListener('change', saveSettings);

  document.getElementById('threshold-caution').addEventListener('input', (e) => {
    document.getElementById('threshold-caution-val').textContent = e.target.value;
    saveSettings();
  });

  document.getElementById('threshold-danger').addEventListener('input', (e) => {
    document.getElementById('threshold-danger-val').textContent = e.target.value;
    saveSettings();
  });

  // Clear history
  document.getElementById('btn-clear-history').addEventListener('click', () => {
    if (confirm('Clear all VibeCheck history?')) {
      chrome.storage.local.remove(['vibeHistory'], () => {
        history = [];
        updateStats();
        updateHistory();
      });
    }
  });

  // Init
  loadData();
})();
