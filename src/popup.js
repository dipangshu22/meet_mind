// MeetMind v2.0 — popup.js

let isCapturing = false;
let currentPlatform = "Unknown";
let selectedSummaryType = "concise";
let currentSummary = "";

// ── Init ──────────────────────────────────────────────────────────────────────
document.addEventListener("DOMContentLoaded", async () => {
  const seen = await getSetting("onboardingDone");
  if (!seen) {
    showOnboarding();
  } else {
    showApp();
  }
});

function showOnboarding() {
  document.getElementById("onboarding").style.display = "flex";
  document.getElementById("app").style.display = "none";
  document.getElementById("btnGetStarted").addEventListener("click", async () => {
    await setSetting("onboardingDone", true);
    showApp();
  });
}

async function showApp() {
  document.getElementById("onboarding").style.display = "none";
  document.getElementById("app").style.display = "flex";
  await initApp();
}

async function initApp() {
  setupTabs();
  setupButtons();
  setupTypeSelector();
  await detectPlatform();
  await refreshUsage();
  await refreshLineCount();

  document.getElementById("resetOnboarding").addEventListener("click", async (e) => {
    e.preventDefault();
    await setSetting("onboardingDone", false);
    showOnboarding();
  });
}

// ── Tabs ──────────────────────────────────────────────────────────────────────
function setupTabs() {
  document.querySelectorAll(".tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
      document.querySelectorAll(".panel").forEach(p => p.classList.remove("active"));
      tab.classList.add("active");
      document.getElementById(`panel-${tab.dataset.tab}`).classList.add("active");
      if (tab.dataset.tab === "transcript") loadTranscript();
      if (tab.dataset.tab === "summary") refreshUsage();
    });
  });
}

// ── Platform detection ────────────────────────────────────────────────────────
async function detectPlatform() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url) return;
    const url = tab.url;
    let platform = "Unsupported", supported = false;
    if (url.includes("meet.google.com"))       { platform = "Google Meet"; supported = true; }
    else if (url.includes("zoom.us"))           { platform = "Zoom";        supported = true; }
    else if (url.includes("teams.microsoft"))   { platform = "MS Teams";    supported = true; }
    else if (url.includes("classroom.google"))  { platform = "Classroom";   supported = true; }
    else if (url.includes("webex.com"))         { platform = "Webex";       supported = true; }

    currentPlatform = platform;
    const badge = document.getElementById("platformBadge");
    badge.textContent = platform;
    badge.className = "platform-pill" + (supported ? " active" : "");

    if (supported) {
      chrome.tabs.sendMessage(tab.id, { type: "GET_STATUS" }, res => {
        if (chrome.runtime.lastError) return;
        if (res?.isCapturing) setCapturing(true);
      });
    }
  } catch (e) {}
}

// ── Buttons ───────────────────────────────────────────────────────────────────
function setupButtons() {
  document.getElementById("btnStart").addEventListener("click", startCapture);
  document.getElementById("btnStop").addEventListener("click", stopCapture);
  document.getElementById("btnSummarize").addEventListener("click", generateSummary);
  document.getElementById("btnCopy").addEventListener("click", copySummary);
  document.getElementById("btnDownload").addEventListener("click", downloadSummary);
  document.getElementById("btnClearSummary").addEventListener("click", clearSummary);
  document.getElementById("btnRefreshTranscript").addEventListener("click", loadTranscript);
  document.getElementById("btnClearTranscript").addEventListener("click", clearTranscript);
  document.getElementById("btnSaveKey").addEventListener("click", saveApiKey);
  document.getElementById("apiKeyInput").addEventListener("keydown", e => { if (e.key === "Enter") saveApiKey(); });
  loadApiKeyHint();
}

// ── Capture ───────────────────────────────────────────────────────────────────
async function startCapture() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab) return toast("No active tab found");
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["src/content.js"] });
    } catch (_) {}
    chrome.tabs.sendMessage(tab.id, { type: "START_CAPTURE" }, res => {
      if (chrome.runtime.lastError) return toast("⚠ Could not connect — try refreshing the meeting page");
      setCapturing(true);
      toast("▶ Capturing — make sure captions are enabled");
    });
  } catch (e) { toast("Error: " + e.message); }
}

async function stopCapture() {
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    chrome.tabs.sendMessage(tab.id, { type: "STOP_CAPTURE" }, () => {
      setCapturing(false);
      refreshLineCount();
      toast("■ Capture stopped");
    });
  } catch (e) { setCapturing(false); }
}

function setCapturing(on) {
  isCapturing = on;
  document.getElementById("recDot").className = "rec-dot" + (on ? " recording" : "");
  document.getElementById("statusTitle").textContent = on ? `Recording on ${currentPlatform}` : "Not recording";
  document.getElementById("statusSub").textContent = on ? "Captions are being captured..." : "Open a supported meeting to begin";
  document.getElementById("btnStart").disabled = on;
  document.getElementById("btnStop").disabled = !on;
  if (on) startCountPoll(); else stopCountPoll();
}

let countPoll = null;
function startCountPoll() { stopCountPoll(); countPoll = setInterval(refreshLineCount, 2000); }
function stopCountPoll() { if (countPoll) { clearInterval(countPoll); countPoll = null; } }

async function refreshLineCount() {
  chrome.runtime.sendMessage({ type: "GET_TRANSCRIPT" }, res => {
    if (chrome.runtime.lastError) return;
    document.getElementById("lineCount").textContent = res?.lines?.length || 0;
  });
}

