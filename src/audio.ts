// Playback made entirely in code with Web Audio: no sound files.

export interface PlayNote {
  at: number; // seconds
  length: number; // seconds
  pitch: number;
}
export type Voice = "box" | "plain";

const LOOKAHEAD = 1.5; // generous, as background tabs only wake once a second

export class Player {
  private ctx?: AudioContext;
  private bus?: GainNode;
  private timer = 0;
  private startedAt = 0;
  private offset = 0;
  private speed = 1;

  /** `end` is where playback stops, in the same seconds as the notes. */
  play(notes: PlayNote[], from: number, end: number, speed: number, voice: Voice, onEnd: () => void) {
    this.stop();
    const ctx = (this.ctx ??= new AudioContext());
    void ctx.resume();
    const bus = (this.bus = ctx.createGain());
    bus.gain.value = 0.32;
    const limiter = ctx.createDynamicsCompressor();
    bus.connect(limiter).connect(ctx.destination);
    this.startedAt = ctx.currentTime + 0.08;
    this.offset = from;
    this.speed = speed;

    let next = notes.findIndex((n) => n.at >= from - 1e-6);
    if (next < 0) next = notes.length;
    const pump = () => {
      const horizon = ctx.currentTime + LOOKAHEAD;
      for (; next < notes.length; next++) {
        const n = notes[next];
        const when = this.startedAt + (n.at - from) / speed;
        if (when > horizon) break;
        (voice === "box" ? pluck : tone)(ctx, bus, n.pitch, when, n.length / speed);
      }
      if (this.position() >= end) {
        this.release(1.5); // let the last note ring
        onEnd();
      }
    };
    this.timer = window.setInterval(pump, 40);
    pump();
  }

  position(): number {
    return this.ctx ? this.offset + Math.max(0, this.ctx.currentTime - this.startedAt) * this.speed : 0;
  }

  stop() {
    this.release(0.04);
  }

  private release(fade: number) {
    clearInterval(this.timer);
    const { bus, ctx } = this;
    this.bus = undefined;
    if (!bus || !ctx) return;
    bus.gain.setTargetAtTime(0, ctx.currentTime, fade / 3);
    setTimeout(() => bus.disconnect(), fade * 2000 + 50);
  }
}

const hz = (pitch: number) => 440 * 2 ** ((pitch - 69) / 12);

function partial(ctx: AudioContext, out: AudioNode, type: OscillatorType, freq: number, when: number, level: number, decay: number) {
  if (freq > ctx.sampleRate / 2.2) return;
  const osc = ctx.createOscillator();
  const env = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  env.gain.setValueAtTime(0, when);
  env.gain.linearRampToValueAtTime(level, when + 0.004);
  env.gain.exponentialRampToValueAtTime(0.0001, when + decay);
  osc.connect(env).connect(out);
  osc.start(when);
  osc.stop(when + decay);
}

/** A plucked steel tine: a pure tone, stretched overtones that die quickly, and a tiny click. */
function pluck(ctx: AudioContext, out: AudioNode, pitch: number, when: number) {
  const f = hz(pitch);
  const ring = Math.min(3, Math.max(0.9, 900 / f));
  partial(ctx, out, "sine", f, when, 0.5, ring);
  partial(ctx, out, "sine", f * 2.01, when, 0.08, ring * 0.5);
  partial(ctx, out, "sine", f * 6.27, when, 0.09, 0.16);
  partial(ctx, out, "triangle", f * 11, when, 0.03, 0.03);
}

function tone(ctx: AudioContext, out: AudioNode, pitch: number, when: number, length: number) {
  const decay = Math.min(4, Math.max(0.25, length * 1.3));
  partial(ctx, out, "triangle", hz(pitch), when, 0.42, decay);
  partial(ctx, out, "sine", hz(pitch) * 2, when, 0.08, decay * 0.6);
}
