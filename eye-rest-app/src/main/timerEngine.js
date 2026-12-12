const { EventEmitter } = require('node:events');

const PRE_BREAK_WARNING_SECONDS = 15;

class TimerEngine extends EventEmitter {
  /**
   * Pure countdown and break-state controller.
   * Uses explicit elapsed-second ticks or wall-clock delta tracking so it works reliably
   * across system sleep/wake and in deterministic unit tests.
   */
  constructor(initialSettings, nowFn = () => Date.now()) {
    super();
    this.nowFn = nowFn;
    this.settings = { ...initialSettings };
    this.status = 'running'; // 'running' | 'paused' | 'idle_paused' | 'on_break'
    this.remainingWorkMs = this.settings.intervalMinutes * 60 * 1000;
    this.remainingBreakMs = this.settings.breakSeconds * 1000;
    this.isSnoozed = false;
    this.preBreakWarningSent = false;
    this.lastTickMs = this.nowFn();
  }

  getState() {
    const totalWorkMs = this.isSnoozed
      ? Math.max(1, this.settings.snoozeMinutes) * 60 * 1000
      : this.settings.intervalMinutes * 60 * 1000;

    return {
      status: this.status,
      isSnoozed: this.isSnoozed,
      remainingWorkSeconds: Math.max(0, Math.ceil(this.remainingWorkMs / 1000)),
      totalWorkSeconds: Math.round(totalWorkMs / 1000),
      remainingBreakSeconds: Math.max(0, Math.ceil(this.remainingBreakMs / 1000)),
      totalBreakSeconds: this.settings.breakSeconds
    };
  }

  updateSettings(nextSettings, { resetWorkTimer = false } = {}) {
    const previousInterval = this.settings.intervalMinutes;
    this.settings = { ...nextSettings };

    if (resetWorkTimer || (previousInterval !== nextSettings.intervalMinutes && this.status !== 'on_break')) {
      this.remainingWorkMs = nextSettings.intervalMinutes * 60 * 1000;
      this.isSnoozed = false;
      this.preBreakWarningSent = false;
    }

    if (this.status !== 'on_break') {
      this.remainingBreakMs = nextSettings.breakSeconds * 1000;
    }

    this.lastTickMs = this.nowFn();
    this.emit('state', this.getState());
  }

  pause({ reason = 'manual' } = {}) {
    if (this.status === 'on_break') {
      return;
    }
    this.status = reason === 'idle' ? 'idle_paused' : 'paused';
    this.lastTickMs = this.nowFn();
    this.emit('state', this.getState());
  }

  resume({ resetIfFromIdle = false } = {}) {
    if (this.status === 'on_break') {
      return;
    }
    if (resetIfFromIdle && this.status === 'idle_paused') {
      this.remainingWorkMs = this.settings.intervalMinutes * 60 * 1000;
      this.isSnoozed = false;
      this.preBreakWarningSent = false;
    }
    this.status = 'running';
    this.lastTickMs = this.nowFn();
    this.emit('state', this.getState());
  }

  togglePause() {
    if (this.status === 'running') {
      this.pause({ reason: 'manual' });
    } else if (this.status === 'paused' || this.status === 'idle_paused') {
      this.resume();
    }
  }

  reset() {
    this.status = 'running';
    this.isSnoozed = false;
    this.preBreakWarningSent = false;
    this.remainingWorkMs = this.settings.intervalMinutes * 60 * 1000;
    this.remainingBreakMs = this.settings.breakSeconds * 1000;
    this.lastTickMs = this.nowFn();
    this.emit('state', this.getState());
  }

  triggerBreakNow() {
    this.status = 'on_break';
    this.isSnoozed = false;
    this.preBreakWarningSent = false;
    this.remainingWorkMs = 0;
    this.remainingBreakMs = this.settings.breakSeconds * 1000;
    this.lastTickMs = this.nowFn();
    const state = this.getState();
    this.emit('break:start', state);
    this.emit('state', state);
  }

  snooze(minutes = this.settings.snoozeMinutes) {
    const snoozeMins = Number(minutes);
    if (!Number.isFinite(snoozeMins) || snoozeMins <= 0) {
      return false;
    }
    this.status = 'running';
    this.isSnoozed = true;
    this.preBreakWarningSent = false;
    this.remainingWorkMs = snoozeMins * 60 * 1000;
    this.remainingBreakMs = this.settings.breakSeconds * 1000;
    this.lastTickMs = this.nowFn();
    const state = this.getState();
    this.emit('break:end', { outcome: 'snoozed', state });
    this.emit('state', state);
    return true;
  }

  skipBreak() {
    if (this.status !== 'on_break' || !this.settings.allowSkip) {
      return false;
    }
    this._finishBreak('skipped');
    return true;
  }

  completeBreak() {
    if (this.status !== 'on_break') {
      return;
    }
    this._finishBreak('completed');
  }

  _finishBreak(outcome) {
    this.status = 'running';
    this.isSnoozed = false;
    this.preBreakWarningSent = false;
    this.remainingWorkMs = this.settings.intervalMinutes * 60 * 1000;
    this.remainingBreakMs = this.settings.breakSeconds * 1000;
    this.lastTickMs = this.nowFn();
    const state = this.getState();
    this.emit('break:end', { outcome, state });
    this.emit('state', state);
  }

  handleSystemIdle(idleSeconds) {
    if (!this.settings.autoPauseOnIdle || this.status === 'on_break') {
      return;
    }
    const thresholdSeconds = this.settings.idleThresholdMinutes * 60;
    if (idleSeconds >= thresholdSeconds && this.status === 'running') {
      this.pause({ reason: 'idle' });
    } else if (idleSeconds < 15 && this.status === 'idle_paused') {
      // Returning from an extended idle already gave the user's eyes a break.
      this.resume({ resetIfFromIdle: true });
    }
  }

  tick() {
    const now = this.nowFn();
    const rawDelta = Math.max(0, now - this.lastTickMs);
    this.lastTickMs = now;

    // Cap giant clock jumps (e.g. laptop lid closed overnight) so waking up resets cleanly
    // rather than immediately counting hours of sleep as active screen time.
    if (rawDelta > 5 * 60 * 1000 && this.status === 'running') {
      this.reset();
      return this.getState();
    }

    if (this.status === 'running') {
      this.remainingWorkMs = Math.max(0, this.remainingWorkMs - rawDelta);

      if (
        this.settings.preBreakWarningEnabled &&
        !this.preBreakWarningSent &&
        this.settings.intervalMinutes >= 2 &&
        this.remainingWorkMs > 0 &&
        this.remainingWorkMs <= PRE_BREAK_WARNING_SECONDS * 1000
      ) {
        this.preBreakWarningSent = true;
        this.emit('break:warning', this.getState());
      }

      if (this.remainingWorkMs === 0) {
        this.triggerBreakNow();
        return this.getState();
      }
      this.emit('state', this.getState());
    } else if (this.status === 'on_break') {
      this.remainingBreakMs = Math.max(0, this.remainingBreakMs - rawDelta);
      if (this.remainingBreakMs === 0) {
        this.completeBreak();
        return this.getState();
      }
      this.emit('state', this.getState());
    }

    return this.getState();
  }
}

module.exports = {
  PRE_BREAK_WARNING_SECONDS,
  TimerEngine
};
