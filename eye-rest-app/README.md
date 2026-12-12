# EyeRest (20-20-20 Eye Care Reminder)

A lightweight desktop reminder app built with Electron to help prevent digital eye strain using the **20-20-20 rule** (every 20 minutes, look 20 feet away for 20 seconds).

## Features

- **Interval Presets & Custom Timing**: Choose `15 min`, `20 min (20-20-20)`, `30 min`, `45 min`, `1 hour`, or set any custom interval (`1–240` minutes).
- **Custom Break Duration**: Choose `20 sec`, `30 sec`, `60 sec`, or any custom duration (`5–300` seconds).
- **Two Popup Modes**:
  - **Floating Popup**: Always-on-top reminder card on your active display.
  - **Full-Screen Overlay**: Dimmed backdrop across your primary or all connected monitors.
- **System Tray Background Mode**: Runs quietly in the system tray with quick status tooltip, Pause/Resume, Take Break Now, Reset, and Quick Interval switching.
- **Customizable Behavior**:
  - Allow or disallow skipping breaks (`Esc` / Skip button)
  - Snooze breaks (`Disabled`, `1`, `3`, `5`, or `10` minutes)
  - Gentle synthesized chime on break start/finish (no external audio files)
  - 15-second pre-break desktop notification
  - Auto-pause when computer is idle (resets timer when you return)
  - Dark & Light themes, minimize to tray on close, start minimized, and launch at startup (when packaged)
  - Daily completed/skipped break counter

## Running Locally

```powershell
npm install
npm start
```

## Running Tests

```powershell
npm test
```