// ── Usage ─────────────────────────────────────────────────────────────────────
async function refreshUsage() {
  chrome.runtime.sendMessage({ type: "GET_USAGE" }, res => {
    if (chrome.runtime.lastError || !res) return;
    const { count, limit } = res;
    document.getElementById("usageCount").textContent = `${count} / ${limit}`;
    document.getElementById("usageFill").style.width = `${Math.min(100, (count / limit) * 100)}%`;
  });
}

// ── Summary type ──────────────────────────────────────────────────────────────
function setupTypeSelector() {
  document.querySelectorAll(".type-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".type-btn").forEach(b => b.classList.remove("selected"));
      btn.classList.add("selected");
      selectedSummaryType = btn.dataset.type;
    });
  });
}

// ── Generate summary ──────────────────────────────────────────────────────────
async function generateSummary() {
  clearError();
  const apiKey = await getApiKey();
  if (!apiKey) return showError("Add your Groq API key in Settings first.");

  chrome.runtime.sendMessage({ type: "GET_TRANSCRIPT" }, res => {
    if (!res?.lines?.length) return showError("No transcript yet — start capturing a meeting first.");

    const transcript = res.lines.join("\n");
    const btn = document.getElementById("btnSummarize");
    const out = document.getElementById("summaryOutput");

    btn.disabled = true;
    btn.innerHTML = '<div class="spinner"></div><span>Summarizing...</span>';
    out.innerHTML = '<span class="summary-placeholder">Generating with Groq AI...</span>';

    chrome.runtime.sendMessage(
      { type: "SUMMARIZE", transcript, apiKey, summaryType: selectedSummaryType },
      result => {
        btn.disabled = false;
        btn.innerHTML = '<span>✦ Generate Summary</span>';

        if (result?.error) {
          showError(result.error);
          out.innerHTML = '<span class="summary-placeholder">Summary will appear here...</span>';
          return;
        }
        currentSummary = result.summary || "";
        out.textContent = currentSummary;
        refreshUsage();
      }
    );
  });
}

// ── Copy / Download / Clear ───────────────────────────────────────────────────
async function copySummary() {
  if (!currentSummary) return toast("Nothing to copy");
  await navigator.clipboard.writeText(currentSummary);
  toast("✓ Copied to clipboard");
}

function downloadSummary() {
  if (!currentSummary) return toast("Nothing to download");
  const blob = new Blob([currentSummary], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `meetmind-summary-${new Date().toISOString().slice(0,10)}.txt`;
  a.click();
  URL.revokeObjectURL(url);
  toast("↓ Downloaded");
}

function clearSummary() {
  currentSummary = "";
  document.getElementById("summaryOutput").innerHTML = '<span class="summary-placeholder">Capture a meeting first, then generate your summary here.</span>';
  clearError();
}

// ── Transcript ────────────────────────────────────────────────────────────────
function loadTranscript() {
  chrome.runtime.sendMessage({ type: "GET_TRANSCRIPT" }, res => {
    if (chrome.runtime.lastError) return;
    const list = document.getElementById("transcriptList");
    const lines = res?.lines || [];
    if (!lines.length) {
      list.innerHTML = '<div class="transcript-empty">No transcript yet.<br/>Start capturing in the Capture tab.</div>';
      return;
    }
    list.innerHTML = lines.map(l => `<div class="transcript-line">${escHtml(l)}</div>`).join("");
    list.scrollTop = list.scrollHeight;
  });
}

function clearTranscript() {
  chrome.runtime.sendMessage({ type: "CLEAR_TRANSCRIPT" }, () => {
    document.getElementById("transcriptList").innerHTML = '<div class="transcript-empty">Transcript cleared.</div>';
    document.getElementById("lineCount").textContent = "0";
    toast("Transcript cleared");
  });
}

// ── Settings ──────────────────────────────────────────────────────────────────
async function saveApiKey() {
  const val = document.getElementById("apiKeyInput").value.trim();
  if (!val.startsWith("gsk_")) return toast("⚠ Groq keys start with gsk_");
  await chrome.storage.local.set({ apiKey: val });
  document.getElementById("apiKeyInput").value = "";
  const saved = document.getElementById("keySaved");
  saved.classList.add("show");
  setTimeout(() => saved.classList.remove("show"), 2500);
  toast("✓ API key saved");
}

async function loadApiKeyHint() {
  const { apiKey } = await chrome.storage.local.get("apiKey");
  if (apiKey) document.getElementById("apiKeyInput").placeholder = "gsk_••••••••••••••••";
}

async function getApiKey() {
  const { apiKey } = await chrome.storage.local.get("apiKey");
  return apiKey || null;
}

// ── Utils ─────────────────────────────────────────────────────────────────────
async function getSetting(key) {
  const r = await chrome.storage.local.get(key);
  return r[key];
}
async function setSetting(key, val) {
  await chrome.storage.local.set({ [key]: val });
}
function toast(msg) {
  const el = document.getElementById("toast");
  el.textContent = msg; el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2500);
}
function showError(msg) {
  document.getElementById("summaryError").innerHTML = `<div class="error-box">${msg}</div>`;
}
function clearError() {
  document.getElementById("summaryError").innerHTML = "";
}
function escHtml(t) {
  return t.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
}
