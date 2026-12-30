/**
 * Pure deterministic audio analysis, BPM groove synthesizer, and frame-accurate
 * audio-reactive modulation math for Logo Motion Studio (Phase 6).
 * Kept DOM-free so all DSP band separation, smoothing, and periodicity can be unit tested in Node.
 */

export type AudioMode = 'off' | 'bpm' | 'track';
export type AudioGroove = 'club' | 'rock' | 'synth';

export const VALID_AUDIO_MODES = new Set<string>(['off', 'bpm', 'track']);
export const VALID_AUDIO_GROOVES = new Set<string>(['club', 'rock', 'synth']);

export const AUDIO_GROOVES: { id: AudioGroove; label: string }[] = [
  { id: 'club', label: 'Club 4/4 (Bombo constante)' },
  { id: 'rock', label: 'Rock / Half-Time (Bombo + Caja)' },
  { id: 'synth', label: 'Synthwave (Arpegio + Brillo)' },
];

export interface AudioBandFrame {
  bass: number; // 0..1
  mid: number; // 0..1
  treble: number; // 0..1
  energy: number; // 0..1
  beat: number; // 0..1 transient punch
}

export interface AnalyzedAudioTrack {
  /** Number of evenly spaced analysis frames across the clip window */
  frames: AudioBandFrame[];
  /** Compact amplitude peaks (0..1) across the full track for waveform display */
  waveform: number[];
  /** Full track duration in seconds */
  trackDuration: number;
  /** Offset in seconds where the analyzed window starts */
  clipOffset: number;
  /** Duration in seconds of the analyzed window */
  clipDuration: number;
}

export interface AudioModulation {
  active: boolean;
  bass: number;
  mid: number;
  treble: number;
  beat: number;
  /** Fractional multiplier boost for logo/text/3D scale (e.g., 0.14 = +14%) */
  scaleBoost: number;
  /** Additive boost for identity halo glow (0..75) */
  glowBoost: number;
  /** Additive boost for HDR optical bloom (0..55) */
  bloomBoost: number;
  /** Additive boost for stage light / shimmer (0..45) */
  lightBoost: number;
  /** Additive intensity boost for active effect stack layers (0..45) */
  effectBoost: number;
}

export const ZERO_AUDIO_MODULATION: AudioModulation = {
  active: false,
  bass: 0,
  mid: 0,
  treble: 0,
  beat: 0,
  scaleBoost: 0,
  glowBoost: 0,
  bloomBoost: 0,
  lightBoost: 0,
  effectBoost: 0,
};

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

/**
 * Computes an exact integer number of beats that fits the loop duration for the requested BPM,
 * ensuring BPM reactivity loops seamlessly with zero jump at phase = 0 / 1.
 */
export function computePeriodicBeatCount(bpm: number, durationSec: number): number {
  const safeBpm = Math.max(60, Math.min(180, bpm));
  const safeDur = Math.max(1, Math.min(15, durationSec));
  const rawBeats = (safeBpm / 60) * safeDur;
  // Snap to nearest even integer >= 2 so 2-beat & 4-beat groove bars stay seamless
  const snapped = Math.max(2, Math.round(rawBeats / 2) * 2);
  return snapped;
}

/**
 * Evaluates a strictly periodic synthetic musical envelope at normalized loop phase [0, 1].
 * Guaranteed identical at phase = 0 and phase = 1.
 */
