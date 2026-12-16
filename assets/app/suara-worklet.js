// Tanya CEDC suara: pemroses audio (AudioWorklet). (c) CEDC UNPRI.
// "tny-rekam": suara mikrofon (AudioContext 16 kHz) dipotong per 512 sampel (32 md) lalu dikirim ke halaman.
// "tny-putar": antrean PCM 24 kHz dari Gemini Live diputar berurutan; pesan "stop" mengosongkan antrean (bot disela).
class TnyRekam extends AudioWorkletProcessor {
  constructor() { super(); this.buf = new Float32Array(512); this.i = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) for (let k = 0; k < ch.length; k++) {
      this.buf[this.i++] = ch[k];
      if (this.i === this.buf.length) { this.port.postMessage(this.buf.slice()); this.i = 0; }
    }
    return true;
  }
}
class TnyPutar extends AudioWorkletProcessor {
  constructor() {
    super(); this.q = []; this.o = 0;
    this.port.onmessage = (e) => { if (e.data === "stop") { this.q = []; this.o = 0; } else if (e.data instanceof Float32Array) this.q.push(e.data); };
  }
  process(inputs, outputs) {
    const out = outputs[0] && outputs[0][0];
    if (!out) return true;
    let i = 0;
    while (i < out.length && this.q.length) {
      const b = this.q[0], n = Math.min(out.length - i, b.length - this.o);
      for (let k = 0; k < n; k++) out[i++] = b[this.o++];
      if (this.o >= b.length) { this.q.shift(); this.o = 0; }
    }
    while (i < out.length) out[i++] = 0;
    return true;
  }
}
registerProcessor("tny-rekam", TnyRekam);
registerProcessor("tny-putar", TnyPutar);
