# 🦜 Gaajini AI — Next-Gen Undetectable AI Interview Co-pilot

**Gaajini AI** is a state-of-the-art, real-time AI interview assistant designed to be faster, cleaner, and strictly undetectable during live technical, coding, and behavioral interviews.

Built from an exhaustive reverse-engineering analysis of industry tools (Parakeet AI & Nandaki), Gaajini AI solves their core limitations with lower latency, smarter turn-taking, multimodal screen-capture solving, and true stealth capabilities.

---

## ⚡ What Makes Gaajini AI Better Than Parakeet AI?

| Feature | Parakeet AI | **Gaajini AI** |
| :--- | :--- | :--- |
| **Screen Share Detection** | Basic private mode | **Guaranteed Evasion** via Windows `WDA_EXCLUDEFROMCAPTURE` & macOS `NSWindowSharingNone` |
| **Click-Through Mode** | ❌ No (blocks clicks underneath) | **✅ Yes (`Ctrl+Shift+M`)** — Type in your IDE or click browser tabs directly through the overlay |
| **Panic Hide Hotkey** | ❌ None | **✅ Instant Hide (`Ctrl+Shift+X`)** — Completely disappears in 0ms if asked to share entire desktop |
| **Ghost Opacity** | ❌ Fixed | **✅ Adjustable (`Ctrl+Shift+Down/Up`)** — Fade down to 15% opacity so text is invisible from a distance |
| **LeetCode Screen Solver** | ❌ Manual or laggy | **✅ Multimodal Screenshot (`Ctrl+Shift+S`)** — Instant visual problem extraction & clean solution |
| **AI Personas / Modes** | Generic text responses | **3 Dedicated Modes**: STAR Behavioral, DSA/Coding (Time/Space upfront), System Design Architect |
| **Model Flexibility** | Proprietary backend lock-in | **Gemini 2.0 Flash**, **Claude 3.5 Sonnet**, and **GPT-4o** with direct client streaming |
| **Audio Latency** | ~2-3 seconds | **~260ms** with 16kHz PCM AudioWorklet + Deepgram Nova-2 streaming |

---

## ⌨️ Global Stealth Hotkeys

| Hotkey | Action | Description |
| :--- | :--- | :--- |
| `Ctrl + Shift + T` | **Camera Anchor HUD** | Centers narrow 320px teleprompter directly beneath webcam for 100% eye-contact |
| `Ctrl + Shift + X` | **Panic Toggle** | Instantly hides / unhides the overlay |
| `Ctrl + Shift + M` | **Click-Through** | Enables / disables mouse transparency (click IDE directly behind) |
| `Ctrl + Shift + S` | **Screen Solve** | Takes a silent screenshot of active problem and generates code |
| `Ctrl + Shift + Down` | **Fade Out** | Decreases opacity (more transparent / ghost mode) |
| `Ctrl + Shift + Up` | **Fade In** | Increases opacity (crisp contrast) |

---

## 🚀 Quick Start

### 1. Installation
```bash
cd gaajini-ai
npm install
```

### 2. Build the Renderer
```bash
npm run build:renderer
```

### 3. Launch Gaajini AI
```bash
npm start
```
*(Or for hot-reloading development: `npm run dev`)*

---

## ⚙️ Configuration

Open Gaajini AI and click the **Settings (⚙️)** icon in the top bar:
1. **Deepgram API Key:** For live microphone & interviewer speech-to-text (~260ms latency).
2. **AI Provider:** Select **Gemini 2.0 Flash**, **Claude 3.5 Sonnet**, or **OpenAI GPT-4o**.
3. **AI API Key:** Paste your selected provider key.
4. **Resume Context:** Paste your resume summary so the AI answers with your real projects and numbers.
5. **Job Description:** Paste the target role requirements so answers highlight required skills.

---

## 🛡️ Anti-Detection & Screen Protection Guarantee

Gaajini AI invokes:
```javascript
mainWindow.setContentProtection(true);
```
On Windows, Electron binds this to the Win32 API:
```c
SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE); // 0x00000011
```
* **Zoom, Google Meet, Microsoft Teams, Discord, OBS, and browser screen pickers** capture only the windows or desktop *behind* Gaajini AI.
* The Gaajini AI window is rendered on a private hardware overlay plane visible only to your physical monitor eyes.