export function evaluateBpmEnvelope(
  phase: number,
  bpm: number,
  durationSec: number,
  groove: AudioGroove,
  smoothingPct: number
): AudioBandFrame {
  const p = ((phase % 1) + 1) % 1;
  const totalBeats = computePeriodicBeatCount(bpm, durationSec);
  const smooth = clamp01(smoothingPct / 100);
  const decayExp = 6.5 - smooth * 4.2; // higher smoothing = longer musical tail

  const beatPos = p * totalBeats;
  const beatIndex = Math.floor(beatPos) % 4;
  const frac = beatPos - Math.floor(beatPos);
  const halfFrac = (beatPos * 2) - Math.floor(beatPos * 2);
  const quarterFrac = (beatPos * 4) - Math.floor(beatPos * 4);

  let bass = 0;
  let mid = 0;
  let treble = 0;

  if (groove === 'club') {
    // 4-on-the-floor kick on every beat, clap/mid on beats 1 & 3, off-beat hi-hat
    bass = Math.exp(-frac * decayExp);
    const isClap = beatIndex === 1 || beatIndex === 3;
    mid = isClap ? Math.exp(-frac * (decayExp * 1.15)) * 0.92 : Math.exp(-frac * 9) * 0.28;
    const offbeat = ((frac + 0.5) % 1);
    treble = Math.exp(-offbeat * (decayExp * 1.45)) * 0.85 + Math.exp(-quarterFrac * 12) * 0.25;
  } else if (groove === 'rock') {
    // Heavy kick on 0 & 2 (plus syncopated pickup), crisp snare mid on 1 & 3, eighth hi-hat
    const isKick = beatIndex === 0 || beatIndex === 2;
    const isSnare = beatIndex === 1 || beatIndex === 3;
    bass = isKick
      ? Math.exp(-frac * (decayExp * 0.88))
      : Math.exp(-Math.max(0, frac - 0.5) * (decayExp * 1.6)) * (frac >= 0.5 ? 0.55 : 0.14);
    mid = isSnare ? Math.exp(-frac * (decayExp * 1.0)) : Math.exp(-frac * 8) * 0.22;
    treble = Math.exp(-halfFrac * (decayExp * 1.5)) * 0.78;
  } else {
    // Synthwave driving 16th arpeggio + pulsing kick + shimmering highs
    bass = Math.exp(-frac * (decayExp * 0.95)) * 0.92 + 0.12 * (0.5 + 0.5 * Math.cos(Math.PI * 2 * beatPos * 0.5));
    mid = Math.exp(-quarterFrac * (decayExp * 1.1)) * 0.76 + 0.18 * (0.5 + 0.5 * Math.sin(Math.PI * 2 * p * (totalBeats / 2)));
    treble = Math.exp(-quarterFrac * (decayExp * 1.35)) * 0.9;
  }

  bass = clamp01(bass);
  mid = clamp01(mid);
  treble = clamp01(treble);
  const energy = clamp01(bass * 0.5 + mid * 0.32 + treble * 0.18);
  const beat = clamp01(Math.pow(bass, 1.55) * 0.85 + Math.pow(mid, 1.8) * 0.25);

  return { bass, mid, treble, energy, beat };
}

/**
 * Pure-JS 3-band biquad/crossover + RMS energy analyzer over mono PCM samples.
 * Runs in milliseconds for typical 1–15s audio clips and produces deterministic,
 * smoothed per-frame bass/mid/treble/beat envelopes plus a compact full-track waveform.
 */
