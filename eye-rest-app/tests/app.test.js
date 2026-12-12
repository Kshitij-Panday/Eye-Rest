const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  createDefaultSettings,
  sanitizeSettings,
  SettingsStore
} = require('../src/main/settings');
const { TimerEngine } = require('../src/main/timerEngine');

test('createDefaultSettings uses 20-20-20 defaults', () => {
  const settings = createDefaultSettings(new Date('2026-12-12T10:00:00'));
  assert.equal(settings.intervalMinutes, 20);
  assert.equal(settings.breakSeconds, 20);
  assert.equal(settings.popupStyle, 'floating');
  assert.equal(settings.stats.date, '2026-12-12');
  assert.equal(settings.stats.completed, 0);
  assert.equal(settings.stats.skipped, 0);
});

test('sanitizeSettings clamps custom durations and rejects invalid enums', () => {
  const sanitized = sanitizeSettings({
    intervalMinutes: 999,
    breakSeconds: 1,
    popupStyle: 'invalid-mode',
    snoozeMinutes: 99,
    theme: 'neon'
  });

  assert.equal(sanitized.intervalMinutes, 240);
  assert.equal(sanitized.breakSeconds, 5);
  assert.equal(sanitized.popupStyle, 'floating');
  assert.equal(sanitized.snoozeMinutes, 3);
  assert.equal(sanitized.theme, 'dark');
});

test('SettingsStore persists updates and daily break counts', () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eyerest-test-'));
  const filePath = path.join(tempDir, 'settings.json');

  const store = new SettingsStore(filePath);
  const initial = store.load();
  assert.equal(initial.intervalMinutes, 20);

  store.update({ intervalMinutes: 45, popupStyle: 'fullscreen', allowSkip: false });
  store.recordBreakOutcome('completed');
  store.recordBreakOutcome('skipped');

  const reloadedStore = new SettingsStore(filePath);
  const reloaded = reloadedStore.load();
  assert.equal(reloaded.intervalMinutes, 45);
  assert.equal(reloaded.popupStyle, 'fullscreen');
  assert.equal(reloaded.allowSkip, false);
  assert.equal(reloaded.stats.completed, 1);
  assert.equal(reloaded.stats.skipped, 1);

  fs.rmSync(tempDir, { recursive: true, force: true });
});

test('TimerEngine counts down, warns before break, triggers break, and completes', () => {
  let now = 1_000_000;
  const settings = createDefaultSettings();
  settings.intervalMinutes = 2; // 120s
  settings.breakSeconds = 20;

  const engine = new TimerEngine(settings, () => now);
  const events = [];
  engine.on('break:warning', () => events.push('warning'));
  engine.on('break:start', () => events.push('start'));
  engine.on('break:end', ({ outcome }) => events.push(`end:${outcome}`));

  // Advance 106 seconds -> 14s remaining -> pre-break warning triggers
  now += 106_000;
  let state = engine.tick();
  assert.equal(state.status, 'running');
  assert.equal(state.remainingWorkSeconds, 14);
  assert.deepEqual(events, ['warning']);

  // Advance remaining 14 seconds -> break starts
  now += 14_000;
  state = engine.tick();
  assert.equal(state.status, 'on_break');
  assert.equal(state.remainingBreakSeconds, 20);
  assert.deepEqual(events, ['warning', 'start']);

  // Advance 20 seconds -> break completes and work timer resets to 2m
  now += 20_000;
  state = engine.tick();
  assert.equal(state.status, 'running');
  assert.equal(state.remainingWorkSeconds, 120);
  assert.deepEqual(events, ['warning', 'start', 'end:completed']);
});

test('TimerEngine handles pause, snooze, skip restrictions, and idle auto-pause', () => {
  let now = 5_000_000;
  const settings = createDefaultSettings();
  settings.intervalMinutes = 20;
  settings.breakSeconds = 20;
  settings.snoozeMinutes = 3;
  settings.allowSkip = false;
  settings.autoPauseOnIdle = true;
  settings.idleThresholdMinutes = 5;

  const engine = new TimerEngine(settings, () => now);

  // Manual pause freezes countdown
  engine.togglePause();
  now += 60_000;
  let state = engine.tick();
  assert.equal(state.status, 'paused');
  assert.equal(state.remainingWorkSeconds, 1200);

  // Resume
  engine.togglePause();
  now += 30_000;
  state = engine.tick();
  assert.equal(state.status, 'running');
  assert.equal(state.remainingWorkSeconds, 1170);

  // Idle auto-pause and reset upon return
  engine.handleSystemIdle(305);
  assert.equal(engine.getState().status, 'idle_paused');
  engine.handleSystemIdle(2);
  assert.equal(engine.getState().status, 'running');
  assert.equal(engine.getState().remainingWorkSeconds, 1200);

  // Trigger break: skip should fail when allowSkip is false, snooze should work
  engine.triggerBreakNow();
  assert.equal(engine.skipBreak(), false);
  assert.equal(engine.getState().status, 'on_break');

  assert.equal(engine.snooze(3), true);
  state = engine.getState();
  assert.equal(state.status, 'running');
  assert.equal(state.isSnoozed, true);
  assert.equal(state.remainingWorkSeconds, 180);
});
