const RING_CIRCUMFERENCE = 2 * Math.PI * 78;

let currentSettings = null;
let currentState = null;

const el = {
  themeToggleBtn: document.getElementById('themeToggleBtn'),
  minimizeTrayBtn: document.getElementById('minimizeTrayBtn'),
  statusPill: document.getElementById('statusPill'),
  statusText: document.getElementById('statusText'),
  progressRing: document.getElementById('progressRing'),
  timeReadout: document.getElementById('timeReadout'),
  timeSub: document.getElementById('timeSub'),
  pauseResumeBtn: document.getElementById('pauseResumeBtn'),
  resetTimerBtn: document.getElementById('resetTimerBtn'),
  breakNowBtn: document.getElementById('breakNowBtn'),
  statsDate: document.getElementById('statsDate'),
  completedCount: document.getElementById('completedCount'),
  skippedCount: document.getElementById('skippedCount'),
  intervalChips: Array.from(document.querySelectorAll('#intervalPresets .chip')),
  customIntervalInput: document.getElementById('customIntervalInput'),
  applyIntervalBtn: document.getElementById('applyIntervalBtn'),
  breakChips: Array.from(document.querySelectorAll('#breakPresets .chip')),
  customBreakInput: document.getElementById('customBreakInput'),
  applyBreakBtn: document.getElementById('applyBreakBtn'),
  styleFloatingBtn: document.getElementById('styleFloatingBtn'),
  styleFullscreenBtn: document.getElementById('styleFullscreenBtn'),
  allDisplaysRow: document.getElementById('allDisplaysRow'),
  fullscreenAllDisplaysToggle: document.getElementById('fullscreenAllDisplaysToggle'),
  allowSkipToggle: document.getElementById('allowSkipToggle'),
  snoozeSelect: document.getElementById('snoozeSelect'),
  soundToggle: document.getElementById('soundToggle'),
  testSoundBtn: document.getElementById('testSoundBtn'),
  preWarningToggle: document.getElementById('preWarningToggle'),
  autoPauseIdleToggle: document.getElementById('autoPauseIdleToggle'),
  idleMinutesSelect: document.getElementById('idleMinutesSelect'),
  minimizeTrayToggle: document.getElementById('minimizeTrayToggle'),
  startMinimizedToggle: document.getElementById('startMinimizedToggle'),
  launchStartupToggle: document.getElementById('launchStartupToggle')
};

function formatClock(totalSeconds) {
  const secs = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function renderState(state) {
  if (!state) return;
  currentState = state;

  const isPaused = state.status === 'paused' || state.status === 'idle_paused';
  const onBreak = state.status === 'on_break';

  el.statusPill.classList.toggle('paused', isPaused);
  el.progressRing.classList.toggle('paused', isPaused);
  el.progressRing.classList.toggle('on-break', onBreak);

  if (onBreak) {
    el.statusText.textContent = 'Taking Break';
    el.timeReadout.textContent = `${state.remainingBreakSeconds}s`;
    el.timeSub.textContent = 'look 20 feet away';
    const ratio = state.totalBreakSeconds > 0
      ? state.remainingBreakSeconds / state.totalBreakSeconds
      : 0;
    el.progressRing.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - ratio));
  } else {
    if (state.status === 'paused') {
      el.statusText.textContent = 'Paused';
    } else if (state.status === 'idle_paused') {
      el.statusText.textContent = 'Auto-Paused (Idle)';
    } else if (state.isSnoozed) {
      el.statusText.textContent = 'Snoozed';
    } else {
      el.statusText.textContent = 'Active';
    }

    el.timeReadout.textContent = formatClock(state.remainingWorkSeconds);
    el.timeSub.textContent = isPaused ? 'timer paused' : 'until next break';

    const ratio = state.totalWorkSeconds > 0
      ? state.remainingWorkSeconds / state.totalWorkSeconds
      : 0;
    el.progressRing.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - ratio));
  }

  el.pauseResumeBtn.textContent = isPaused ? 'Resume' : 'Pause';
  el.pauseResumeBtn.disabled = onBreak;
  el.resetTimerBtn.disabled = onBreak;
  el.breakNowBtn.disabled = onBreak;
}

