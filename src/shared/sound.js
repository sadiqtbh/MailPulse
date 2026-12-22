export const SOUND_PRESETS = {
  pulse: { label: "Pulse Chime" },
  crystal: { label: "Crystal Drop" },
  bell: { label: "Soft Bell" },
  minimal: { label: "Minimal Pop" },
  none: { label: "Silent" }
};

export function playNotificationSound(preset = "pulse", volume = 0.7) {
  if (preset === "none" || volume <= 0) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(Math.max(0.01, Math.min(1, volume)) * 0.28, now);
    master.connect(ctx.destination);

    const playTone = (freq, start, dur, type = "sine") => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(0.001, now + start);
      gain.gain.exponentialRampToValueAtTime(1, now + start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(master);
      osc.start(now + start);
      osc.stop(now + start + dur + 0.02);
    };

    if (preset === "pulse") {
      playTone(587.33, 0, 0.16, "sine");      // D5
      playTone(880.0, 0.09, 0.28, "triangle"); // A5
    } else if (preset === "crystal") {
      playTone(1046.5, 0, 0.22, "sine");
      playTone(1318.5, 0.08, 0.28, "sine");
      playTone(1567.98, 0.16, 0.35, "sine");
    } else if (preset === "bell") {
      playTone(784.0, 0, 0.45, "sine");
      playTone(1568.0, 0, 0.25, "sine");
    } else if (preset === "minimal") {
      playTone(660, 0, 0.09, "sine");
    }

    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 900);
  } catch {
    // AudioContext blocked or unavailable
  }
}
