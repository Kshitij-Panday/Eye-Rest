let audioCtx = null;

function getAudioContext() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) {
      audioCtx = new Ctx();
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(ctx, freq, startOffset, duration, peakGain = 0.08) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + 0.04);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

window.playEyeRestChime = function playEyeRestChime(type = 'start') {
  const ctx = getAudioContext();
  if (!ctx) return;

  if (type === 'end') {
    // Gentle resolving two-note chime
    playTone(ctx, 523.25, 0.0, 0.32, 0.07); // C5
    playTone(ctx, 659.25, 0.14, 0.45, 0.08); // E5
    return;
  }

  // Calm ascending three-note chime for break start
  playTone(ctx, 440.0, 0.0, 0.28, 0.06); // A4
  playTone(ctx, 554.37, 0.12, 0.3, 0.065); // C#5
  playTone(ctx, 659.25, 0.24, 0.48, 0.075); // E5
};