export function analyzePcmToEnvelope(
  monoSamples: Float32Array,
  sampleRate: number,
  clipOffsetSec: number,
  clipDurationSec: number,
  numFrames = 180,
  waveformBins = 120
): AnalyzedAudioTrack {
  const sr = Math.max(8000, sampleRate);
  const totalSamples = monoSamples.length;
  const trackDuration = totalSamples / sr;

  // 1. Build compact full-track waveform peaks for visual scrubber
  const waveform: number[] = new Array(waveformBins).fill(0);
  if (totalSamples > 0) {
    const binSize = Math.max(1, Math.floor(totalSamples / waveformBins));
    let maxPeak = 1e-4;
    for (let b = 0; b < waveformBins; b++) {
      const start = Math.min(totalSamples - 1, Math.floor((b / waveformBins) * totalSamples));
      const end = Math.min(totalSamples, start + binSize);
      const step = Math.max(1, Math.floor((end - start) / 64));
      let peak = 0;
      for (let i = start; i < end; i += step) {
        const a = Math.abs(monoSamples[i]);
        if (a > peak) peak = a;
      }
      waveform[b] = peak;
      if (peak > maxPeak) maxPeak = peak;
    }
    for (let b = 0; b < waveformBins; b++) {
      waveform[b] = clamp01(waveform[b] / maxPeak);
    }
  }

  // 2. Analyze clip window into 3 true frequency bands using cascaded 1-pole filters:
  //    - Lowpass @ ~180 Hz => bass
  //    - Lowpass @ ~2000 Hz minus bass => mid
  //    - Signal minus Lowpass @ ~2000 Hz => treble
  const safeOffset = Math.max(0, Math.min(Math.max(0, trackDuration - 0.1), clipOffsetSec));
  const safeDuration = Math.max(0.2, clipDurationSec);
  const startSample = Math.floor(safeOffset * sr);
  const windowSamples = Math.max(64, Math.floor(safeDuration * sr));
  const frameCount = Math.max(16, Math.min(600, Math.round(numFrames)));

  const alphaLow = 1 - Math.exp((-2 * Math.PI * 180) / sr);
  const alphaMid = 1 - Math.exp((-2 * Math.PI * 2000) / sr);

  const rawBass = new Float32Array(frameCount);
  const rawMid = new Float32Array(frameCount);
  const rawTreble = new Float32Array(frameCount);

  let lpLow = 0;
  let lpMid = 0;
  let maxB = 1e-5;
  let maxM = 1e-5;
  let maxT = 1e-5;

  for (let f = 0; f < frameCount; f++) {
    const fStart = startSample + Math.floor((f / frameCount) * windowSamples);
    const fEnd = startSample + Math.floor(((f + 1) / frameCount) * windowSamples);
    const count = Math.max(1, fEnd - fStart);

    let sumB = 0;
    let sumM = 0;
    let sumT = 0;

    for (let idx = fStart; idx < fEnd; idx++) {
      // Wrap cleanly if clip extends past end of audio file
      const s = totalSamples > 0 ? monoSamples[idx % totalSamples] : 0;
      lpLow += alphaLow * (s - lpLow);
      lpMid += alphaMid * (s - lpMid);
      const bVal = lpLow;
      const mVal = lpMid - lpLow;
      const tVal = s - lpMid;
      sumB += bVal * bVal;
      sumM += mVal * mVal;
      sumT += tVal * tVal;
    }

    const rmsB = Math.sqrt(sumB / count);
    const rmsM = Math.sqrt(sumM / count);
    const rmsT = Math.sqrt(sumT / count);

    rawBass[f] = rmsB;
    rawMid[f] = rmsM;
    rawTreble[f] = rmsT;

    if (rmsB > maxB) maxB = rmsB;
    if (rmsM > maxM) maxM = rmsM;
    if (rmsT > maxT) maxT = rmsT;
  }

  // Normalize relative to overall peak while preserving genuine spectral contrast
  // (blend global peak & per-band peak so a pure bass tone doesn't amplify tiny treble noise to 1.0)
  const globalMax = Math.max(maxB, maxM, maxT, 1e-5);
  const normB = Math.max(maxB * 0.72 + globalMax * 0.28, 1e-5);
  const normM = Math.max(maxM * 0.72 + globalMax * 0.28, 1e-5);
  const normT = Math.max(maxT * 0.72 + globalMax * 0.28, 1e-5);

  const frames: AudioBandFrame[] = new Array(frameCount);
  let prevBass = 0;
  for (let f = 0; f < frameCount; f++) {
    const bass = clamp01(Math.pow(rawBass[f] / normB, 0.85));
    const mid = clamp01(Math.pow(rawMid[f] / normM, 0.85));
    const treble = clamp01(Math.pow(rawTreble[f] / normT, 0.85));
    const energy = clamp01(bass * 0.5 + mid * 0.32 + treble * 0.18);
    // Transient onset detector: spikes on sudden bass jumps
    const onset = clamp01((bass - prevBass) * 2.8 + bass * 0.45);
    prevBass = bass * 0.65 + prevBass * 0.35;

    frames[f] = { bass, mid, treble, energy, beat: onset };
  }

  return {
    frames,
    waveform,
    trackDuration,
    clipOffset: safeOffset,
    clipDuration: safeDuration,
  };
}

