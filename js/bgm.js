/**
 * 零版权风险 Web Audio API 氛围合成 BGM 引擎
 * - 不依赖外部 MP3 文件，纯本地实时合成赛博 Lo-Fi 电子节拍
 * - 支持页面报告播放 + 同步混流进 9:16 竖版视频录制（MediaStreamDestination）
 */

const CHORD_PROGRESSION = [
  [220.0, 261.63, 329.63, 392.0], // Am7
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [130.81, 196.0, 246.94, 329.63], // Cmaj7
  [164.81, 196.0, 246.94, 293.66], // Em7
];

const ARP_NOTES = [440, 523.25, 659.25, 783.99, 659.25, 523.25, 587.33, 493.88];

export class AmbientBgm {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.timer = null;
    this.playing = false;
    this.step = 0;
  }

  _ensureCtx() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.16;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") {
      this.ctx.resume();
    }
  }

  start() {
    this._ensureCtx();
    if (this.playing) return;
    this.playing = true;
    this._tick();
    this.timer = setInterval(() => this._tick(), 380);
  }

  stop() {
    this.playing = false;
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  toggle() {
    if (this.playing) {
      this.stop();
      return false;
    }
    this.start();
    return true;
  }

  _tick() {
    if (!this.ctx || !this.playing) return;
    const now = this.ctx.currentTime;
    const step = this.step++;

    // 每 8 步换一次铺底和弦
    if (step % 8 === 0) {
      const chord = CHORD_PROGRESSION[Math.floor(step / 8) % CHORD_PROGRESSION.length];
      for (const freq of chord) {
        const osc = this.ctx.createOscillator();
        const gain = this.ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.06, now + 0.35);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.9);
        osc.connect(gain);
        gain.connect(this.master);
        osc.start(now);
        osc.stop(now + 3.0);
      }
    }

    // 轻柔底鼓（每 4 步）
    if (step % 4 === 0) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(38, now + 0.18);
      gain.gain.setValueAtTime(0.28, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.24);
    }

    // 电子琶音点缀
    if (step % 2 === 0) {
      const note = ARP_NOTES[step % ARP_NOTES.length];
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(note, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.045, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.36);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(now);
      osc.stop(now + 0.4);
    }
  }
}

/**
 * 为 Canvas 视频录制创建独立的 Web Audio 音轨流（持续 durationSec 秒）
 */
export function createRecordingAudioTrack(durationSec) {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  const ctx = new AC();
  const dest = ctx.createMediaStreamDestination();
  const master = ctx.createGain();
  master.gain.value = 0.22;
  master.connect(dest);

  const stepSec = 0.36;
  const totalSteps = Math.ceil(durationSec / stepSec);
  const start = ctx.currentTime + 0.05;

  for (let step = 0; step < totalSteps; step++) {
    const t = start + step * stepSec;

    if (step % 8 === 0) {
      const chord = CHORD_PROGRESSION[Math.floor(step / 8) % CHORD_PROGRESSION.length];
      for (const freq of chord) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.06, t + 0.3);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 2.7);
        osc.connect(g);
        g.connect(master);
        osc.start(t);
        osc.stop(t + 2.8);
      }
    }

    if (step % 4 === 0) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(120, t);
      g.gain.setValueAtTime(0.32, t);
      osc.frequency.exponentialRampToValueAtTime(40, t + 0.16);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.22);
    }

    if (step % 2 === 0) {
      const note = ARP_NOTES[step % ARP_NOTES.length];
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(note, t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.05, t + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.32);
      osc.connect(g);
      g.connect(master);
      osc.start(t);
      osc.stop(t + 0.35);
    }
  }

  return {
    stream: dest.stream,
    close: () => {
      try {
        ctx.close();
      } catch {
        // ignore
      }
    },
  };
}
