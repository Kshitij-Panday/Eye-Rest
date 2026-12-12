# Personal Projects — EyeRest

A repository containing **EyeRest**, a lightweight desktop eye-care reminder application built with Electron to help reduce digital eye strain using the **20-20-20 rule** (every 20 minutes, look at something 20 feet away for 20 seconds).

## Repository Structure

```text
Personal Projects/
├── .gitignore
├── README.md
└── eye-rest-app/
    ├── assets/              # App and tray icons (icon.png, icon.ico)
    ├── scripts/             # Build helpers (generate-icon.js)
    ├── src/
    │   ├── main/            # Electron main process, settings store, timer engine, tray icons
    │   ├── preload/         # Context-isolated preload bridge
    │   └── renderer/        # Main settings UI, break overlay UI, styles, Web Audio chime
    ├── tests/               # Node test suite (app.test.js)
    ├── package.json
    └── README.md
```

## Features

- **Flexible Work Intervals**: Choose from presets (`15 min`, `20 min`, `30 min`, `45 min`, `1 hour`) or set a custom interval (`1–240` minutes).
- **Customizable Break Duration**: Choose `20 sec`, `30 sec`, `60 sec`, or set a custom duration (`5–300` seconds).
- **Two Break Popup Modes**:
  - **Floating Popup**: Always-on-top reminder card on the active display.
  - **Full-Screen Overlay**: Dimmed overlay on the primary display or across all connected displays.
- **System Tray Support**: Runs in the background with status tooltip, Pause/Resume, Take Break Now, Reset, and quick interval switching.
- **Smart Controls & Preferences**:
  - Optional break skipping (`Esc` / Skip button) and configurable snooze (`Disabled`, `1`, `3`, `5`, or `10` minutes)
  - 15-second pre-break desktop notification
  - Gentle synthesized Web Audio chime on break start/finish (no external audio assets required)
  - Auto-pause on system idle with automatic timer reset upon return
  - Dark & Light themes, minimize-to-tray on close, start minimized, and launch at login (when packaged)
  - Daily completed and skipped break statistics

## Getting Started

### Prerequisites

- [Node.js](https://nodejs.org/) (v18+ recommended, with `npm`)

### Install & Run

```powershell
cd eye-rest-app
npm install
npm start
```

### Run Tests

```powershell
cd eye-rest-app
npm test
```

### Build Windows Installer

Generates the app icons and packages a Windows NSIS installer into `eye-rest-app/dist/`:

```powershell
cd eye-rest-app
npm run dist
```

## License

MIT — see [`eye-rest-app/package.json`](eye-rest-app/package.json).
