# VibeCheck — Tone Analyzer for Messages

A Chrome Extension that analyzes the emotional tone of text you're writing — helping you catch unintentionally harsh, passive-aggressive, or overly formal messages before sending.

## Features

- **Real-time tone analysis** — Highlights emotional tone as you type
- **Tone categories** — Friendly, professional, aggressive, passive-aggressive, sarcastic, neutral
- **Suggestions** — Alternative phrasings for problematic tone
- **Works anywhere** — Email composers, chat apps, social media
- **100% local** — NLP runs in-browser, no text sent anywhere

## Installation

1. Open `chrome://extensions/`
2. Enable "Developer mode"
3. Click "Load unpacked"
4. Select the `extension/` folder

## Privacy

- ❌ No text sent to any server
- ❌ No AI API calls (local sentiment analysis)
- ❌ No tracking
- ✅ All analysis runs in-browser via rule-based NLP

## Permissions

| Permission | Why |
|---|---|
| `storage` | Save user preferences |
| `activeTab` | Read text in input fields on the current page |

**Note:** No host_permissions — minimal permission footprint.

## License

MIT
