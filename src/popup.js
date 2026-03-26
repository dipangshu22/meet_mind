// popup.js — MeetMind Extension UI Logic

let isCapturing = false;
let currentPlatform = "Unknown";
let selectedSummaryType = "concise";
let currentSummary = "";

// ─── INIT ───────────────────────────────────────────────────────────────────

document.addEventListener("DOMContentLoaded", async () => {
  await loadApiKey();
  await detectCurrentPlatform();
  await refreshTranscriptCount();
  setupTabs();
  setupButtons();
  setupTypeSelector();
});

// ─── TABS ────────────────────────────────────────────────────────────────────

function setupTabs() {
  document.querySelectorAll(".tab").forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
      document.querySelectorAll(".panel").forEach((p) => p.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById(`panel-${tab.dataset.tab}`).classList.add("active");

      if (tab.dataset.tab === "transcript") loadTranscriptPanel();
    });
  });
}

// ─── PLATFORM DETECTION ─────────────────────────────────────────────────────

async function detectCurrentPlatform() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url) return;

    const url = tab.url;
    let platform = "Unsupported";
    let supported = false;

    if (url.includes("meet.google.com")) { platform = "Google Meet"; supported = true; }
    else if (url.includes("zoom.us")) { platform = "Zoom"; supported = true; }
    else if (url.includes("teams.microsoft.com")) { platform = "MS Teams"; supported = true; }
    else if (url.includes("classroom.google.com")) { platform = "Classroom"; supported = true; }
    else if (url.includes("webex.com")) { platform = "Webex"; supported = true; }

    currentPlatform = platform;
    const badge = document.getElementById("platformBadge");
    badge.textContent = platform;
    badge.className = "platform-badge" + (supported ? " active" : "");

    // Check if content script reports capturing
    if (supported) {
      chrome.tabs.sendMessage(tab.id, { type: "GET_STATUS" }, (res) => {
        if (chrome.runtime.lastError) return;
        if (res?.isCapturing) setCapturingState(true);
      });
    }
  } catch (e) {
    console.error("[MeetMind popup] detectPlatform:", e);
  }
}

// ─── BUTTONS ─────────────────────────────────────────────────────────────────

function setupButtons() {
  // Capture tab
  document.getElementById("btnStart").addEventListener("click", startCapture);
  document.getElementById("btnStop").addEventListener("click", stopCapture);

  // Summary tab
  document.getElementById("btnSummarize").addEventListener("click", generateSummary);
  document.getElementById("btnCopy").addEventListener("click", copySummary);
  document.getElementById("btnDownload").addEventListener("click", downloadSummary);
  document.getElementById("btnClearSummary").addEventListener("click", clearSummary);

  // Transcript tab
  document.getElementById("btnRefreshTranscript").addEventListener("click", loadTranscriptPanel);
  document.getElementById("btnClearTranscript").addEventListener("click", clearTranscript);

  // Settings
  document.getElementById("btnSaveKey").addEventListener("click", saveApiKey);
  document.getElementById("apiKeyInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") saveApiKey();
  });
}

// ─── CAPTURE ─────────────────────────────────────────────────────────────────

async function startCapture() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return showToast("No active tab found");

    // Inject content script if needed
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["src/content.js"]
      });
    } catch (_) { /* Already injected */ }

    chrome.tabs.sendMessage(tab.id, { type: "START_CAPTURE" }, (res) => {
      if (chrome.runtime.lastError) {
        showToast("⚠ Could not connect to page. Try refreshing it.");
        return;
      }
      setCapturingState(true);
      showToast("▶ Capture started — enable captions on your meeting platform");
    });
  } catch (e) {
    showToast("Error: " + e.message);
  }
}

async function stopCapture() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    chrome.tabs.sendMessage(tab.id, { type: "STOP_CAPTURE" }, () => {
      setCapturingState(false);
      refreshTranscriptCount();
      showToast("■ Capture stopped");
    });
  } catch (e) {
    setCapturingState(false);
  }
}

function setCapturingState(capturing) {
  isCapturing = capturing;
  const dot = document.getElementById("statusDot");
  const statusText = document.getElementById("statusText");
  const btnStart = document.getElementById("btnStart");
  const btnStop = document.getElementById("btnStop");

  if (capturing) {
    dot.className = "dot recording";
    statusText.textContent = `Recording on ${currentPlatform}`;
    btnStart.disabled = true;
    btnStop.disabled = false;

    // Poll line count while recording
    startCountPolling();
  } else {
    dot.className = "dot";
    statusText.textContent = "Not recording";
    btnStart.disabled = false;
    btnStop.disabled = true;
    stopCountPolling();
  }
}

let countPollInterval = null;

function startCountPolling() {
  stopCountPolling();
  countPollInterval = setInterval(refreshTranscriptCount, 2000);
}
function stopCountPolling() {
  if (countPollInterval) { clearInterval(countPollInterval); countPollInterval = null; }
}

