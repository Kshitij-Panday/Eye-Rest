const RING_CIRCUMFERENCE = 2 * Math.PI * 60;

const params = new URLSearchParams(window.location.search);
if (params.get('mode') === 'floating') {
  document.body.classList.add('mode-floating');
}

const el = {
  breakSeconds: document.getElementById('breakSeconds'),
  breakProgressRing: document.getElementById('breakProgressRing'),
  snoozeBtn: document.getElementById('snoozeBtn'),
  skipBtn: document.getElementById('skipBtn'),
  escHint: document.getElementById('escHint')
};

let currentSettings = null;

function renderBreakState(state) {
  if (!state) return;
  el.breakSeconds.textContent = String(state.remainingBreakSeconds);
  const ratio = state.totalBreakSeconds > 0
    ? state.remainingBreakSeconds / state.totalBreakSeconds
    : 0;
  el.breakProgressRing.style.strokeDashoffset = String(RING_CIRCUMFERENCE * (1 - ratio));
}

function renderBreakSettings(settings) {
  if (!settings) return;
  currentSettings = settings;

  if (settings.snoozeMinutes > 0) {
    el.snoozeBtn.classList.remove('hidden');
    el.snoozeBtn.textContent = `Snooze ${settings.snoozeMinutes} min`;
  } else {
    el.snoozeBtn.classList.add('hidden');
  }

  el.skipBtn.classList.toggle('hidden', !settings.allowSkip);
  el.escHint.textContent = settings.allowSkip
    ? 'Press Esc to skip, or wait for the timer to finish'
    : 'Window closes automatically when the break ends';
}

el.snoozeBtn.addEventListener('click', () => {
  if (currentSettings && currentSettings.snoozeMinutes > 0) {
    window.eyeRest.snoozeBreak(currentSettings.snoozeMinutes);
  }
});

el.skipBtn.addEventListener('click', () => {
  if (currentSettings && currentSettings.allowSkip) {
    window.eyeRest.skipBreak();
  }
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && currentSettings && currentSettings.allowSkip) {
    window.eyeRest.skipBreak();
  }
});

async function init() {
  const { settings, state } = await window.eyeRest.getBootstrap();
  renderBreakSettings(settings);
  renderBreakState(state);

  window.eyeRest.onStateChange((nextState) => renderBreakState(nextState));
  window.eyeRest.onSettingsChange((nextSettings) => renderBreakSettings(nextSettings));
}

init();
