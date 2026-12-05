// High-performance 16kHz PCM audio chunker worklet for real-time STT
class PCMWorkletProcessor extends AudioWorkletProcessor {
  constructor(options) {
    super();
    const sampleRate = options?.processorOptions?.sampleRate || 16000;
    // 40ms frame size (640 samples at 16kHz) - optimal Deepgram streaming chunk
    this.frameSize = Math.floor(sampleRate / 25);
    this.buffer = new Float32Array(0);
    this.active = true;

    this.port.onmessage = (e) => {
      if (e.data === 'stop') this.active = false;
      if (e.data === 'reset') this.buffer = new Float32Array(0);
    };
  }

  process(inputs) {
    const input = inputs[0]?.[0];
    if (!input || input.length === 0) return this.active;

    // Append new audio samples
    const merged = new Float32Array(this.buffer.length + input.length);
    merged.set(this.buffer);
    merged.set(input, this.buffer.length);
    this.buffer = merged;

    // Send complete frames (Int16 PCM)
    while (this.buffer.length >= this.frameSize) {
      const frame = this.buffer.slice(0, this.frameSize);
      this.buffer = this.buffer.slice(this.frameSize);

      // Convert Float32 (-1.0 to 1.0) to 16-bit signed PCM
      const pcm16 = new Int16Array(frame.length);
      for (let i = 0; i < frame.length; i++) {
        const s = Math.max(-1, Math.min(1, frame[i]));
        pcm16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }

      this.port.postMessage(pcm16.buffer, [pcm16.buffer]);
    }

    return this.active;
  }
}

registerProcessor('pcm-worklet', PCMWorkletProcessor);