async function refreshTranscriptCount() {
  chrome.runtime.sendMessage({ type: "GET_TRANSCRIPT" }, (res) => {
    if (chrome.runtime.lastError) return;
    document.getElementById("lineCount").textContent = res?.lines?.length || 0;
  });
}

// ─── SUMMARY TYPE ────────────────────────────────────────────────────────────

function setupTypeSelector() {
  document.querySelectorAll(".type-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".type-btn").forEach((b) => b.classList.remove("selected"));
      btn.classList.add("selected");
      selectedSummaryType = btn.dataset.type;
    });
  });
}

// ─── GENERATE SUMMARY ────────────────────────────────────────────────────────

async function generateSummary() {
  const apiKey = await getApiKey();
  if (!apiKey) {
    showError("Please add your Groq API key in Settings first.");
    return;
  }

  const btn = document.getElementById("btnSummarize");
  const output = document.getElementById("summaryOutput");
  clearError();

  chrome.runtime.sendMessage({ type: "GET_TRANSCRIPT" }, async (res) => {
    if (!res?.lines?.length) {
      showError("No transcript captured yet. Start capturing a meeting first.");
      return;
    }

    const transcript = res.lines.join("\n");
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span> Summarizing...';
    output.innerHTML = '<div class="loading"><div class="spinner"></div>Generating with Claude AI...</div>';

    chrome.runtime.sendMessage(
      { type: "SUMMARIZE", transcript, apiKey, summaryType: selectedSummaryType },
      (result) => {
        btn.disabled = false;
        btn.innerHTML = "✦ Generate Summary";

        if (result?.error) {
          showError("API Error: " + result.error);
          output.innerHTML = '<span class="summary-placeholder">Summary will appear here...</span>';
          return;
        }

        currentSummary = result.summary || "";
        output.textContent = currentSummary;
      }
    );
  });
}

// ─── COPY / DOWNLOAD ─────────────────────────────────────────────────────────

async function copySummary() {
  if (!currentSummary) return showToast("Nothing to copy");
  await navigator.clipboard.writeText(currentSummary);
  showToast("✓ Copied to clipboard");
}

function downloadSummary() {
  if (!currentSummary) return showToast("Nothing to download");
  const blob = new Blob([currentSummary], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `meeting-summary-${new Date().toISOString().slice(0,10)}.txt`;
  a.click();
  URL.revokeObjectURL(url);
  showToast("↓ Downloaded");
}

function clearSummary() {
  currentSummary = "";
  document.getElementById("summaryOutput").innerHTML =
    '<span class="summary-placeholder">Start capturing a meeting, then click Generate Summary.</span>';
  clearError();
}

// ─── TRANSCRIPT PANEL ────────────────────────────────────────────────────────

function loadTranscriptPanel() {
  chrome.runtime.sendMessage({ type: "GET_TRANSCRIPT" }, (res) => {
    if (chrome.runtime.lastError) return;
    const list = document.getElementById("transcriptList");
    const lines = res?.lines || [];

    if (!lines.length) {
      list.innerHTML = '<div class="transcript-empty">No transcript captured yet.<br/>Start capturing in the Capture tab.</div>';
      return;
    }

    list.innerHTML = lines.map((line) =>
      `<div class="transcript-item">${escapeHtml(line)}</div>`
    ).join("");

    list.scrollTop = list.scrollHeight;
  });
}

function clearTranscript() {
  chrome.runtime.sendMessage({ type: "CLEAR_TRANSCRIPT" }, () => {
    document.getElementById("transcriptList").innerHTML =
      '<div class="transcript-empty">Transcript cleared.</div>';
    document.getElementById("lineCount").textContent = "0";
    showToast("Transcript cleared");
  });
}

// ─── SETTINGS ────────────────────────────────────────────────────────────────

async function saveApiKey() {
  const val = document.getElementById("apiKeyInput").value.trim();
  if (!val.startsWith("gsk_")) {
    showToast("⚠ Key should start with gsk_");
    return;
  }
  await chrome.storage.local.set({ apiKey: val });
  document.getElementById("apiKeyInput").value = "";
  const saved = document.getElementById("keySaved");
  saved.classList.add("show");
  setTimeout(() => saved.classList.remove("show"), 2000);
  showToast("✓ API key saved");
}

async function loadApiKey() {
  const { apiKey } = await chrome.storage.local.get("apiKey");
  if (apiKey) {
    document.getElementById("apiKeyInput").placeholder = "sk-ant-••••••••••••••••";
  }
}

async function getApiKey() {
  const { apiKey } = await chrome.storage.local.get("apiKey");
  return apiKey || null;
}

// ─── UTILS ───────────────────────────────────────────────────────────────────

function showToast(msg) {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2500);
}

function showError(msg) {
  const el = document.getElementById("summaryError");
  el.innerHTML = `<div class="error-msg">${msg}</div>`;
}

function clearError() {
  document.getElementById("summaryError").innerHTML = "";
}

function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}
