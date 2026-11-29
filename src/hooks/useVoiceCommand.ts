import { useCallback, useEffect, useRef, useState } from 'react';

export type VoiceMode = 'idle' | 'connecting' | 'gemini-live' | 'browser-fallback';

export interface VoiceLanguageOption {
  code: string;
  label: string;
}

export const VOICE_LANGUAGE_OPTIONS: VoiceLanguageOption[] = [
  { code: 'pl', label: 'PL · Polish' },
  { code: 'en', label: 'EN · English' },
  { code: 'es', label: 'ES · Spanish' },
  { code: 'fr', label: 'FR · French' },
  { code: 'de', label: 'DE · German' },
  { code: 'hi', label: 'HI · Hindi' },
];

interface UseVoiceCommandOptions {
  targetLanguageCode?: string;
  echoTargetLanguage?: boolean;
  onTranscriptUpdate?: (text: string) => void;
  onComplete?: (finalText: string) => void;
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      [altIndex: number]: { transcript: string };
    };
  };
}

interface BrowserSpeechRecognition {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((event: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

function downsampleToInt16Base64(input: Float32Array, inputSampleRate: number): string {
  const targetRate = 16000;
  let samples: Float32Array;

  if (inputSampleRate === targetRate) {
    samples = input;
  } else {
    const ratio = inputSampleRate / targetRate;
    const outputLength = Math.max(1, Math.floor(input.length / ratio));
    samples = new Float32Array(outputLength);
    for (let i = 0; i < outputLength; i++) {
      const srcIdx = i * ratio;
      const idx0 = Math.floor(srcIdx);
      const idx1 = Math.min(input.length - 1, idx0 + 1);
      const frac = srcIdx - idx0;
      samples[i] = input[idx0] * (1 - frac) + input[idx1] * frac;
    }
  }

  const pcm = new Int16Array(samples.length);
  for (let i = 0; i < samples.length; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    pcm[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
  }

  const bytes = new Uint8Array(pcm.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function decodeBase64PcmToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(bytes.buffer);
  const float32 = new Float32Array(new ArrayBuffer(int16.length * 4));
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

function appendTranscriptSegment(prev: string, next: string): string {
  const cleanNext = next.trim();
  if (!cleanNext) return prev;
  if (!prev) return cleanNext;
  if (cleanNext.startsWith(prev)) return cleanNext;
  return `${prev} ${cleanNext}`.replace(/\s+/g, ' ').trim();
}

export function useVoiceCommand({
  targetLanguageCode = 'pl',
  echoTargetLanguage = true,
  onTranscriptUpdate,
  onComplete,
}: UseVoiceCommandOptions) {
  const [mode, setMode] = useState<VoiceMode>('idle');
  const [inputTranscript, setInputTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [outputTranscript, setOutputTranscript] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [activeModel, setActiveModel] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const captureCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playbackCtxRef = useRef<AudioContext | null>(null);
  const nextPlayTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const speechRecRef = useRef<BrowserSpeechRecognition | null>(null);

  const inputAccRef = useRef('');
  const outputAccRef = useRef('');
  const interimRef = useRef('');
  const stopTimerRef = useRef<number | null>(null);
  const onTranscriptUpdateRef = useRef(onTranscriptUpdate);
  const onCompleteRef = useRef(onComplete);
  onTranscriptUpdateRef.current = onTranscriptUpdate;
  onCompleteRef.current = onComplete;

  const getBestCommandText = useCallback(
    (lang: string): string => {
      const inputText = appendTranscriptSegment(inputAccRef.current, interimRef.current);
      const outputText = outputAccRef.current.trim();
      if (lang === 'en') {
        return outputText || inputText;
      }
      return inputText || outputText;
    },
    []
  );

  const clearPlaybackQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Ignore already stopped sources
      }
    }
    activeSourcesRef.current = [];
    nextPlayTimeRef.current = 0;
  }, []);

  const playAudioChunk = useCallback((base64: string, mimeType: string) => {
    const rateMatch = mimeType.match(/rate=(\d+)/);
    const sampleRate = rateMatch ? parseInt(rateMatch[1], 10) : 24000;
    const samples = decodeBase64PcmToFloat32(base64);
    if (samples.length === 0) return;

    if (!playbackCtxRef.current || playbackCtxRef.current.state === 'closed') {
      playbackCtxRef.current = new AudioContext({ sampleRate });
    }
    const ctx = playbackCtxRef.current;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const buffer = ctx.createBuffer(1, samples.length, sampleRate);
    buffer.copyToChannel(samples, 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const startTime = Math.max(ctx.currentTime, nextPlayTimeRef.current);
    source.start(startTime);
    nextPlayTimeRef.current = startTime + buffer.duration;

    activeSourcesRef.current.push(source);
    source.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== source);
    };
  }, []);

  const cleanupMediaAndSocket = useCallback(() => {
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    if (processorRef.current) {
      processorRef.current.disconnect();
      processorRef.current.onaudioprocess = null;
      processorRef.current = null;
    }
    if (captureCtxRef.current) {
      void captureCtxRef.current.close();
      captureCtxRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }
    if (speechRecRef.current) {
      try {
        speechRecRef.current.abort();
      } catch {
        // Ignore abort errors
      }
      speechRecRef.current = null;
    }
    clearPlaybackQueue();
  }, [clearPlaybackQueue]);

  useEffect(() => {
    return () => {
      cleanupMediaAndSocket();
      if (playbackCtxRef.current && playbackCtxRef.current.state !== 'closed') {
        void playbackCtxRef.current.close();
      }
    };
  }, [cleanupMediaAndSocket]);

  const startBrowserSpeechFallback = useCallback(
    (reason: string) => {
      const win = window as unknown as {
        SpeechRecognition?: new () => BrowserSpeechRecognition;
        webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
      };
      const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;

      if (!SpeechRec) {
        setMode('idle');
        setError(
          `${reason} Also, this browser does not support Web Speech API fallback.`
        );
        return;
      }

      const rec = new SpeechRec();
      rec.continuous = true;
      rec.interimResults = true;
      rec.lang = targetLanguageCode === 'pl' ? 'en-US' : targetLanguageCode;

      rec.onresult = (event) => {
        let finalText = '';
        let interimText = '';
        for (let i = 0; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript || '';
          if (result.isFinal) {
            finalText += ` ${text}`;
          } else {
            interimText += ` ${text}`;
          }
        }
        inputAccRef.current = finalText.trim();
        interimRef.current = interimText.trim();
        setInputTranscript(inputAccRef.current);
        setInterimTranscript(interimRef.current);
        const combined = appendTranscriptSegment(inputAccRef.current, interimRef.current);
        if (combined) {
          onTranscriptUpdateRef.current?.(combined);
        }
      };

      rec.onerror = (ev) => {
        setError(`Voice recognition error: ${ev.error || 'microphone unavailable'}`);
        setMode('idle');
      };

      rec.onend = () => {
        speechRecRef.current = null;
        setMode((prev) => (prev === 'browser-fallback' ? 'idle' : prev));
      };

      speechRecRef.current = rec;
      rec.start();
      setMode('browser-fallback');
      setStatusMessage(`${reason} Using browser voice dictation.`);
    },
    [targetLanguageCode]
  );

  const startVoice = useCallback(async () => {
    if (mode !== 'idle') return;

    cleanupMediaAndSocket();
    inputAccRef.current = '';
    outputAccRef.current = '';
    interimRef.current = '';
    setInputTranscript('');
    setInterimTranscript('');
    setOutputTranscript('');
    setError(null);
    setActiveModel(null);
    setStatusMessage('Connecting to Gemini Live voice stream...');
    setMode('connecting');

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          sampleRate: 16000,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
    } catch (err) {
      setMode('idle');
      setStatusMessage(null);
      setError(
        err instanceof Error
          ? `Microphone permission denied or unavailable: ${err.message}`
          : 'Microphone access denied.'
      );
      return;
    }

    streamRef.current = stream;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/api/live/voice?targetLanguageCode=${encodeURIComponent(
      targetLanguageCode
    )}&echoTargetLanguage=${echoTargetLanguage ? 'true' : 'false'}`;

    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    let switchedToFallback = false;

    ws.onmessage = (event) => {
      try {
        const msg = JSON.parse(String(event.data)) as {
          type?: string;
          status?: string;
          model?: string;
          text?: string;
          data?: string;
          mimeType?: string;
          message?: string;
        };

        if (msg.type === 'fallback') {
          switchedToFallback = true;
          cleanupMediaAndSocket();
          startBrowserSpeechFallback(
            msg.message || 'GEMINI_API_KEY is not set in .env.'
          );
          return;
        }

        if (msg.type === 'status' && msg.status === 'connected') {
          setMode('gemini-live');
          setActiveModel(msg.model || 'gemini-3.5-live-translate-preview');
          setStatusMessage(
            `Listening via Gemini Live (${msg.model || 'gemini-3.5-live-translate-preview'})`
          );

          try {
            const audioCtx = new AudioContext({ sampleRate: 16000 });
            captureCtxRef.current = audioCtx;
            const source = audioCtx.createMediaStreamSource(stream);
            const processor = audioCtx.createScriptProcessor(4096, 1, 1);
            const silentGain = audioCtx.createGain();
            silentGain.gain.value = 0;

            processor.onaudioprocess = (audioEvent) => {
              if (ws.readyState !== WebSocket.OPEN) return;
              const channelData = audioEvent.inputBuffer.getChannelData(0);
              const base64 = downsampleToInt16Base64(channelData, audioCtx.sampleRate);
              ws.send(
                JSON.stringify({
                  type: 'audio',
                  data: base64,
                  mimeType: 'audio/pcm;rate=16000',
                })
              );
            };

            source.connect(processor);
            processor.connect(silentGain);
            silentGain.connect(audioCtx.destination);
            processorRef.current = processor;
          } catch (audioErr) {
            setError(
              audioErr instanceof Error
                ? `Audio capture error: ${audioErr.message}`
                : 'Failed to initialize audio capture.'
            );
            cleanupMediaAndSocket();
            setMode('idle');
          }
          return;
        }

        if (msg.type === 'interim_transcript' && typeof msg.text === 'string') {
          interimRef.current = msg.text.trim();
          setInterimTranscript(interimRef.current);
          const best = getBestCommandText(targetLanguageCode);
          if (best) onTranscriptUpdateRef.current?.(best);
          return;
        }

        if (msg.type === 'input_transcript' && typeof msg.text === 'string') {
          interimRef.current = '';
          setInterimTranscript('');
          inputAccRef.current = appendTranscriptSegment(inputAccRef.current, msg.text);
          setInputTranscript(inputAccRef.current);
          const best = getBestCommandText(targetLanguageCode);
          if (best) onTranscriptUpdateRef.current?.(best);
          return;
        }

        if (msg.type === 'output_transcript' && typeof msg.text === 'string') {
          outputAccRef.current = appendTranscriptSegment(outputAccRef.current, msg.text);
          setOutputTranscript(outputAccRef.current);
          const best = getBestCommandText(targetLanguageCode);
          if (best) onTranscriptUpdateRef.current?.(best);
          return;
        }

        if (msg.type === 'audio' && typeof msg.data === 'string') {
          playAudioChunk(msg.data, msg.mimeType || 'audio/pcm;rate=24000');
          return;
        }

        if (msg.type === 'interrupted') {
          clearPlaybackQueue();
          return;
        }

        if (msg.type === 'error' && typeof msg.message === 'string') {
          setError(msg.message);
        }
      } catch {
        // Ignore malformed server frame
      }
    };

    ws.onerror = () => {
      if (!switchedToFallback) {
        switchedToFallback = true;
        cleanupMediaAndSocket();
        startBrowserSpeechFallback('Live voice WebSocket unavailable.');
      }
    };

    ws.onclose = () => {
      if (!switchedToFallback) {
        setMode((prev) => (prev === 'connecting' ? 'idle' : prev));
      }
    };
  }, [
    cleanupMediaAndSocket,
    clearPlaybackQueue,
    echoTargetLanguage,
    getBestCommandText,
    mode,
    playAudioChunk,
    startBrowserSpeechFallback,
    targetLanguageCode,
  ]);

  const stopAndGenerate = useCallback(() => {
    if (mode === 'idle') return;

    if (mode === 'browser-fallback' && speechRecRef.current) {
      try {
        speechRecRef.current.stop();
      } catch {
        // Ignore stop errors
      }
      const text = getBestCommandText(targetLanguageCode);
      cleanupMediaAndSocket();
      setMode('idle');
      setStatusMessage(text ? 'Voice command captured.' : null);
      if (text) {
        onCompleteRef.current?.(text);
      }
      return;
    }

    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'audio_stream_end' }));
    }

    setStatusMessage('Finalizing voice transcription & generating figure...');
    stopTimerRef.current = window.setTimeout(() => {
      const text = getBestCommandText(targetLanguageCode);
      cleanupMediaAndSocket();
      setMode('idle');
      setStatusMessage(text ? 'Voice command captured.' : null);
      if (text) {
        onCompleteRef.current?.(text);
      }
    }, 350);
  }, [cleanupMediaAndSocket, getBestCommandText, mode, targetLanguageCode]);

  const cancelVoice = useCallback(() => {
    cleanupMediaAndSocket();
    setMode('idle');
    setStatusMessage(null);
  }, [cleanupMediaAndSocket]);

  return {
    mode,
    isListening: mode !== 'idle',
    activeModel,
    inputTranscript,
    interimTranscript,
    outputTranscript,
    statusMessage,
    error,
    startVoice,
    stopAndGenerate,
    cancelVoice,
  };
}
