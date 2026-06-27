/**
 * VibeCheck Content Script
 * Injects into all pages, detects compose areas, shows floating widget
 */

(function() {
  'use strict';

  // XSS sanitization helper
  function esc(str) {
    const div = document.createElement('div');
    div.textContent = String(str);
    return div.innerHTML;
  }

  // Prevent double-injection
  if (window.__vibeCheckInjected) return;
  window.__vibeCheckInjected = true;

  // State
  let activeElement = null;
  let widget = null;
  let debounceTimer = null;
  let lastAnalysis = null;
  let isWidgetMinimized = false;
  let settings = {
    professionalMode: false,
    context: 'general',
    enabled: true
  };

  // Load settings
  if (chrome?.storage?.sync) {
    chrome.storage.sync.get(['vibeCheckSettings'], (result) => {
      if (result.vibeCheckSettings) {
        settings = { ...settings, ...result.vibeCheckSettings };
      }
    });

    chrome.storage.onChanged.addListener((changes) => {
      if (changes.vibeCheckSettings) {
        settings = { ...settings, ...changes.vibeCheckSettings.newValue };
      }
    });
  }

  // Detect context based on URL
  function detectContext() {
    const host = window.location.hostname;
    if (host.includes('mail.google') || host.includes('outlook') || host.includes('linkedin') || host.includes('slack')) {
      return 'work';
    }
    if (host.includes('twitter') || host.includes('facebook') || host.includes('instagram') || host.includes('reddit')) {
      return 'personal';
    }
    return 'general';
  }

  // Check if element is a compose area
  function isComposeArea(el) {
    if (!el) return false;
    
    const tag = el.tagName?.toLowerCase();
    
    // Standard textareas and inputs
    if (tag === 'textarea') return true;
    if (tag === 'input' && el.type === 'text') return el.closest('[role="dialog"], form, .compose');
    
    // Contenteditable divs (Gmail, Slack, etc.)
    if (el.contentEditable === 'true' || el.getAttribute('contenteditable') === 'true') {
      return true;
    }

    // Role-based detection
    if (el.getAttribute('role') === 'textbox') return true;
    
    // Gmail specific
    if (el.classList?.contains('editable') || el.classList?.contains('Am')) return true;
    
    // Slack specific  
    if (el.getAttribute('data-qa') === 'message_input') return true;

    return false;
  }

  // Get text from element
  function getTextFromElement(el) {
    if (!el) return '';
    if (el.tagName?.toLowerCase() === 'textarea' || el.tagName?.toLowerCase() === 'input') {
      return el.value || '';
    }
    return el.innerText || el.textContent || '';
  }

  // Create the floating widget
  function createWidget() {
    if (widget) return widget;

    const container = document.createElement('div');
    container.id = 'vibecheck-widget';
    container.innerHTML = `
      <div class="vc-widget-header">
        <div class="vc-logo">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <circle cx="12" cy="12" r="10" stroke="url(#vcGrad)" stroke-width="2"/>
            <path d="M8 14s1.5 2 4 2 4-2 4-2" stroke="url(#vcGrad)" stroke-width="2" stroke-linecap="round"/>
            <circle cx="9" cy="10" r="1.5" fill="url(#vcGrad)"/>
            <circle cx="15" cy="10" r="1.5" fill="url(#vcGrad)"/>
            <defs>
              <linearGradient id="vcGrad" x1="0" y1="0" x2="24" y2="24">
                <stop offset="0%" stop-color="#8B5CF6"/>
                <stop offset="100%" stop-color="#3B82F6"/>
              </linearGradient>
            </defs>
          </svg>
          <span class="vc-title">VibeCheck</span>
        </div>
        <div class="vc-header-actions">
          <button class="vc-toggle-mode" title="Toggle Professional Mode">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="2" y="3" width="20" height="18" rx="2"/>
              <path d="M8 7h8M8 11h8M8 15h4"/>
            </svg>
          </button>
          <button class="vc-minimize" title="Minimize">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M5 12h14"/>
            </svg>
          </button>
        </div>
      </div>
      <div class="vc-widget-body">
        <div class="vc-vibe-meter">
          <div class="vc-meter-bar">
            <div class="vc-meter-fill"></div>
          </div>
          <div class="vc-meter-label">Type something...</div>
        </div>
        <div class="vc-tones">
          <div class="vc-tone-row vc-tone-style"></div>
          <div class="vc-tone-row vc-tone-assertiveness"></div>
          <div class="vc-tone-row vc-tone-confidence"></div>
          <div class="vc-tone-row vc-tone-warmth"></div>
        </div>
        <div class="vc-suggestions"></div>
        <div class="vc-word-flags"></div>
      </div>
      <div class="vc-minimized-indicator">
        <div class="vc-mini-dot"></div>
      </div>
    `;

    document.body.appendChild(container);
    widget = container;

    // Event listeners
    container.querySelector('.vc-minimize').addEventListener('click', toggleMinimize);
    container.querySelector('.vc-toggle-mode').addEventListener('click', toggleProfessionalMode);
    
    // Draggable
    makeDraggable(container);

    return container;
  }

  function toggleMinimize() {
    isWidgetMinimized = !isWidgetMinimized;
    widget.classList.toggle('vc-minimized', isWidgetMinimized);
  }

  function toggleProfessionalMode() {
    settings.professionalMode = !settings.professionalMode;
    widget.querySelector('.vc-toggle-mode').classList.toggle('vc-active', settings.professionalMode);
    
    if (chrome?.storage?.sync) {
      chrome.storage.sync.set({ vibeCheckSettings: settings });
    }
    
    // Re-analyze current text
    if (activeElement) {
      const text = getTextFromElement(activeElement);
      analyzeAndUpdate(text);
    }
  }

  function makeDraggable(el) {
    let isDragging = false;
    let startX, startY, initialX, initialY;
    
    const header = el.querySelector('.vc-widget-header');
    
    header.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return;
      isDragging = true;
      startX = e.clientX;
      startY = e.clientY;
      const rect = el.getBoundingClientRect();
      initialX = rect.left;
      initialY = rect.top;
      el.style.transition = 'none';
    });

    document.addEventListener('mousemove', (e) => {
      if (!isDragging) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      el.style.left = `${initialX + dx}px`;
      el.style.top = `${initialY + dy}px`;
      el.style.right = 'auto';
      el.style.bottom = 'auto';
    });

    document.addEventListener('mouseup', () => {
      if (isDragging) {
        isDragging = false;
        el.style.transition = '';
      }
    });
  }

  // Position widget near active element
  function positionWidget(targetEl) {
    if (!widget || !targetEl) return;
    
    const rect = targetEl.getBoundingClientRect();
    const widgetWidth = 320;
    const viewportWidth = window.innerWidth;
    const viewportHeight = window.innerHeight;

    let left = rect.right + 12;
    let top = rect.top;

    // If not enough space on right, position on left
    if (left + widgetWidth > viewportWidth - 20) {
      left = rect.left - widgetWidth - 12;
    }
    
    // If still off screen, position below
    if (left < 20) {
      left = Math.min(rect.left, viewportWidth - widgetWidth - 20);
      top = rect.bottom + 12;
    }

    // Keep in viewport vertically
    top = Math.max(20, Math.min(top, viewportHeight - 400));

    widget.style.left = `${left}px`;
    widget.style.top = `${top}px`;
    widget.style.right = 'auto';
    widget.style.bottom = 'auto';
  }

  // Update widget UI with analysis results
  function updateWidget(analysis) {
    if (!widget || !analysis) return;

    lastAnalysis = analysis;

    // Update vibe meter
    const meterFill = widget.querySelector('.vc-meter-fill');
    const meterLabel = widget.querySelector('.vc-meter-label');
    
    meterFill.style.width = `${analysis.vibeScore}%`;
    meterFill.className = `vc-meter-fill vc-level-${analysis.vibeLevel}`;
    
    const vibeLabels = {
      safe: '✓ Safe to send',
      caution: '⚠ Review before sending',
      danger: '⛔ Might regret this'
    };
    meterLabel.textContent = `${vibeLabels[analysis.vibeLevel]} (${analysis.vibeScore}/100)`;
    meterLabel.className = `vc-meter-label vc-text-${analysis.vibeLevel}`;

    // Update tone categories
    updateToneRow('.vc-tone-style', 'Style', analysis.tones.style);
    updateToneRow('.vc-tone-assertiveness', 'Assertiveness', analysis.tones.assertiveness);
    updateToneRow('.vc-tone-confidence', 'Confidence', analysis.tones.confidence);
    updateToneRow('.vc-tone-warmth', 'Warmth', analysis.tones.warmth);

    // Update suggestions
    const suggestionsEl = widget.querySelector('.vc-suggestions');
    if (analysis.suggestions.length > 0) {
      suggestionsEl.innerHTML = analysis.suggestions.slice(0, 3).map(s => `
        <div class="vc-suggestion vc-suggestion-${s.type}">
          <div class="vc-suggestion-icon">${s.type === 'soften' ? '🫧' : s.type === 'replace' ? '↔️' : s.type === 'confidence' ? '💪' : '💡'}</div>
          <div class="vc-suggestion-text">
            <span>${s.message}</span>
            ${s.alternatives?.length ? `<div class="vc-alternatives">${s.alternatives.slice(0, 2).map(a => `<span class="vc-alt">${a}</span>`).join('')}</div>` : ''}
          </div>
        </div>
      `).join('');
      suggestionsEl.style.display = 'block';
    } else {
      suggestionsEl.style.display = 'none';
    }

    // Update flagged words
    const flagsEl = widget.querySelector('.vc-word-flags');
    if (analysis.flaggedWords.length > 0) {
      flagsEl.innerHTML = `
        <div class="vc-flags-header">Flagged words:</div>
        <div class="vc-flags-list">
          ${analysis.flaggedWords.slice(0, 6).map(f => `
            <span class="vc-flag vc-flag-${f.severity}" title="${f.type}">${f.word}</span>
          `).join('')}
        </div>
      `;
      flagsEl.style.display = 'block';
    } else {
      flagsEl.style.display = 'none';
    }

    // Show widget
    widget.classList.add('vc-visible');
  }

  function updateToneRow(selector, label, tones) {
    const row = widget.querySelector(selector);
    if (!row) return;

    const entries = Object.entries(tones);
    const dominant = entries.reduce((a, b) => a[1] > b[1] ? a : b);
    
    row.innerHTML = `
      <span class="vc-tone-label">${label}:</span>
      <div class="vc-tone-tags">
        ${entries.map(([name, value]) => `
          <span class="vc-tone-tag ${name === dominant[0] ? 'vc-tone-dominant' : ''}" 
                style="opacity: ${0.4 + (value / 100) * 0.6}">
            ${formatToneName(name)} <span class="vc-tone-pct">${value}%</span>
          </span>
        `).join('')}
      </div>
    `;
  }

  function formatToneName(name) {
    return name.replace(/([A-Z])/g, ' $1').replace(/^./, s => s.toUpperCase())
      .replace('passive Aggressive', 'Passive-Aggressive');
  }

  // Debounced analysis
  function analyzeAndUpdate(text) {
    if (!text || text.trim().length < 3) {
      if (widget) {
        widget.querySelector('.vc-meter-label').textContent = 'Type something...';
        widget.querySelector('.vc-meter-fill').style.width = '0%';
        widget.querySelector('.vc-tones').querySelectorAll('.vc-tone-row').forEach(r => r.innerHTML = '');
        widget.querySelector('.vc-suggestions').style.display = 'none';
        widget.querySelector('.vc-word-flags').style.display = 'none';
      }
      return;
    }

    const analysis = VibeCheckEngine.analyze(text, {
      professionalMode: settings.professionalMode,
      context: settings.context || detectContext()
    });

    if (analysis) {
      updateWidget(analysis);
      saveToHistory(analysis);
    }
  }

  function saveToHistory(analysis) {
    if (!chrome?.storage?.local) return;
    
    chrome.storage.local.get(['vibeHistory'], (result) => {
      const history = result.vibeHistory || [];
      history.push({
        timestamp: Date.now(),
        vibeScore: analysis.vibeScore,
        vibeLevel: analysis.vibeLevel,
        context: settings.context || detectContext(),
        url: window.location.hostname
      });
      
      // Keep last 100 entries
      if (history.length > 100) history.shift();
      chrome.storage.local.set({ vibeHistory: history });
    });
  }

  // Handle input events
  function handleInput(e) {
    const el = e.target;
    if (!isComposeArea(el)) return;

    activeElement = el;

    if (!widget) {
      createWidget();
      positionWidget(el);
    }

    // Debounce analysis for instant feel
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      const text = getTextFromElement(el);
      analyzeAndUpdate(text);
    }, 80); // <100ms for instant feel
  }

  // Handle focus events
  function handleFocus(e) {
    const el = e.target;
    if (!isComposeArea(el)) return;

    activeElement = el;
    
    if (!widget) {
      createWidget();
    }
    
    positionWidget(el);
    widget.classList.add('vc-visible');
    
    // Analyze existing text
    const text = getTextFromElement(el);
    if (text.trim().length > 3) {
      analyzeAndUpdate(text);
    }
  }

  // Handle blur
  function handleBlur(e) {
    // Don't hide if clicking on widget
    setTimeout(() => {
      if (widget && !widget.contains(document.activeElement)) {
        // Keep visible but reduce opacity after a delay
        setTimeout(() => {
          if (!document.activeElement || !isComposeArea(document.activeElement)) {
            widget.classList.add('vc-faded');
          }
        }, 2000);
      }
    }, 200);
  }

  // Intercept send buttons for "Before You Send" check
  function interceptSendButtons() {
    // Gmail send button
    document.addEventListener('click', (e) => {
      const target = e.target.closest('[aria-label*="Send"], [data-tooltip*="Send"], .T-I.J-J5-Ji');
      
      if (target && lastAnalysis && lastAnalysis.vibeLevel === 'danger') {
        e.preventDefault();
        e.stopPropagation();
        showBeforeSendPopup(target);
        return false;
      }
    }, true);
  }

  function showBeforeSendPopup(sendButton) {
    const overlay = document.createElement('div');
    overlay.className = 'vc-send-overlay';
    overlay.innerHTML = `
      <div class="vc-send-popup">
        <div class="vc-send-header">
          <span class="vc-send-icon">⚠️</span>
          <h3>Before You Send...</h3>
        </div>
        <div class="vc-send-body">
          <p>VibeCheck detected a <strong>${lastAnalysis.vibeLevel === 'danger' ? 'potentially aggressive' : 'cautionary'}</strong> tone in your message.</p>
          <div class="vc-send-score">
            <div class="vc-send-meter">
              <div class="vc-send-meter-fill vc-level-${lastAnalysis.vibeLevel}" style="width: ${lastAnalysis.vibeScore}%"></div>
            </div>
            <span>Vibe Score: ${lastAnalysis.vibeScore}/100</span>
          </div>
          ${lastAnalysis.suggestions.length > 0 ? `
            <div class="vc-send-suggestions">
              <h4>Suggestions:</h4>
              ${lastAnalysis.suggestions.slice(0, 2).map(s => `<p>• ${s.message}</p>`).join('')}
            </div>
          ` : ''}
        </div>
        <div class="vc-send-actions">
          <button class="vc-btn vc-btn-review">✏️ Review Message</button>
          <button class="vc-btn vc-btn-send">📤 Send Anyway</button>
        </div>
      </div>
    `;

    document.body.appendChild(overlay);

    overlay.querySelector('.vc-btn-review').addEventListener('click', () => {
      overlay.remove();
    });

    overlay.querySelector('.vc-btn-send').addEventListener('click', () => {
      overlay.remove();
      sendButton.click();
    });

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.remove();
    });
  }

  // MutationObserver for dynamically added compose areas
  function observeDOM() {
    const observer = new MutationObserver((mutations) => {
      mutations.forEach((mutation) => {
        mutation.addedNodes.forEach((node) => {
          if (node.nodeType === 1) {
            // Check if the added node is a compose area
            if (isComposeArea(node)) {
              node.addEventListener('input', handleInput);
              node.addEventListener('focus', handleFocus);
            }
            // Check descendants
            const areas = node.querySelectorAll?.('textarea, [contenteditable="true"], [role="textbox"]');
            areas?.forEach(area => {
              area.addEventListener('input', handleInput);
              area.addEventListener('focus', handleFocus);
            });
          }
        });
      });
    });

    observer.observe(document.body, { childList: true, subtree: true });
  }

  // Initialize
  function init() {
    if (!settings.enabled) return;

    // Global event listeners
    document.addEventListener('input', handleInput, true);
    document.addEventListener('focus', handleFocus, true);
    document.addEventListener('blur', handleBlur, true);
    
    // Handle contenteditable changes via MutationObserver
    observeDOM();
    
    // Intercept send buttons
    interceptSendButtons();

    // Auto-detect context
    settings.context = detectContext();
  }

  // Wait for DOM ready
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