function renderSettings(settings) {
  if (!settings) return;
  currentSettings = settings;

  document.body.dataset.theme = settings.theme;
  el.themeToggleBtn.textContent = settings.theme === 'dark' ? 'Light Theme' : 'Dark Theme';

  el.intervalChips.forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.interval) === settings.intervalMinutes);
  });
  el.customIntervalInput.value = String(settings.intervalMinutes);

  el.breakChips.forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.break) === settings.breakSeconds);
  });
  el.customBreakInput.value = String(settings.breakSeconds);

  el.styleFloatingBtn.classList.toggle('active', settings.popupStyle === 'floating');
  el.styleFullscreenBtn.classList.toggle('active', settings.popupStyle === 'fullscreen');
  el.allDisplaysRow.classList.toggle('hidden', settings.popupStyle !== 'fullscreen');

  el.fullscreenAllDisplaysToggle.checked = settings.fullscreenAllDisplays;
  el.allowSkipToggle.checked = settings.allowSkip;
  el.snoozeSelect.value = String(settings.snoozeMinutes);
  el.soundToggle.checked = settings.soundEnabled;
  el.preWarningToggle.checked = settings.preBreakWarningEnabled;
  el.autoPauseIdleToggle.checked = settings.autoPauseOnIdle;
  el.idleMinutesSelect.value = String(settings.idleThresholdMinutes);
  el.idleMinutesSelect.disabled = !settings.autoPauseOnIdle;
  el.minimizeTrayToggle.checked = settings.minimizeToTrayOnClose;
  el.startMinimizedToggle.checked = settings.startMinimizedToTray;
  el.launchStartupToggle.checked = settings.launchAtStartup;

  if (settings.stats) {
    el.statsDate.textContent = settings.stats.date;
    el.completedCount.textContent = String(settings.stats.completed);
    el.skippedCount.textContent = String(settings.stats.skipped);
  }
}

async function patchSettings(partial) {
  const updated = await window.eyeRest.updateSettings(partial);
  renderSettings(updated);
}

function bindEvents() {
  el.themeToggleBtn.addEventListener('click', () => {
    const nextTheme = currentSettings?.theme === 'dark' ? 'light' : 'dark';
    patchSettings({ theme: nextTheme });
  });

  el.minimizeTrayBtn.addEventListener('click', () => {
    window.eyeRest.hideToTray();
  });

  el.pauseResumeBtn.addEventListener('click', async () => {
    const state = await window.eyeRest.togglePause();
    renderState(state);
  });

  el.resetTimerBtn.addEventListener('click', async () => {
    const state = await window.eyeRest.resetTimer();
    renderState(state);
  });

  el.breakNowBtn.addEventListener('click', async () => {
    const state = await window.eyeRest.triggerBreakNow();
    renderState(state);
  });

  el.intervalChips.forEach((btn) => {
    btn.addEventListener('click', () => {
      patchSettings({ intervalMinutes: Number(btn.dataset.interval) });
    });
  });

  el.applyIntervalBtn.addEventListener('click', () => {
    const val = Number(el.customIntervalInput.value);
    if (Number.isFinite(val)) {
      patchSettings({ intervalMinutes: val });
    }
  });

  el.customIntervalInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      el.applyIntervalBtn.click();
    }
  });

  el.breakChips.forEach((btn) => {
    btn.addEventListener('click', () => {
      patchSettings({ breakSeconds: Number(btn.dataset.break) });
    });
  });

  el.applyBreakBtn.addEventListener('click', () => {
    const val = Number(el.customBreakInput.value);
    if (Number.isFinite(val)) {
      patchSettings({ breakSeconds: val });
    }
  });

  el.customBreakInput.addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
      el.applyBreakBtn.click();
    }
  });

  el.styleFloatingBtn.addEventListener('click', () => patchSettings({ popupStyle: 'floating' }));
  el.styleFullscreenBtn.addEventListener('click', () => patchSettings({ popupStyle: 'fullscreen' }));

  el.fullscreenAllDisplaysToggle.addEventListener('change', (e) => {
    patchSettings({ fullscreenAllDisplays: e.target.checked });
  });

  el.allowSkipToggle.addEventListener('change', (e) => {
    patchSettings({ allowSkip: e.target.checked });
  });

  el.snoozeSelect.addEventListener('change', (e) => {
    patchSettings({ snoozeMinutes: Number(e.target.value) });
  });

  el.soundToggle.addEventListener('change', (e) => {
    patchSettings({ soundEnabled: e.target.checked });
  });

  el.testSoundBtn.addEventListener('click', () => {
    window.playEyeRestChime('start');
  });

  el.preWarningToggle.addEventListener('change', (e) => {
    patchSettings({ preBreakWarningEnabled: e.target.checked });
  });

  el.autoPauseIdleToggle.addEventListener('change', (e) => {
    patchSettings({ autoPauseOnIdle: e.target.checked });
  });

  el.idleMinutesSelect.addEventListener('change', (e) => {
    patchSettings({ idleThresholdMinutes: Number(e.target.value) });
  });

  el.minimizeTrayToggle.addEventListener('change', (e) => {
    patchSettings({ minimizeToTrayOnClose: e.target.checked });
  });

  el.startMinimizedToggle.addEventListener('change', (e) => {
    patchSettings({ startMinimizedToTray: e.target.checked });
  });

  el.launchStartupToggle.addEventListener('change', (e) => {
    patchSettings({ launchAtStartup: e.target.checked });
  });
}

async function init() {
  bindEvents();

  const { settings, state } = await window.eyeRest.getBootstrap();
  renderSettings(settings);
  renderState(state);

  window.eyeRest.onStateChange((nextState) => renderState(nextState));
  window.eyeRest.onSettingsChange((nextSettings) => renderSettings(nextSettings));
  window.eyeRest.onPlaySound(({ type }) => {
    window.playEyeRestChime(type);
  });
}

init();
