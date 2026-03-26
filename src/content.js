// content.js – Injected into meeting platform pages
// Captures live captions/transcripts from the DOM

(function () {
  "use strict";

  // Detect platform
  const platform = detectPlatform();
  let observer = null;
  let lastSent = "";
  let isCapturing = false;

  function detectPlatform() {
    const host = location.hostname;
    if (host.includes("meet.google.com")) return "Google Meet";
    if (host.includes("zoom.us")) return "Zoom";
    if (host.includes("teams.microsoft.com")) return "Microsoft Teams";
    if (host.includes("classroom.google.com")) return "Google Classroom";
    if (host.includes("webex.com")) return "Webex";
    return "Unknown";
  }

  // CSS selectors for caption elements on each platform
  const CAPTION_SELECTORS = {
    "Google Meet": [
      '[jsname="tgaKEf"]',           // Live captions container
      '.a4cQT',                       // Caption text
      '[data-message-text]',
      '.CNusmb',
      'div[class*="caption"]'
    ],
    "Zoom": [
      '.ReactModal__Content .caption-content',
      '#wc-container-right .chat-item__text',
      '.captions-box',
      '[aria-label="Caption"]',
      '.caption-text'
    ],
    "Microsoft Teams": [
      '.ui-chat__item__message',
      '[data-tid="closed-captions-text"]',
      '.ts-captions-container',
      '.caption-text-container'
    ],
    "Google Classroom": [
      '.caption-window',
      '[aria-live="polite"]'
    ],
    "Webex": [
      '.transcript-item',
      '.caption-container',
      '.cc-container'
    ]
  };

  // Generic fallback: any aria-live or role=log element
  const GENERIC_SELECTORS = [
    '[aria-live="polite"]',
    '[aria-live="assertive"]',
    '[role="log"]',
    '[data-testid*="caption"]',
    '[class*="caption"]',
    '[class*="transcript"]',
    '[id*="caption"]'
  ];

  function sendTranscriptLine(text) {
    const cleaned = text.trim().replace(/\s+/g, " ");
    if (!cleaned || cleaned === lastSent || cleaned.length < 3) return;
    lastSent = cleaned;

    chrome.runtime.sendMessage({
      type: "TRANSCRIPT_UPDATE",
      text: cleaned,
      platform: platform,
      timestamp: new Date().toISOString()
    });
  }

  function getSelectors() {
    const platformSelectors = CAPTION_SELECTORS[platform] || [];
    return [...platformSelectors, ...GENERIC_SELECTORS];
  }

  function startObserver() {
    if (observer) observer.disconnect();

    observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        // Check added nodes
        for (const node of mutation.addedNodes) {
          if (node.nodeType === Node.TEXT_NODE) {
            sendTranscriptLine(node.textContent);
          } else if (node.nodeType === Node.ELEMENT_NODE) {
            // Check if the node itself matches
            const text = node.innerText || node.textContent;
            if (text) sendTranscriptLine(text);
          }
        }
        // Check text changes
        if (
          mutation.type === "characterData" &&
          mutation.target.nodeType === Node.TEXT_NODE
        ) {
          sendTranscriptLine(mutation.target.textContent);
        }
      }
    });

    // Observe the whole document for caption changes
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      characterData: true
    });

    isCapturing = true;
    console.log(`[MeetMind] Capturing captions on ${platform}`);
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    isCapturing = false;
    console.log("[MeetMind] Stopped capturing.");
  }

  // Periodically poll caption elements as a fallback
  let pollInterval = null;

  function startPolling() {
    if (pollInterval) return;
    pollInterval = setInterval(() => {
      const selectors = getSelectors();
      for (const sel of selectors) {
        try {
          const elements = document.querySelectorAll(sel);
          elements.forEach((el) => {
            const text = el.innerText || el.textContent;
            if (text) sendTranscriptLine(text);
          });
        } catch (e) {
          // ignore invalid selectors
        }
      }
    }, 1500);
  }

  function stopPolling() {
    if (pollInterval) {
      clearInterval(pollInterval);
      pollInterval = null;
    }
  }

  // Listen for commands from popup
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.type === "START_CAPTURE") {
      startObserver();
      startPolling();
      sendResponse({ ok: true, platform });
    }
    if (message.type === "STOP_CAPTURE") {
      stopObserver();
      stopPolling();
      sendResponse({ ok: true });
    }
    if (message.type === "GET_STATUS") {
      sendResponse({ isCapturing, platform });
    }
    return true;
  });

  // Auto-start on known meeting platforms
  // User can manually toggle via popup
  console.log(`[MeetMind] Loaded on ${platform} — open extension to start capturing.`);
})();
