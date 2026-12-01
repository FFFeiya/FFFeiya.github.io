// 「撞散」的声音（全部合成，没有文件）：架子警告、散架、落地、柱子倒、轮子躺下。tools\wreck_snd.mjs 离线渲染量数、存 WAV。
export const WRECK_SFX = { wreckwarn: 0.16, scrapclang: 0.30, scrapdrop: 0.30, scrapbar: 0.16, scraphub: 0.14 };
const osc = (c, type, f, t, d) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.start(t); o.stop(t + d + 0.02); return o; };
const gain = (c, out, t, v, a, d) => { const g = c.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(Math.max(1e-4, v * 0.001), t + a + d); g.connect(out); return g; };
const hiss = (c, out, t, buf, d, type, f, q, v) => { const s = c.createBufferSource(), b = c.createBiquadFilter(), g = gain(c, out, t, v, 0.004, d); s.buffer = buf; s.loop = true; b.type = type; b.frequency.value = f; b.Q.value = q; s.connect(b); b.connect(g); s.start(t); s.stop(t + d + 0.05); };
// 敲铁：几个不成整数倍的音
const iron = (c, out, t, v, f, d) => [1, 1.47, 2.09, 2.76, 4.1].forEach((k, i) => { const l = d / (1 + i * 0.4); osc(c, 'triangle', f * k, t, l).connect(gain(c, out, t, v * 0.42 / (1 + i * 0.5), 0.002, l)); });
export const WRECK_SYNTH = {
  wreckwarn(c, out, t, v) { for (const dt of [0, 0.16, 0.32]) osc(c, 'square', 880, t + dt, 0.1).connect(gain(c, out, t + dt, v * 0.5, 0.004, 0.1)); return 0.45; },
  scrapclang(c, out, t, v, n) {
    hiss(c, out, t, n, 0.25, 'lowpass', 900, 0.7, v); iron(c, out, t, v, 190, 0.7); iron(c, out, t + 0.16, v * 0.7, 310, 0.5);
    hiss(c, out, t + 0.3, n, 0.08, 'bandpass', 1500, 3, v * 0.5); osc(c, 'sine', 420, t + 0.3, 0.16).connect(gain(c, out, t + 0.3, v * 0.5, 0.004, 0.16));
    return 0.9;
  },
  scrapdrop(c, out, t, v, n) {
    const o = osc(c, 'sine', 95, t, 0.35); o.frequency.exponentialRampToValueAtTime(34, t + 0.28); o.connect(gain(c, out, t, v, 0.004, 0.34));
    hiss(c, out, t, n, 0.4, 'bandpass', 2300, 1.5, v * 0.5);
    for (const [dt, k] of [[0, 1], [0.21, 0.45], [0.36, 0.22]]) iron(c, out, t + dt, v * k * 0.8, 140, 0.4);
    return 0.8;
  },
  scrapbar(c, out, t, v) { for (const [dt, k, f] of [[0, 1, 620], [0.12, 0.6, 700], [0.2, 0.35, 760], [0.25, 0.2, 800]]) iron(c, out, t + dt, v * k, f, 0.35); return 0.6; },
  scraphub(c, out, t, v) { let dt = 0, g = 0.17; for (let i = 0; i < 13; i++) { iron(c, out, t + dt, v * (1 - i / 15), 430 + i * 9, 0.14); dt += g; g *= 0.86; } return dt + 0.2; },
};
export function addWreckSynth(SYNTH, AUDIO) { for (const k of Object.keys(WRECK_SYNTH)) { SYNTH[k] = WRECK_SYNTH[k]; if (!AUDIO.sfx[k]) AUDIO.sfx[k] = { on: true, vol: WRECK_SFX[k] }; } }
