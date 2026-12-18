import { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeRmsLevel,
  downsampleFloat32ToInt16,
  int16ToBase64,
  PcmStreamPlayer,
  WavAudioPlayer,
} from '../lib/audioEngine';
import {
  ConversationTurn,
  HudPreferences,
  InterpreterDirection,
  SuggestedReply,
} from '../types/interpreter';

const DEFAULT_STARTER_SUGGESTIONS: SuggestedReply[] = [
  {
    id: 'starter-1',
    polish: 'Dzień dobry, czy możemy mówić powoli?',
    english: 'Hello, could we speak slowly?',
    phonetic: 'jen DOB-ri, chi mo-ZHEH-mi MOO-veech po-VO-lee',
    tone: 'Polite',
  },
  {
    id: 'starter-2',
    polish: 'Tak, rozumiem, dziękuję.',
    english: 'Yes, I understand, thank you.',
    phonetic: 'tak, ro-ZOO-myem, jen-KOO-yeh',
    tone: 'Friendly',
  },
  {
    id: 'starter-3',
    polish: 'Chwileczkę, już odpowiadam.',
    english: 'One moment, I am replying now.',
    phonetic: 'hvee-LECH-keh, yoozh od-po-VYA-dam',
    tone: 'Natural',
  },
];

function appendTranscriptChunk(prev: string, chunk: string): string {
  const incoming = chunk.trim();
  if (!incoming) return prev;
  if (!prev) return incoming;
  if (incoming.startsWith(prev)) return incoming;
  if (prev.endsWith(incoming)) return prev;
  const needsSpace = !/[\s]$/.test(prev) && !/^[,.;:!?]/.test(incoming);
  return `${prev}${needsSpace ? ' ' : ''}${incoming}`;
}

