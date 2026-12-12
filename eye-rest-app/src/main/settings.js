const fs = require('node:fs');
const path = require('node:path');

const INTERVAL_PRESETS_MINUTES = [15, 20, 30, 45, 60];
const BREAK_PRESETS_SECONDS = [20, 30, 60];
const SNOOZE_OPTIONS_MINUTES = [0, 1, 3, 5, 10];
const POPUP_STYLES = ['floating', 'fullscreen'];
const THEMES = ['dark', 'light'];

function getTodayDateString(now = new Date()) {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createDefaultSettings(now = new Date()) {
  return {
    intervalMinutes: 20,
    breakSeconds: 20,
    popupStyle: 'floating',
    fullscreenAllDisplays: true,
    allowSkip: true,
    snoozeMinutes: 3,
    soundEnabled: true,
    preBreakWarningEnabled: true,
    autoPauseOnIdle: true,
    idleThresholdMinutes: 5,
    minimizeToTrayOnClose: true,
    startMinimizedToTray: false,
    launchAtStartup: false,
    theme: 'dark',
    stats: {
      date: getTodayDateString(now),
      completed: 0,
      skipped: 0
    }
  };
}

function clampInteger(value, min, max, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

function normalizeStats(rawStats, now = new Date()) {
  const today = getTodayDateString(now);
  if (!rawStats || typeof rawStats !== 'object' || rawStats.date !== today) {
    return { date: today, completed: 0, skipped: 0 };
  }
  return {
    date: today,
    completed: clampInteger(rawStats.completed, 0, 100000, 0),
    skipped: clampInteger(rawStats.skipped, 0, 100000, 0)
  };
}

function sanitizeSettings(input = {}, base = createDefaultSettings()) {
  const source = input && typeof input === 'object' ? input : {};
  const merged = { ...base };

  merged.intervalMinutes = clampInteger(source.intervalMinutes, 1, 240, base.intervalMinutes);
  merged.breakSeconds = clampInteger(source.breakSeconds, 5, 300, base.breakSeconds);
  merged.popupStyle = POPUP_STYLES.includes(source.popupStyle) ? source.popupStyle : base.popupStyle;
  merged.fullscreenAllDisplays =
    typeof source.fullscreenAllDisplays === 'boolean'
      ? source.fullscreenAllDisplays
      : base.fullscreenAllDisplays;
  merged.allowSkip = typeof source.allowSkip === 'boolean' ? source.allowSkip : base.allowSkip;
  merged.snoozeMinutes = SNOOZE_OPTIONS_MINUTES.includes(Number(source.snoozeMinutes))
    ? Number(source.snoozeMinutes)
    : base.snoozeMinutes;
  merged.soundEnabled =
    typeof source.soundEnabled === 'boolean' ? source.soundEnabled : base.soundEnabled;
  merged.preBreakWarningEnabled =
    typeof source.preBreakWarningEnabled === 'boolean'
      ? source.preBreakWarningEnabled
      : base.preBreakWarningEnabled;
  merged.autoPauseOnIdle =
    typeof source.autoPauseOnIdle === 'boolean' ? source.autoPauseOnIdle : base.autoPauseOnIdle;
  merged.idleThresholdMinutes = clampInteger(
    source.idleThresholdMinutes,
    1,
    60,
    base.idleThresholdMinutes
  );
  merged.minimizeToTrayOnClose =
    typeof source.minimizeToTrayOnClose === 'boolean'
      ? source.minimizeToTrayOnClose
      : base.minimizeToTrayOnClose;
  merged.startMinimizedToTray =
    typeof source.startMinimizedToTray === 'boolean'
      ? source.startMinimizedToTray
      : base.startMinimizedToTray;
  merged.launchAtStartup =
    typeof source.launchAtStartup === 'boolean' ? source.launchAtStartup : base.launchAtStartup;
  merged.theme = THEMES.includes(source.theme) ? source.theme : base.theme;
  merged.stats = normalizeStats(source.stats !== undefined ? source.stats : base.stats);

  return merged;
}

class SettingsStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.settings = createDefaultSettings();
  }

  load() {
    const defaults = createDefaultSettings();
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw);
        this.settings = sanitizeSettings(parsed, defaults);
      } else {
        this.settings = defaults;
        this.save();
      }
    } catch {
      this.settings = defaults;
    }
    return this.get();
  }

  get() {
    this.settings.stats = normalizeStats(this.settings.stats);
    return structuredClone(this.settings);
  }

  update(partial) {
    const next = sanitizeSettings({ ...this.settings, ...partial }, this.settings);
    this.settings = next;
    this.save();
    return this.get();
  }

  recordBreakOutcome(outcome) {
    const stats = normalizeStats(this.settings.stats);
    if (outcome === 'completed') {
      stats.completed += 1;
    } else if (outcome === 'skipped') {
      stats.skipped += 1;
    }
    this.settings.stats = stats;
    this.save();
    return this.get();
  }

  save() {
    const dir = path.dirname(this.filePath);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(this.filePath, JSON.stringify(this.settings, null, 2), 'utf8');
  }
}

module.exports = {
  INTERVAL_PRESETS_MINUTES,
  BREAK_PRESETS_SECONDS,
  SNOOZE_OPTIONS_MINUTES,
  POPUP_STYLES,
  THEMES,
  getTodayDateString,
  createDefaultSettings,
  sanitizeSettings,
  SettingsStore
};
