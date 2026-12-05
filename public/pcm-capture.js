// PCM mono em blocos de 50 ms. O AudioContext negocia a taxa com o microfone.
class PcmCapture extends AudioWorkletProcessor {
  constructor() {
    super()
    this.samples = new Int16Array(Math.round(sampleRate / 20))
    this.offset = 0
  }

  process(inputs) {
    const input = inputs[0]?.[0]
    if (!input) return true
    for (const sample of input) {
      const value = Math.max(-1, Math.min(1, sample))
      this.samples[this.offset++] = value * (value < 0 ? 32768 : 32767)
      if (this.offset === this.samples.length) {
        this.port.postMessage(this.samples.buffer, [this.samples.buffer])
        this.samples = new Int16Array(Math.round(sampleRate / 20))
        this.offset = 0
      }
    }
    return true
  }
}
registerProcessor('pcm-capture', PcmCapture)
