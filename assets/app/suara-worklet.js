// Tanya CEDC suara: pemroses audio (AudioWorklet). (c) CEDC UNPRI.
// "tny-rekam": suara mikrofon diturunkan ke 16 kHz, dipotong per 512 sampel (32 md) lalu dikirim ke halaman.
// Suara bot diputar di halaman (AudioBuffer berurutan), bukan di worklet.
class TnyRekam extends AudioWorkletProcessor {
  // Mikrofon pada laju asli perangkat (44,1/48 kHz; di HP tidak bisa dipaksa 16 kHz) diturunkan ke 16 kHz dengan
  // merata-ratakan sampel, lalu dikirim per 512 sampel (32 md).
  constructor() { super(); this.buf = new Float32Array(512); this.i = 0; this.r = sampleRate / 16000; this.pos = 0; this.acc = 0; this.n = 0; }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    if (ch) for (let k = 0; k < ch.length; k++) {
      this.acc += ch[k]; this.n++; this.pos += 1;
      if (this.pos >= this.r) {
        this.pos -= this.r; this.buf[this.i++] = this.acc / this.n; this.acc = 0; this.n = 0;
        if (this.i === this.buf.length) { this.port.postMessage(this.buf.slice()); this.i = 0; }
      }
    }
    return true;
  }
}
registerProcessor("tny-rekam", TnyRekam);