export function useLiveInterpreter(prefs: HudPreferences) {
  const [activeDirection, setActiveDirection] = useState<InterpreterDirection>('pl-to-en');
  const [isListening, setIsListening] = useState(false);
  const [isConnecting, setIsConnecting] = useState(false);
  const [isSpeakingPolish, setIsSpeakingPolish] = useState(false);
  const [speakingReplyId, setSpeakingReplyId] = useState<string | null>(null);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [isTranslatingManual, setIsTranslatingManual] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [interimPolish, setInterimPolish] = useState('');
  const [interimEnglish, setInterimEnglish] = useState('');
  const [turns, setTurns] = useState<ConversationTurn[]>(() => {
    try {
      const saved = localStorage.getItem('klaro_turns_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.slice(-30);
      }
    } catch {
      // ignore
    }
    return [];
  });
  const [suggestions, setSuggestions] = useState<SuggestedReply[]>(DEFAULT_STARTER_SUGGESTIONS);

  // Refs to avoid stale closures inside audio/WebSocket callbacks
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;

  const directionRef = useRef(activeDirection);
  directionRef.current = activeDirection;

  const turnsRef = useRef(turns);
  turnsRef.current = turns;

  const interimPolishRef = useRef('');
  const interimEnglishRef = useRef('');

  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const pcmPlayerRef = useRef<PcmStreamPlayer | null>(null);
  const wavPlayerRef = useRef<WavAudioPlayer | null>(null);

  const echoSuppressUntilRef = useRef<number>(0);
  const isAudioOutputActiveRef = useRef<boolean>(false);
  const settleTimerRef = useRef<number | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem('klaro_turns_v1', JSON.stringify(turns.slice(-30)));
    } catch {
      // ignore storage quota
    }
  }, [turns]);

  useEffect(() => {
    const pcmPlayer = new PcmStreamPlayer((playing) => {
      isAudioOutputActiveRef.current = playing;
      if (!playing) {
        echoSuppressUntilRef.current = Date.now() + 320;
      }
      if (directionRef.current === 'en-to-pl') {
        setIsSpeakingPolish(playing);
      }
    });
    const wavPlayer = new WavAudioPlayer();
    pcmPlayerRef.current = pcmPlayer;
    wavPlayerRef.current = wavPlayer;

    return () => {
      pcmPlayer.dispose();
      wavPlayer.stop();
    };
  }, []);

  useEffect(() => {
    pcmPlayerRef.current?.setPlaybackRate(prefs.speechRate);
  }, [prefs.speechRate]);

  const fetchSuggestions = useCallback(async (polish: string, english: string) => {
    if (!polish.trim() && !english.trim()) return;
    setIsLoadingSuggestions(true);
    try {
      const response = await fetch('/api/suggestions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          latestPolish: polish,
          latestEnglish: english,
          history: turnsRef.current.slice(-6).map((t) => ({
            role: t.role,
            polish: t.polish,
            english: t.english,
          })),
          tonePreference: prefsRef.current.tonePreference,
        }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Could not generate reply suggestions.');
      }
      if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
        setSuggestions(data.suggestions);
      }
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Failed to load reply suggestions.');
    } finally {
      setIsLoadingSuggestions(false);
    }
  }, []);

  const commitActiveTurn = useCallback(() => {
    if (settleTimerRef.current) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }

    const p = interimPolishRef.current.trim();
    const e = interimEnglishRef.current.trim();
    if (!p && !e) return;

    const dir = directionRef.current;
    const newTurn: ConversationTurn = {
      id: `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      role: dir === 'pl-to-en' ? 'other' : 'me',
      polish: p || e,
      english: e || p,
      timestamp: Date.now(),
      spokenAloud: dir === 'en-to-pl' && prefsRef.current.autoReadEnglishAsPolish,
    };

    interimPolishRef.current = '';
    interimEnglishRef.current = '';
    setInterimPolish('');
    setInterimEnglish('');

    setTurns((prev) => [...prev.slice(-29), newTurn]);

    if (dir === 'pl-to-en' && (p || e)) {
      void fetchSuggestions(newTurn.polish, newTurn.english);
    }
  }, [fetchSuggestions]);

  const scheduleTurnSettle = useCallback(() => {
    if (settleTimerRef.current) {
      window.clearTimeout(settleTimerRef.current);
    }
    settleTimerRef.current = window.setTimeout(() => {
      commitActiveTurn();
    }, 1700);
  }, [commitActiveTurn]);

  const teardownMic = useCallback(() => {
    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceNodeRef.current = null;
    }
    if (inputAudioCtxRef.current && inputAudioCtxRef.current.state !== 'closed') {
      void inputAudioCtxRef.current.close();
      inputAudioCtxRef.current = null;
    }
    if (micStreamRef.current) {
      for (const track of micStreamRef.current.getTracks()) {
        track.stop();
      }
      micStreamRef.current = null;
    }
    setMicLevel(0);
  }, []);

  const closeLiveWs = useCallback(() => {
    if (wsRef.current) {
      wsRef.current.onopen = null;
      wsRef.current.onmessage = null;
      wsRef.current.onerror = null;
      wsRef.current.onclose = null;
      if (
        wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING
      ) {
        wsRef.current.close();
      }
      wsRef.current = null;
    }
  }, []);

  const ensureMicCapture = useCallback(async () => {
    if (micStreamRef.current && inputAudioCtxRef.current) {
      if (inputAudioCtxRef.current.state === 'suspended') {
        await inputAudioCtxRef.current.resume();
      }
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('Microphone access is not available in this browser context.');
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
      },
    });
    micStreamRef.current = stream;

    const audioCtx = new AudioContext({ sampleRate: 16000 });
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume();
    }
    inputAudioCtxRef.current = audioCtx;

    const source = audioCtx.createMediaStreamSource(stream);
    const processor = audioCtx.createScriptProcessor(4096, 1, 1);

    source.connect(processor);
    processor.connect(audioCtx.destination);

    sourceNodeRef.current = source;
    processorRef.current = processor;

    processor.onaudioprocess = (event) => {
      const channelData = event.inputBuffer.getChannelData(0);
      const rms = computeRmsLevel(channelData);

      // Suppress microphone forwarding while Polish TTS/Live audio is playing aloud to prevent feedback loop
      const now = Date.now();
      if (isAudioOutputActiveRef.current || now < echoSuppressUntilRef.current) {
        setMicLevel(0);
        return;
      }

      setMicLevel(rms);

      const ws = wsRef.current;
      if (!ws || ws.readyState !== WebSocket.OPEN) return;

      const pcm16 = downsampleFloat32ToInt16(channelData, audioCtx.sampleRate, 16000);
      const base64 = int16ToBase64(pcm16);
      ws.send(JSON.stringify({ type: 'audio', data: base64 }));
    };
  }, []);

  const openLiveWs = useCallback(
    (direction: InterpreterDirection) => {
      closeLiveWs();
      setIsConnecting(true);
      setErrorMessage(null);

      const target = direction === 'en-to-pl' ? 'pl' : 'en';
      const voice = prefsRef.current.voice;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/ws/live-translate?target=${target}&voice=${encodeURIComponent(voice)}`;

      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);

          if (msg.type === 'ready') {
            setIsConnecting(false);
            setIsListening(true);
          } else if (msg.type === 'inputTranscript' && typeof msg.text === 'string') {
            if (directionRef.current === 'pl-to-en') {
              interimPolishRef.current = appendTranscriptChunk(interimPolishRef.current, msg.text);
              setInterimPolish(interimPolishRef.current);
            } else {
              interimEnglishRef.current = appendTranscriptChunk(interimEnglishRef.current, msg.text);
              setInterimEnglish(interimEnglishRef.current);
            }
            scheduleTurnSettle();
          } else if (msg.type === 'outputTranscript' && typeof msg.text === 'string') {
            if (directionRef.current === 'pl-to-en') {
              interimEnglishRef.current = appendTranscriptChunk(interimEnglishRef.current, msg.text);
              setInterimEnglish(interimEnglishRef.current);
            } else {
              interimPolishRef.current = appendTranscriptChunk(interimPolishRef.current, msg.text);
              setInterimPolish(interimPolishRef.current);
            }
            scheduleTurnSettle();
          } else if (msg.type === 'audio' && typeof msg.data === 'string') {
            const shouldPlay =
              directionRef.current === 'en-to-pl'
                ? prefsRef.current.autoReadEnglishAsPolish
                : prefsRef.current.playEnglishWhisperAudio;

            if (shouldPlay) {
              void pcmPlayerRef.current?.enqueueBase64Pcm(msg.data);
            }
          } else if (msg.type === 'interrupted') {
            pcmPlayerRef.current?.stop();
          } else if (msg.type === 'turnComplete') {
            commitActiveTurn();
          } else if (msg.type === 'error') {
            setIsConnecting(false);
            setErrorMessage(msg.message || 'Live translation error.');
          } else if (msg.type === 'closed') {
            setIsConnecting(false);
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        setIsConnecting(false);
        setErrorMessage('Could not connect to the live translation service.');
      };

      ws.onclose = () => {
        setIsConnecting(false);
      };
    },
    [closeLiveWs, commitActiveTurn, scheduleTurnSettle]
  );

  const startSession = useCallback(
    async (direction?: InterpreterDirection) => {
      const targetDir = direction ?? directionRef.current;
      setActiveDirection(targetDir);
      directionRef.current = targetDir;
      setErrorMessage(null);

      try {
        // Warm output AudioContext inside user gesture so auto-read Polish plays reliably on mobile
        await pcmPlayerRef.current?.ensureContext();
        await ensureMicCapture();
        openLiveWs(targetDir);
      } catch (err) {
        setIsListening(false);
        setIsConnecting(false);
        setErrorMessage(
          err instanceof Error
            ? err.message
            : 'Microphone permission is required for live translation.'
        );
      }
    },
    [ensureMicCapture, openLiveWs]
  );

  const stopSession = useCallback(() => {
    commitActiveTurn();
    closeLiveWs();
    teardownMic();
    pcmPlayerRef.current?.stop();
    setIsListening(false);
    setIsConnecting(false);
  }, [closeLiveWs, commitActiveTurn, teardownMic]);

  const switchDirection = useCallback(
    async (nextDir: InterpreterDirection) => {
      if (directionRef.current === nextDir && isListening) return;
      commitActiveTurn();
      pcmPlayerRef.current?.stop();
      setActiveDirection(nextDir);
      directionRef.current = nextDir;

      if (isListening || isConnecting) {
        try {
          await pcmPlayerRef.current?.ensureContext();
          await ensureMicCapture();
          openLiveWs(nextDir);
        } catch (err) {
          setErrorMessage(err instanceof Error ? err.message : 'Unable to switch audio mode.');
        }
      }
    },
    [commitActiveTurn, ensureMicCapture, isConnecting, isListening, openLiveWs]
  );

  /**
   * Speaks Polish aloud automatically via Gemini 3.8 Flash Lite TTS (/api/tts)
   * and logs it into the conversation + HUD.
   */
  const speakPolishText = useCallback(
    async (
      polish: string,
      english?: string,
      options?: { replyId?: string; phonetic?: string; addToHistory?: boolean }
    ) => {
      const cleanPolish = polish.trim();
      if (!cleanPolish) return;

      setErrorMessage(null);
      setSpeakingReplyId(options?.replyId ?? 'custom');
      setIsSpeakingPolish(true);
      isAudioOutputActiveRef.current = true;

      if (options?.addToHistory !== false) {
        const spokenTurn: ConversationTurn = {
          id: `turn-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          role: 'me',
          polish: cleanPolish,
          english: english?.trim() || cleanPolish,
          phonetic: options?.phonetic,
          timestamp: Date.now(),
          spokenAloud: true,
        };
        setTurns((prev) => [...prev.slice(-29), spokenTurn]);
      }

      try {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: cleanPolish,
            voice: prefsRef.current.voice,
            language: 'pl-PL',
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Could not generate Polish voice.');
        }

        await wavPlayerRef.current?.playBase64Wav(
          data.audioBase64,
          data.mimeType || 'audio/wav',
          prefsRef.current.speechRate,
          (playing) => {
            isAudioOutputActiveRef.current = playing;
            setIsSpeakingPolish(playing);
            if (!playing) {
              echoSuppressUntilRef.current = Date.now() + 350;
            }
          }
        );
      } catch (err) {
        isAudioOutputActiveRef.current = false;
        setIsSpeakingPolish(false);
        setErrorMessage(err instanceof Error ? err.message : 'Failed to speak Polish aloud.');
      } finally {
        setSpeakingReplyId(null);
        echoSuppressUntilRef.current = Date.now() + 350;
      }
    },
    []
  );

  /**
   * Translates manually typed/sampled English or Polish text.
   * - English -> Polish: automatically reads Polish aloud if autoReadEnglishAsPolish is enabled!
   * - Polish -> English: updates English subtitles + refreshes 3 contextual Polish reply suggestions.
   */
  const submitManualText = useCallback(
    async (text: string, direction: InterpreterDirection) => {
      const clean = text.trim();
      if (!clean) return;
      setIsTranslatingManual(true);
      setErrorMessage(null);

      try {
        const res = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: clean,
            direction,
            history: turnsRef.current.slice(-6).map((t) => ({
              role: t.role,
              polish: t.polish,
              english: t.english,
            })),
            tonePreference: prefsRef.current.tonePreference,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || 'Translation request failed.');
        }

        if (direction === 'en-to-pl') {
          const polishText = data.polish || clean;
          const englishText = data.english || clean;
          const phonetic = data.phonetic || '';

          if (prefsRef.current.autoReadEnglishAsPolish) {
            await speakPolishText(polishText, englishText, {
              phonetic,
              addToHistory: true,
            });
          } else {
            const newTurn: ConversationTurn = {
              id: `turn-${Date.now()}`,
              role: 'me',
              polish: polishText,
              english: englishText,
              phonetic,
              timestamp: Date.now(),
              spokenAloud: false,
            };
            setTurns((prev) => [...prev.slice(-29), newTurn]);
          }
        } else {
          const newTurn: ConversationTurn = {
            id: `turn-${Date.now()}`,
            role: 'other',
            polish: data.polish || clean,
            english: data.english || '',
            timestamp: Date.now(),
          };
          setTurns((prev) => [...prev.slice(-29), newTurn]);
          if (Array.isArray(data.suggestions) && data.suggestions.length > 0) {
            setSuggestions(data.suggestions);
          }
        }
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Translation failed.');
      } finally {
        setIsTranslatingManual(false);
      }
    },
    [speakPolishText]
  );

  const stopAudioPlayback = useCallback(() => {
    pcmPlayerRef.current?.stop();
    wavPlayerRef.current?.stop();
    isAudioOutputActiveRef.current = false;
    setIsSpeakingPolish(false);
    setSpeakingReplyId(null);
  }, []);

  const refreshSuggestions = useCallback(() => {
    const lastOther = [...turnsRef.current].reverse().find((t) => t.role === 'other');
    if (lastOther) {
      void fetchSuggestions(lastOther.polish, lastOther.english);
    } else {
      setSuggestions(DEFAULT_STARTER_SUGGESTIONS);
    }
  }, [fetchSuggestions]);

  const clearHistory = useCallback(() => {
    setTurns([]);
    setInterimEnglish('');
    setInterimPolish('');
    interimEnglishRef.current = '';
    interimPolishRef.current = '';
    setSuggestions(DEFAULT_STARTER_SUGGESTIONS);
    localStorage.removeItem('klaro_turns_v1');
  }, []);

  useEffect(() => {
    return () => {
      if (settleTimerRef.current) window.clearTimeout(settleTimerRef.current);
      closeLiveWs();
      teardownMic();
    };
  }, [closeLiveWs, teardownMic]);

  return {
    activeDirection,
    isListening,
    isConnecting,
    isSpeakingPolish,
    speakingReplyId,
    isLoadingSuggestions,
    isTranslatingManual,
    micLevel,
    errorMessage,
    interimPolish,
    interimEnglish,
    turns,
    suggestions,
    setErrorMessage,
    startSession,
    stopSession,
    switchDirection,
    speakPolishText,
    submitManualText,
    stopAudioPlayback,
    refreshSuggestions,
    clearHistory,
  };
}
