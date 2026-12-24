// src/audioSamples.js — real recorded sound samples for weather and sirens.
// Pure manifest + loader helper (Node-safe: no top-level AudioContext / window / DOM).
// Every entry maps an engine cue key to a local Ogg Vorbis file under assets/audio/;
// sources and licences are listed in assets/audio/CREDITS.md. All lookups fail soft so the
// synthesised voices in audio.js keep working offline or if a file is unavailable.

export const SAMPLE_URLS = {
  'thunder-near': './assets/audio/thunder-near.ogg',
  'thunder-roll': './assets/audio/thunder-roll.ogg',
  'thunder-distant': './assets/audio/thunder-distant.ogg',
  'rain-bed': './assets/audio/rain-bed.ogg',
  'rain-light': './assets/audio/rain-light.ogg',
  'rain-heavy': './assets/audio/rain-heavy.ogg',
  'rain-storm': './assets/audio/rain-storm.ogg',
  'wind-bed': './assets/audio/wind-bed.ogg',
  'wind-gust': './assets/audio/wind-gust.ogg',
  'piano-bgm': './assets/audio/piano-bgm.ogg',
  siren: './assets/audio/siren.ogg',
  'intrusion-siren': './assets/audio/intrusion-siren.ogg',
  'freezer-siren': './assets/audio/freezer-siren.ogg',
};

export const SAMPLE_KEYS = Object.keys(SAMPLE_URLS);

/** Decode an ArrayBuffer with the callback-or-promise decodeAudioData API. */
function decodeBuffer(ctx, data) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const ok = (buf) => {
      if (!settled) {
        settled = true;
        resolve(buf || null);
      }
    };
    const bad = (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    };
    try {
      const ret = ctx.decodeAudioData(data, ok, bad);
      if (ret && typeof ret.then === 'function') ret.then(ok, bad);
    } catch (err) {
      bad(err);
    }
  });
}

/**
 * Fetch + decode one sample. Returns the AudioBuffer, or null on any failure
 * (missing file, offline, unsupported codec, decode error). Never throws.
 */
export async function decodeSample(ctx, url, fetchImpl) {
  try {
    if (!ctx || typeof ctx.decodeAudioData !== 'function' || !url) return null;
    const f = fetchImpl || (typeof fetch === 'function' ? fetch : null);
    if (!f) return null;
    const res = await f(url);
    if (!res || !res.ok || typeof res.arrayBuffer !== 'function') return null;
    const data = await res.arrayBuffer();
    return await decodeBuffer(ctx, data);
  } catch {
    return null;
  }
}

/** True when key is a known sample name in the manifest. */
export function isSampleKey(key) {
  return typeof key === 'string' && Object.prototype.hasOwnProperty.call(SAMPLE_URLS, key);
}
