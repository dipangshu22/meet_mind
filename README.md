# MeetMind – AI Meeting Summarizer

> Free, open-source Chrome extension that captures live meeting captions and generates AI-powered summaries using Groq.

![Version](https://img.shields.io/badge/version-2.0.0-6366f1) ![License](https://img.shields.io/badge/license-MIT-22d3a0) ![Manifest](https://img.shields.io/badge/manifest-v3-f59e0b)

## Features

- **Live caption capture** — works with Google Meet, Zoom (web), MS Teams, Webex, Google Classroom
- **4 summary types** — Concise, Detailed, Action Items, Q&A
- **Free AI** — powered by Groq's free API tier (llama-3.1-8b-instant)
- **100% private** — transcripts stay in your browser memory only
- **Dark mode UI** — clean, minimal design
- **5 summaries/day** free limit — resets at midnight

## Installation

### 1. Get a Free Groq API Key
- Visit [console.groq.com](https://console.groq.com)
- Sign up and go to **API Keys → Create API Key**
- Copy your key (starts with `gsk_`)

### 2. Load in Chrome
1. Go to `chrome://extensions`
2. Enable **Developer Mode** (top-right toggle)
3. Click **Load unpacked** and select this folder
4. Pin MeetMind via the 🧩 toolbar icon

### 3. Add Your API Key
- Click the MeetMind icon → **Settings** tab
- Paste your `gsk_...` key and click Save

## How to Use

1. Join a meeting on any supported platform
2. **Enable captions** on the platform (CC button)
3. Click the MeetMind icon → **Capture** tab → **▶ Start**
4. After the meeting → **Summary** tab → choose type → **✦ Generate**
5. Copy or download your summary

## Project Structure

```
meeting-summarizer/
├── manifest.json          # Extension config (Manifest V3)
├── popup.html             # Popup UI
├── icons/                 # Extension icons
│   ├── icon16.png
│   ├── icon48.png
│   └── icon128.png
└── src/
    ├── popup.js           # UI logic, onboarding, usage tracking
    ├── content.js         # Injected into meeting pages
    └── background.js      # Service worker, Groq API calls
```

## Changing the Model

Edit the `GROQ_MODEL` constant in `src/background.js`:

```js
const GROQ_MODEL = "llama-3.1-8b-instant";   // fast (default)
// const GROQ_MODEL = "llama-3.3-70b-versatile"; // smarter, still free
```

## Privacy

- Transcripts are stored **only in Chrome's in-memory runtime** — cleared when the tab closes
- Your API key is stored in **Chrome local storage** — never synced or sent to any server except Groq
- No analytics, no tracking, no external servers

## Limitations

- Zoom **desktop app** is not supported — use zoom.us in Chrome instead
- Captions **must be enabled** on the meeting platform
- Very long meetings may hit Groq's token limit — consider splitting into chunks

## License

MIT — free to use, modify, and distribute.
