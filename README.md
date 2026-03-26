# MeetMind – AI Meeting Summarizer Chrome Extension

Automatically capture captions from your meetings and generate AI-powered summaries using Claude.

## Supported Platforms
- **Google Meet** — meet.google.com
- **Zoom** (Web App) — zoom.us
- **Microsoft Teams** — teams.microsoft.com
- **Google Classroom** — classroom.google.com
- **Webex** — webex.com

---

## Installation

### 1. Get an Anthropic API Key
- Go to [console.anthropic.com](https://console.anthropic.com)
- Create an account and generate an API key (starts with `sk-ant-`)

### 2. Load the Extension in Chrome
1. Open Chrome and navigate to `chrome://extensions/`
2. Enable **Developer Mode** (toggle in top-right)
3. Click **"Load unpacked"**
4. Select the `meeting-summarizer` folder
5. The MeetMind icon will appear in your toolbar

### 3. Add Your API Key
1. Click the MeetMind extension icon
2. Go to the **Settings** tab
3. Paste your Anthropic API key and click **Save**

---

## How to Use

### Capturing a Meeting
1. **Join your meeting** on any supported platform
2. **Enable captions/live transcription** on the platform:
   - **Google Meet**: Click `CC` button at the bottom
   - **Zoom**: Click `CC` → `Show Subtitle` in the toolbar
   - **MS Teams**: Click `...More` → `Turn on live captions`
3. **Click the MeetMind icon** and go to the **Capture** tab
4. Click **▶ Start** to begin capturing
5. The dot will turn red and you'll see the line count increase

### Generating a Summary
1. Go to the **Summary** tab
2. Choose your summary type:
   - **Concise** — 5 bullet points, fast overview
   - **Detailed** — Full structured summary with sections
   - **Action Items** — Only tasks and owners
   - **Q&A** — Questions asked and answers given
3. Click **✦ Generate Summary**
4. Copy or download your summary

### Viewing the Transcript
- Go to the **Transcript** tab to see all captured lines
- Click **Refresh** to update the view
- Click **Clear All** to reset

---

## Project Structure

```
meeting-summarizer/
├── manifest.json          # Extension config
├── popup.html             # Popup UI
├── icons/                 # Extension icons (add your own)
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── src/
    ├── popup.js           # Popup UI logic
    ├── content.js         # Injected into meeting pages
    └── background.js      # Service worker, Claude API calls
```

---

## Adding Icons

You need to create 3 icon files in the `icons/` folder:
- `icon16.png` (16×16)
- `icon48.png` (48×48)
- `icon128.png` (128×128)

You can use any image editor or generate them with an AI image tool.
Simple placeholder: use a solid colored square with "MM" text.

---

## How It Works

1. **content.js** is injected into meeting pages and uses a `MutationObserver` to detect when caption text appears in the DOM
2. Caption lines are sent to **background.js** via Chrome messaging, stored per-tab
3. When you click "Generate Summary," **background.js** sends the full transcript to the Claude API
4. The summary is returned and displayed in the popup

### Caption Detection Strategy
The extension uses two methods:
- **MutationObserver** — watches for new DOM nodes (best for real-time captions)
- **Polling** — checks known selectors every 1.5 seconds as fallback

---

## Limitations & Notes

- **Zoom desktop app** — The extension only works with the Zoom web app (zoom.us in browser). The desktop app is not accessible to Chrome extensions.
- **Captions must be enabled** — The extension captures text from the page DOM; you must enable captions on the meeting platform.
- **API costs** — Summarization uses the Claude Sonnet model; typical meeting summaries cost a few cents.
- **Privacy** — Transcripts are stored locally in Chrome memory only. API key is stored in Chrome local storage (not synced).

---

## Troubleshooting

**"Could not connect to page"**
→ Refresh the meeting page and try again.

**"No transcript captured"**
→ Make sure captions are enabled on your meeting platform.

**Transcript shows no lines**
→ Some platforms update captions dynamically. Try the Transcript tab to verify capture is working.

**API Error**
→ Check your API key in Settings. Make sure you have credits in your Anthropic account.
