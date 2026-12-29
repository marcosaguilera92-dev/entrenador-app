// Cronómetros: descanso entre series y asaltos. Se apuntan con la hora de fin, así que siguen
// bien aunque cambies de pantalla o la app se cierre un momento.
import { app } from './ui.js';

const KEY = 'descanso';
let rest = JSON.parse(localStorage.getItem(KEY) || 'null'), audio = null, lastBeep = null;
const listeners = new Set();
const save = () => { if (rest) localStorage.setItem(KEY, JSON.stringify(rest)); else localStorage.removeItem(KEY); listeners.forEach((f) => f()); };

export const restState = () => rest && { ...rest, left: rest.paused ?? (rest.end - Date.now()) / 1000 };
export const onRest = (f) => { listeners.add(f); return () => listeners.delete(f); };
export function startRest(seconds, next) { wakeAudio(); lastBeep = null; rest = { end: Date.now() + seconds * 1000, total: seconds, paused: null, next }; save(); }
export function addRest(s) { if (!rest) return; if (rest.paused != null) rest.paused = Math.max(1, rest.paused + s); else rest.end = Math.max(Date.now() + 1000, rest.end + s * 1000); rest.total = Math.max(rest.total, Math.ceil(restState().left)); lastBeep = null; save(); }
export function pauseRest() { if (!rest) return; if (rest.paused != null) { rest.end = Date.now() + rest.paused * 1000; rest.paused = null; } else rest.paused = Math.max(0, (rest.end - Date.now()) / 1000); save(); }
export function stopRest() { rest = null; save(); }

// ---------- Sonido ----------
// iOS solo deja sonar después de un toque; por eso se prepara al pulsar un botón
export function wakeAudio() {
  try {
    if ('audioSession' in navigator) navigator.audioSession.type = 'transient'; // suena por encima de la música sin cortarla
    audio ??= new (window.AudioContext || window.webkitAudioContext)(); if (audio.state !== 'running') audio.resume();
  } catch { /* sin sonido la app funciona igual */ }
}
export function beep(freq = 880, ms = 120, when = 0, vol = 0.35) {
  if (!audio || audio.state !== 'running' || !app.core?.settings().sound) return;
  const t = audio.currentTime + when, o = audio.createOscillator(), g = audio.createGain(); o.type = 'square'; o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.setValueAtTime(vol, t + ms / 1000 - 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
  o.connect(g).connect(audio.destination); o.start(t); o.stop(t + ms / 1000);
}
export const bell = () => { [0, 0.28].forEach((w) => beep(1180, 240, w, 0.4)); };

setInterval(() => {
  const r = restState(); if (!r || r.paused != null) return;
  const s = Math.ceil(r.left);
  if (s !== lastBeep && s >= 0) { if (s <= 3 && s > 0) beep(660, 90); if (s === 0) { bell(); navigator.vibrate?.([200, 100, 200]); } lastBeep = s; }
  if (r.left < -600) stopRest(); // olvidado
}, 200);

// ---------- Pantalla encendida mientras entrenas ----------
let wake = null, wanted = false;
export async function keepAwake(on) {
  wanted = on;
  try { if (on && !wake && document.visibilityState === 'visible') { wake = await navigator.wakeLock?.request('screen'); wake?.addEventListener('release', () => { wake = null; }); } else if (!on) { await wake?.release(); wake = null; } } catch { /* batería baja: no pasa nada */ }
}
document.addEventListener('visibilitychange', () => { if (wanted && document.visibilityState === 'visible') keepAwake(true); });
