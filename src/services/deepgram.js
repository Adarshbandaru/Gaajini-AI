/**
 * Deepgram Live Streaming STT Bridge
 * High accuracy (~260ms latency, semantic turn detection)
 */
export class DeepgramStreamService {
  constructor(apiKey, onTranscript, onError) {
    this.apiKey = apiKey;
    this.onTranscript = onTranscript;
    this.onError = onError;
    this.socket = null;
    this.isConnected = false;
    this.keepAliveTimer = null;
  }

  connect() {
    if (!this.apiKey) {
      console.warn('Deepgram API key not configured.');
      return;
    }

    // Configure Deepgram live streaming endpoint
    const url = 'wss://api.deepgram.com/v1/listen?' + new URLSearchParams({
      model: 'nova-2',
      language: 'en',
      smart_format: 'true',
      punctuate: 'true',
      interim_results: 'true',
      encoding: 'linear16',
      sample_rate: '16000',
      channels: '1',
      endpointing: '500', // 500ms pause before finalizing chunk
      utterance_end_ms: '1000' // Fires UtteranceEnd after 1s silence even without '?'
    });

    this.socket = new WebSocket(url, ['token', this.apiKey]);

    this.socket.onopen = () => {
      this.isConnected = true;
      console.log('✅ Connected to Deepgram Live Stream');
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = setInterval(() => {
        if (this.socket && this.socket.readyState === WebSocket.OPEN) {
          this.socket.send(JSON.stringify({ type: 'KeepAlive' }));
        }
      }, 4000);
    };

    this.socket.onmessage = (message) => {
      try {
        const data = JSON.parse(message.data);
        if (data.type === 'UtteranceEnd') {
          this.onTranscript({ text: '', isFinal: true, utteranceEnd: true });
          return;
        }
        const transcript = data.channel?.alternatives?.[0]?.transcript || '';
        const isFinal = Boolean(data.is_final);
        const speechFinal = Boolean(data.speech_final);
        if (transcript || isFinal || speechFinal) {
          this.onTranscript({
            text: transcript,
            isFinal,
            speechFinal,
            utteranceEnd: false
          });
        }
      } catch (err) {
        console.error('Error parsing Deepgram message:', err);
      }
    };

    this.socket.onerror = (err) => {
      this.isConnected = false;
      if (this.onError) this.onError(err);
    };

    this.socket.onclose = () => {
      clearInterval(this.keepAliveTimer);
      this.keepAliveTimer = null;
      this.isConnected = false;
      console.log('Deepgram stream closed.');
    };
  }

  sendAudio(pcmBuffer) {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(pcmBuffer);
    }
  }

  disconnect() {
    clearInterval(this.keepAliveTimer);
    this.keepAliveTimer = null;
    if (this.socket) {
      this.socket.close();
      this.socket = null;
      this.isConnected = false;
    }
  }
}