/**
 * Samples an analyzed track envelope at normalized phase [0, 1] with smooth linear interpolation
 * and configurable musical smoothing.
 */
export function sampleTrackEnvelope(
  track: AnalyzedAudioTrack,
  phase: number,
  smoothingPct: number
): AudioBandFrame {
  const n = track.frames.length;
  if (n === 0) {
    return { bass: 0, mid: 0, treble: 0, energy: 0, beat: 0 };
  }
  const p = ((phase % 1) + 1) % 1;
  const smooth = clamp01(smoothingPct / 100);
  // Windowed trailing average simulates smooth attack/release deterministically at any scrub phase
  const taps = 1 + Math.round(smooth * 5);
  const pos = p * n;

  let bass = 0;
  let mid = 0;
  let treble = 0;
  let energy = 0;
  let beat = 0;
  let weightSum = 0;

  for (let t = 0; t < taps; t++) {
    const samplePos = ((pos - t * 0.65) % n + n) % n;
    const i0 = Math.floor(samplePos) % n;
    const i1 = (i0 + 1) % n;
    const frac = samplePos - Math.floor(samplePos);
    const f0 = track.frames[i0];
    const f1 = track.frames[i1];
    const w = Math.pow(0.68, t);

    bass += (f0.bass + (f1.bass - f0.bass) * frac) * w;
    mid += (f0.mid + (f1.mid - f0.mid) * frac) * w;
    treble += (f0.treble + (f1.treble - f0.treble) * frac) * w;
    energy += (f0.energy + (f1.energy - f0.energy) * frac) * w;
    beat += (f0.beat + (f1.beat - f0.beat) * frac) * w;
    weightSum += w;
  }

  return {
    bass: clamp01(bass / weightSum),
    mid: clamp01(mid / weightSum),
    treble: clamp01(treble / weightSum),
    energy: clamp01(energy / weightSum),
    beat: clamp01(beat / weightSum),
  };
}

export interface AudioModulationParams {
  audio_mode: AudioMode;
  audio_bpm: number;
  audio_groove: AudioGroove;
  audio_sensitivity: number;
  audio_smoothing: number;
  audio_target_scale: number;
  audio_target_glow: number;
  audio_target_effects: number;
  duration: number;
}

/**
 * Computes frame-accurate audio modulation boosts for MotionRenderer.
 */
export function computeAudioModulation(
  params: AudioModulationParams,
  phase: number,
  track: AnalyzedAudioTrack | null
): AudioModulation {
  if (params.audio_mode === 'off' || params.audio_sensitivity <= 0) {
    return ZERO_AUDIO_MODULATION;
  }

  let bands: AudioBandFrame;
  if (params.audio_mode === 'track') {
    if (!track || track.frames.length === 0) {
      return ZERO_AUDIO_MODULATION;
    }
    bands = sampleTrackEnvelope(track, phase, params.audio_smoothing);
  } else {
    bands = evaluateBpmEnvelope(
      phase,
      params.audio_bpm,
      params.duration,
      params.audio_groove,
      params.audio_smoothing
    );
  }

  const sens = clamp01(params.audio_sensitivity / 100);
  const scaleAmt = clamp01(params.audio_target_scale / 100) * sens;
  const glowAmt = clamp01(params.audio_target_glow / 100) * sens;
  const fxAmt = clamp01(params.audio_target_effects / 100) * sens;

  const bassPunch = clamp01(bands.bass * 0.7 + bands.beat * 0.35);
  const glowDrive = clamp01(bands.energy * 0.6 + bands.bass * 0.4);
  const fxDrive = clamp01(bands.treble * 0.55 + bands.beat * 0.45);

  return {
    active: true,
    bass: bands.bass,
    mid: bands.mid,
    treble: bands.treble,
    beat: bands.beat,
    scaleBoost: bassPunch * scaleAmt * 0.22,
    glowBoost: glowDrive * glowAmt * 60,
    bloomBoost: glowDrive * glowAmt * 48,
    lightBoost: glowDrive * glowAmt * 38,
    effectBoost: fxDrive * fxAmt * 45,
  };
}
