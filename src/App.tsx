import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Copy,
  Ear,
  Glasses,
  Loader2,
  Mic,
  Send,
  Settings,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { GlassesHud } from './components/GlassesHud';
import { PhrasebookView } from './components/PhrasebookView';
import { SettingsView } from './components/SettingsView';
import { SuggestionsPanel } from './components/SuggestionsPanel';
import { QUICK_POLISH_SAMPLES } from './data/phrasebook';
import { useHudSync } from './hooks/useHudSync';
import { useLiveInterpreter } from './hooks/useLiveInterpreter';
import {
  ActiveView,
  HudPreferences,
  InterpreterDirection,
  LiveSubtitleState,
  PhraseItem,
  SuggestedReply,
} from './types/interpreter';

const DEFAULT_PREFS: HudPreferences = {
  fontSize: 'lg',
  verticalPosition: 18,
  brightness: 0.95,
  showOriginalPolish: true,
  showSuggestionsInHud: true,
  showPhonetics: true,
  mirrorHorizontal: false,
  autoReadEnglishAsPolish: true,
  playEnglishWhisperAudio: false,
  voice: 'Kore',
  tonePreference: 'natural',
  speechRate: 1.0,
};

function loadSavedPrefs(): HudPreferences {
  try {
    const raw = localStorage.getItem('klaro_prefs_v1');
    if (raw) {
      return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
    }
  } catch {
    // ignore
  }
  return DEFAULT_PREFS;
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export default function App() {
  const initialParams = useMemo(() => {
    const params = new URLSearchParams(window.location.search);
    return {
      mode: params.get('mode') === 'hud' ? ('hud' as ActiveView) : ('live' as ActiveView),
      room: params.get('room') || undefined,
    };
  }, []);

  const [activeView, setActiveView] = useState<ActiveView>(initialParams.mode);
  const [prefs, setPrefs] = useState<HudPreferences>(loadSavedPrefs);
  const [manualText, setManualText] = useState('');
  const [manualDir, setManualDir] = useState<InterpreterDirection>('en-to-pl');
  const [copiedCode, setCopiedCode] = useState(false);
  const [remoteHudState, setRemoteHudState] = useState<LiveSubtitleState | null>(null);

  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const updatePrefs = useCallback((patch: Partial<HudPreferences>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      try {
        localStorage.setItem('klaro_prefs_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const interpreter = useLiveInterpreter(prefs);

  const handleRemoteHudState = useCallback((incoming: LiveSubtitleState) => {
    setRemoteHudState(incoming);
  }, []);

  const handleRemoteSpeakReply = useCallback(
    (reply: SuggestedReply) => {
      void interpreter.speakPolishText(reply.polish, reply.english, {
        replyId: reply.id,
        phonetic: reply.phonetic,
      });
    },
    [interpreter.speakPolishText]
  );

  const {
    roomCode,
    peerCount,
    isSyncConnected,
    broadcastHudState,
    requestSpeakReply,
    joinRoom,
    regenerateRoom,
  } = useHudSync({
    initialRoomCode: initialParams.room,
    onRemoteHudState: handleRemoteHudState,
    onRemoteSpeakReply: handleRemoteSpeakReply,
  });

  const latestTurn = interpreter.turns[interpreter.turns.length - 1];

  const localSubtitleState: LiveSubtitleState = useMemo(
    () => ({
      activeDirection: interpreter.activeDirection,
      isListening: interpreter.isListening,
      isSpeakingPolish: interpreter.isSpeakingPolish,
      interimPolish: interpreter.interimPolish,
      interimEnglish: interpreter.interimEnglish,
      latestEnglishSubtitle: latestTurn?.english || '',
      latestPolishSubtitle: latestTurn?.polish || '',
      latestRole: latestTurn?.role || 'other',
      suggestions: interpreter.suggestions,
      updatedAt: Date.now(),
    }),
    [
      interpreter.activeDirection,
      interpreter.interimEnglish,
      interpreter.interimPolish,
      interpreter.isListening,
      interpreter.isSpeakingPolish,
      interpreter.suggestions,
      latestTurn?.english,
      latestTurn?.polish,
      latestTurn?.role,
    ]
  );

  // Broadcast phone controller state to any synced Xreal Glasses HUD in the room
  useEffect(() => {
    if (
      interpreter.isListening ||
      interpreter.isSpeakingPolish ||
      interpreter.turns.length > 0 ||
      interpreter.interimEnglish ||
      interpreter.interimPolish
    ) {
      broadcastHudState(localSubtitleState);
    }
  }, [
    broadcastHudState,
    interpreter.interimEnglish,
    interpreter.interimPolish,
    interpreter.isListening,
    interpreter.isSpeakingPolish,
    interpreter.turns.length,
    localSubtitleState,
  ]);

  // Auto-scroll conversation list when a new turn arrives
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [interpreter.turns.length]);

  // If this tab opened as a synced remote HUD receiver (no local turns/mic active) and receives controller state, display remote state
  const effectiveHudState = useMemo(() => {
    const hasLocalActivity =
      interpreter.isListening ||
      interpreter.isSpeakingPolish ||
      interpreter.turns.length > 0 ||
      Boolean(interpreter.interimEnglish || interpreter.interimPolish);

    if (!hasLocalActivity && remoteHudState) {
      return remoteHudState;
    }
    return localSubtitleState;
  }, [
    interpreter.interimEnglish,
    interpreter.interimPolish,
    interpreter.isListening,
    interpreter.isSpeakingPolish,
    interpreter.turns.length,
    localSubtitleState,
    remoteHudState,
  ]);

  const handleTogglePrimarySession = () => {
    if (interpreter.isListening || interpreter.isConnecting) {
      interpreter.stopSession();
    } else {
      void interpreter.startSession(interpreter.activeDirection);
    }
  };

  const handleActivateDirection = (dir: InterpreterDirection) => {
    if (interpreter.isListening && interpreter.activeDirection === dir) {
      interpreter.stopSession();
      return;
    }
    if (interpreter.isListening || interpreter.isConnecting) {
      void interpreter.switchDirection(dir);
    } else {
      void interpreter.startSession(dir);
    }
  };

  const handleSpeakReply = (reply: SuggestedReply) => {
    // If acting as a remote HUD receiver paired with a phone controller, trigger audio on the controller too
    const isRemoteOnlyHud =
      activeView === 'hud' &&
      !interpreter.isListening &&
      interpreter.turns.length === 0 &&
      peerCount > 1 &&
      Boolean(remoteHudState);

    if (isRemoteOnlyHud) {
      requestSpeakReply(reply);
      return;
    }

    void interpreter.speakPolishText(reply.polish, reply.english, {
      replyId: reply.id,
      phonetic: reply.phonetic,
    });
  };

  const handleSpeakPhrase = (phrase: PhraseItem) => {
    void interpreter.speakPolishText(phrase.polish, phrase.english, {
      replyId: phrase.id,
      phonetic: phrase.phonetic,
    });
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualText.trim() || interpreter.isTranslatingManual) return;
    const textToSend = manualText;
    setManualText('');
    void interpreter.submitManualText(textToSend, manualDir);
  };

  const handleCopyHudLink = async () => {
    const hudUrl = `${window.location.origin}/?mode=hud&room=${roomCode}`;
    try {
      await navigator.clipboard.writeText(hudUrl);
      setCopiedCode(true);
      window.setTimeout(() => setCopiedCode(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  // Fullscreen Pure-Black Xreal Air Pro Optical HUD Mode
  if (activeView === 'hud') {
    return (
      <GlassesHud
        subtitleState={effectiveHudState}
        prefs={prefs}
        roomCode={roomCode}
        peerCount={peerCount}
        speakingReplyId={interpreter.speakingReplyId}
        onExitHud={() => setActiveView('live')}
        onUpdatePrefs={updatePrefs}
        onToggleListen={handleTogglePrimarySession}
        onSwitchDirection={(dir) => void interpreter.switchDirection(dir)}
        onSpeakReply={handleSpeakReply}
      />
    );
  }

  const stageEnglish =
    interpreter.interimEnglish ||
    latestTurn?.english ||
    'Ready for Polish speech — subtitles appear here and on your Xreal glasses.';
  const stagePolish = interpreter.interimPolish || latestTurn?.polish || '';
  const isStageMe =
    interpreter.isSpeakingPolish ||
    (interpreter.activeDirection === 'en-to-pl' && interpreter.isListening) ||
    (!interpreter.interimEnglish && latestTurn?.role === 'me');

  // 7 live acoustic meter bars derived from actual microphone RMS level
  const barMultipliers = [0.45, 0.75, 1.0, 0.85, 0.95, 0.65, 0.4];

  return (
    <div className="min-h-screen bg-[#090A0C] text-zinc-100 flex flex-col">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-[#090A0C]/90 backdrop-blur-md border-b border-zinc-800/80">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 sm:h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line wordmark */}
          <button
            type="button"
            onClick={() => setActiveView('live')}
            className="font-display text-lg font-bold tracking-tight text-zinc-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Klaro
          </button>

          {/* Zone 2: 4 concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            <button
              type="button"
              onClick={() => setActiveView('live')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'live'
                  ? 'border-amber-400 text-zinc-50'
                  : 'border-transparent text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Live
            </button>
            <button
              type="button"
              onClick={() => setActiveView('hud')}
              className="py-1 border-b-2 border-transparent text-zinc-400 hover:text-zinc-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Glasses HUD
            </button>
            <button
              type="button"
              onClick={() => setActiveView('phrasebook')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'phrasebook'
                  ? 'border-amber-400 text-zinc-50'
                  : 'border-transparent text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Phrasebook
            </button>
            <button
              type="button"
              onClick={() => setActiveView('settings')}
              className={`py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === 'settings'
                  ? 'border-amber-400 text-zinc-50'
                  : 'border-transparent text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Settings
            </button>
          </nav>

          {/* Zone 3: 1 primary CTA */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleTogglePrimarySession}
              disabled={interpreter.isConnecting}
              className={`min-h-[40px] px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60 ${
                interpreter.isListening
                  ? 'bg-red-500/15 text-red-200 border border-red-500/40 hover:bg-red-500/25'
                  : 'bg-amber-400 text-zinc-950 hover:bg-amber-300'
              }`}
            >
              {interpreter.isConnecting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Connecting</span>
                </>
              ) : interpreter.isListening ? (
                <>
                  <Square className="w-3.5 h-3.5 fill-current" />
                  <span>Stop Live</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4" />
                  <span>Start Live</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Compact Secondary Navigation Strip (only visible on <md when switching non-live tabs) */}
      <div className="md:hidden border-b border-zinc-800/70 bg-[#090A0C] px-4 py-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          {(
            [
              { id: 'live', label: 'Live' },
              { id: 'phrasebook', label: 'Phrases' },
              { id: 'settings', label: 'Settings' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveView(tab.id)}
              className={`min-h-[36px] px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === tab.id
                  ? 'bg-zinc-800 text-zinc-50'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setActiveView('hud')}
          className="min-h-[36px] px-3 rounded-lg bg-black border border-zinc-800 text-zinc-200 text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Glasses className="w-3.5 h-3.5 text-amber-400" />
          <span>Xreal HUD</span>
        </button>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 sm:py-7 pb-24 lg:pb-10">
        {interpreter.errorMessage && (
          <div className="mb-5 px-4 py-3 rounded-xl bg-red-950/50 border border-red-500/35 text-red-200 text-sm flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0" />
              <span>{interpreter.errorMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => interpreter.setErrorMessage(null)}
              aria-label="Dismiss error"
              className="min-h-[32px] min-w-[32px] rounded-lg hover:bg-red-900/50 inline-flex items-center justify-center shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {activeView === 'phrasebook' && (
          <PhrasebookView
            speakingReplyId={interpreter.speakingReplyId}
            showPhonetics={prefs.showPhonetics}
            onSpeakPhrase={handleSpeakPhrase}
            onStopAudio={interpreter.stopAudioPlayback}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            prefs={prefs}
            roomCode={roomCode}
            peerCount={peerCount}
            isSyncConnected={isSyncConnected}
            isSpeakingPolish={interpreter.isSpeakingPolish}
            onUpdatePrefs={updatePrefs}
            onJoinRoom={joinRoom}
            onRegenerateRoom={regenerateRoom}
            onTestPolishVoice={() =>
              void interpreter.speakPolishText(
                'Cześć! Twój tłumacz na okulary Xreal działa i mówi po polsku.',
                'Hi! Your Xreal glasses translator is ready and speaking Polish.',
                { addToHistory: false, replyId: 'test-voice' }
              )
            }
            onLaunchHud={() => setActiveView('hud')}
            onClearHistory={interpreter.clearHistory}
          />
        )}

        {activeView === 'live' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: Optical Subtitle Stage, Primary Listen/Speak Controls, Manual Input & Transcript */}
            <div className="lg:col-span-7 space-y-5">
              {/* Pure-Black Optical Subtitle Preview Card */}
              <section className="rounded-2xl bg-black border border-zinc-800 p-5 sm:p-7 flex flex-col justify-between min-h-[250px] sm:min-h-[280px] relative">
                <div className="flex items-center justify-between gap-4 text-xs">
                  <div className="flex items-center gap-2.5 text-zinc-400">
                    {interpreter.isSpeakingPolish ? (
                      <span className="text-amber-400 font-medium inline-flex items-center gap-1.5">
                        <Volume2 className="w-3.5 h-3.5" />
                        Speaking Polish aloud
                      </span>
                    ) : interpreter.isListening ? (
                      <span
                        className={`font-medium ${
                          interpreter.activeDirection === 'pl-to-en'
                            ? 'text-teal-300'
                            : 'text-amber-300'
                        }`}
                      >
                        {interpreter.activeDirection === 'pl-to-en'
                          ? 'Listening to Polish → English subtitles'
                          : 'Listening to English → Auto-reading Polish'}
                      </span>
                    ) : (
                      <span>Xreal Optical Preview · Pure black background</span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => setActiveView('hud')}
                    className="min-h-[36px] px-3 rounded-lg border border-zinc-800 text-zinc-200 hover:text-white hover:border-zinc-600 inline-flex items-center gap-1.5 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Glasses className="w-3.5 h-3.5 text-amber-400" />
                    <span>Fullscreen HUD</span>
                  </button>
                </div>

                {/* Live Subtitle Display */}
                <div className="py-7 sm:py-9 text-center space-y-3">
                  <p
                    className={`font-display text-2xl sm:text-3xl font-semibold tracking-tight leading-snug text-balance ${
                      isStageMe
                        ? 'text-amber-200'
                        : latestTurn || interpreter.interimEnglish
                          ? 'text-white'
                          : 'text-zinc-500'
                    }`}
                  >
                    {isStageMe && stagePolish ? stagePolish : stageEnglish}
                  </p>

                  {stagePolish && (
                    <p className="text-sm sm:text-base text-zinc-400 leading-relaxed max-w-2xl mx-auto">
                      {isStageMe ? stageEnglish : stagePolish}
                    </p>
                  )}
                </div>

                {/* Real Acoustic Level Meter (active only when mic captures sound) + Stop Audio action */}
                <div className="flex items-center justify-between gap-4 pt-2 border-t border-zinc-900">
                  <div className="flex items-center gap-1 h-5" aria-hidden="true">
                    {barMultipliers.map((mult, idx) => {
                      const heightPct = interpreter.isListening
                        ? Math.max(18, Math.min(100, Math.round(interpreter.micLevel * 100 * mult)))
                        : 18;
                      return (
                        <span
                          key={idx}
                          className={`w-1 rounded-full transition-all duration-75 ${
                            interpreter.isListening
                              ? interpreter.activeDirection === 'en-to-pl'
                                ? 'bg-amber-400'
                                : 'bg-teal-400'
                              : 'bg-zinc-800'
                          }`}
                          style={{ height: `${heightPct}%` }}
                        />
                      );
                    })}
                    <span className="text-xs text-zinc-500 ml-2">
                      {interpreter.isListening
                        ? interpreter.activeDirection === 'pl-to-en'
                          ? 'Mic capturing Polish'
                          : 'Mic capturing your English'
                        : 'Mic idle'}
                    </span>
                  </div>

                  {interpreter.isSpeakingPolish ? (
                    <button
                      type="button"
                      onClick={interpreter.stopAudioPlayback}
                      className="text-xs font-medium text-amber-300 hover:text-amber-200 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Stop Polish Audio</span>
                    </button>
                  ) : (
                    <span className="text-xs text-zinc-500 font-mono-tabular">
                      Voice: {prefs.voice} · Auto-read {prefs.autoReadEnglishAsPolish ? 'On' : 'Off'}
                    </span>
                  )}
                </div>
              </section>

              {/* Primary Bidirectional Live Controls (Thumb-friendly large buttons) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleActivateDirection('pl-to-en')}
                  className={`min-h-[60px] px-5 py-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    interpreter.isListening && interpreter.activeDirection === 'pl-to-en'
                      ? 'bg-teal-500/15 border-teal-400/70 text-zinc-50'
                      : 'bg-[#121418] border-zinc-800/90 text-zinc-200 hover:border-zinc-700'
                  }`}
                >
                  <div>
                    <div className="font-display text-sm font-semibold">
                      {interpreter.isListening && interpreter.activeDirection === 'pl-to-en'
                        ? 'Listening to Polish'
                        : 'Listen to Polish'}
                    </div>
                    <div className="text-xs text-zinc-400 mt-0.5">
                      Live English subtitles on glasses
                    </div>
                  </div>
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      interpreter.isListening && interpreter.activeDirection === 'pl-to-en'
                        ? 'bg-teal-400 text-zinc-950'
                        : 'bg-zinc-900 text-teal-300'
                    }`}
                  >
                    <Ear className="w-5 h-5" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleActivateDirection('en-to-pl')}
                  className={`min-h-[60px] px-5 py-3.5 rounded-2xl border text-left flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    interpreter.isListening && interpreter.activeDirection === 'en-to-pl'
                      ? 'bg-amber-400 text-zinc-950 border-amber-300'
                      : 'bg-[#121418] border-zinc-800/90 text-zinc-200 hover:border-amber-500/40'
                  }`}
                >
                  <div>
                    <div className="font-display text-sm font-semibold">
                      {interpreter.isListening && interpreter.activeDirection === 'en-to-pl'
                        ? 'Speaking English → Polish'
                        : 'Speak English'}
                    </div>
                    <div
                      className={`text-xs mt-0.5 ${
                        interpreter.isListening && interpreter.activeDirection === 'en-to-pl'
                          ? 'text-zinc-900/80'
                          : 'text-zinc-400'
                      }`}
                    >
                      Auto-translates &amp; reads Polish aloud
                    </div>
                  </div>
                  <div
                    className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                      interpreter.isListening && interpreter.activeDirection === 'en-to-pl'
                        ? 'bg-zinc-950 text-amber-300'
                        : 'bg-zinc-900 text-amber-300'
                    }`}
                  >
                    <Mic className="w-5 h-5" />
                  </div>
                </button>
              </div>

              {/* Quick Text Input Bar (Type English -> Auto-Speak Polish OR Test Polish Input) */}
              <section className="rounded-2xl bg-[#121418] border border-zinc-800/80 p-4 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-zinc-950 border border-zinc-800/90">
                    <button
                      type="button"
                      onClick={() => setManualDir('en-to-pl')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        manualDir === 'en-to-pl'
                          ? 'bg-zinc-800 text-amber-200'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Type English → Speak Polish
                    </button>
                    <button
                      type="button"
                      onClick={() => setManualDir('pl-to-en')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        manualDir === 'pl-to-en'
                          ? 'bg-zinc-800 text-teal-200'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      Test Polish Input
                    </button>
                  </div>
                </div>

                <form onSubmit={handleManualSubmit} className="flex items-center gap-2">
                  <input
                    type="text"
                    value={manualText}
                    onChange={(e) => setManualText(e.target.value)}
                    placeholder={
                      manualDir === 'en-to-pl'
                        ? 'Type in English to speak aloud in Polish…'
                        : 'Enter Polish text to test English subtitles & replies…'
                    }
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-zinc-950 border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400/60"
                  />
                  <button
                    type="submit"
                    disabled={!manualText.trim() || interpreter.isTranslatingManual}
                    className="min-h-[44px] px-4 rounded-xl bg-zinc-100 text-zinc-950 hover:bg-white disabled:opacity-40 text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {interpreter.isTranslatingManual ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : manualDir === 'en-to-pl' ? (
                      <>
                        <Volume2 className="w-4 h-4" />
                        <span className="hidden sm:inline">Speak PL</span>
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4" />
                        <span className="hidden sm:inline">Subtitle</span>
                      </>
                    )}
                  </button>
                </form>

                {/* Quick Polish test utterances so users can preview the full subtitle + reply loop silently */}
                {interpreter.turns.length === 0 && (
                  <div className="pt-1 flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                    <span className="text-zinc-500">Try a Polish line:</span>
                    {QUICK_POLISH_SAMPLES.map((sample) => (
                      <button
                        key={sample.label}
                        type="button"
                        disabled={interpreter.isTranslatingManual}
                        onClick={() => void interpreter.submitManualText(sample.polish, 'pl-to-en')}
                        className="px-2.5 py-1.5 rounded-lg bg-zinc-950 border border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-700 transition-colors cursor-pointer disabled:opacity-50"
                      >
                        {sample.label}
                      </button>
                    ))}
                  </div>
                )}
              </section>

              {/* Conversation Transcript */}
              <section className="rounded-2xl bg-[#121418] border border-zinc-800/80 p-5">
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-display text-base font-semibold text-zinc-100">
                    Conversation Log
                  </h2>
                  <span className="text-xs text-zinc-500 font-mono-tabular">
                    {interpreter.turns.length}{' '}
                    {interpreter.turns.length === 1 ? 'exchange' : 'exchanges'}
                  </span>
                </div>

                {interpreter.turns.length === 0 ? (
                  <div className="py-10 text-center text-sm text-zinc-500">
                    Subtitled Polish speech and your Polish voice replies will appear here.
                  </div>
                ) : (
                  <div className="divide-y divide-zinc-800/70 max-h-[340px] overflow-y-auto pr-1">
                    {interpreter.turns.map((turn) => (
                      <div
                        key={turn.id}
                        className="py-3.5 first:pt-1 last:pb-1 flex items-start justify-between gap-4"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 text-xs text-zinc-500">
                            <span
                              className={
                                turn.role === 'me'
                                  ? 'text-amber-300 font-medium'
                                  : 'text-teal-300 font-medium'
                              }
                            >
                              {turn.role === 'me' ? 'You (Polish spoken)' : 'Other speaker (Polish)'}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular">{formatTime(turn.timestamp)}</span>
                          </div>

                          <p className="text-sm sm:text-base font-medium text-zinc-50 leading-snug">
                            {turn.role === 'other' ? turn.english : turn.polish}
                          </p>
                          <p className="text-xs sm:text-sm text-zinc-400 leading-snug">
                            {turn.role === 'other' ? turn.polish : turn.english}
                          </p>
                          {prefs.showPhonetics && turn.role === 'me' && turn.phonetic && (
                            <p className="text-xs text-zinc-500 font-mono-tabular">
                              {turn.phonetic}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            void interpreter.speakPolishText(turn.polish, turn.english, {
                              replyId: turn.id,
                              addToHistory: false,
                            })
                          }
                          aria-label="Replay Polish audio"
                          className="min-h-[40px] min-w-[40px] rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-300 hover:text-amber-300 hover:border-amber-500/40 inline-flex items-center justify-center shrink-0 cursor-pointer"
                        >
                          <Volume2 className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                    <div ref={transcriptEndRef} />
                  </div>
                )}
              </section>
            </div>

            {/* RIGHT COLUMN: Suggested Polish Replies + Xreal Pairing Quick Controls */}
            <div className="lg:col-span-5 space-y-5">
              <SuggestionsPanel
                suggestions={interpreter.suggestions}
                isLoading={interpreter.isLoadingSuggestions}
                speakingReplyId={interpreter.speakingReplyId}
                showPhonetics={prefs.showPhonetics}
                onSpeakReply={handleSpeakReply}
                onStopAudio={interpreter.stopAudioPlayback}
                onRefresh={interpreter.refreshSuggestions}
              />

              {/* Xreal Air Pro Connection & Quick Preferences Card */}
              <section className="rounded-2xl bg-[#121418] border border-zinc-800/80 p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display text-base font-semibold text-zinc-100">
                      Xreal Air Pro Display
                    </h2>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      Mirror your phone directly or sync a second screen via room code.
                    </p>
                  </div>
                  <span className="font-mono-tabular text-sm font-semibold text-zinc-200">
                    {roomCode}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveView('hud')}
                    className="min-h-[44px] px-3.5 rounded-xl bg-black border border-zinc-700 text-zinc-100 hover:border-zinc-500 text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    <Glasses className="w-4 h-4 text-amber-400" />
                    <span>Open Pure-Black HUD</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyHudLink}
                    className="min-h-[44px] px-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-300 hover:text-white text-xs font-medium inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                  >
                    {copiedCode ? (
                      <Check className="w-4 h-4 text-teal-400" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                    <span>{copiedCode ? 'Link Copied' : 'Copy Sync Link'}</span>
                  </button>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-zinc-800/70 text-xs">
                  <label className="flex items-center justify-between text-zinc-300 cursor-pointer py-1">
                    <span>Auto-read spoken English aloud in Polish</span>
                    <input
                      type="checkbox"
                      checked={prefs.autoReadEnglishAsPolish}
                      onChange={(e) => updatePrefs({ autoReadEnglishAsPolish: e.target.checked })}
                      className="accent-amber-400 w-4 h-4"
                    />
                  </label>
                  <label className="flex items-center justify-between text-zinc-300 cursor-pointer py-1">
                    <span>Show phonetic pronunciation hints</span>
                    <input
                      type="checkbox"
                      checked={prefs.showPhonetics}
                      onChange={(e) => updatePrefs({ showPhonetics: e.target.checked })}
                      className="accent-amber-400 w-4 h-4"
                    />
                  </label>
                </div>

                <div className="pt-2 border-t border-zinc-800/70 flex items-center justify-between text-xs text-zinc-500">
                  <span>
                    {peerCount > 1
                      ? `${peerCount} screens connected to room ${roomCode}`
                      : 'Tip: Press keys 1–3 in HUD mode to voice a suggested reply.'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setActiveView('settings')}
                    className="text-zinc-300 hover:text-white font-medium inline-flex items-center gap-1 shrink-0 ml-2 cursor-pointer"
                  >
                    <Settings className="w-3.5 h-3.5" />
                    <span>Tune</span>
                  </button>
                </div>
              </section>
            </div>
          </div>
        )}
      </main>

      {/* Compact Mobile Thumb-Zone Dock (strictly <= 15% mobile viewport height) */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#090A0C]/95 backdrop-blur-md border-t border-zinc-800/90 px-3 pt-2 pb-safe">
        <div className="max-w-lg mx-auto grid grid-cols-3 gap-2">
          <button
            type="button"
            onClick={() => handleActivateDirection('pl-to-en')}
            className={`min-h-[46px] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              interpreter.isListening && interpreter.activeDirection === 'pl-to-en'
                ? 'bg-teal-500/20 text-teal-200 border border-teal-400/60'
                : 'bg-[#121418] border border-zinc-800 text-zinc-200'
            }`}
          >
            <Ear className="w-4 h-4" />
            <span>Listen PL</span>
          </button>

          <button
            type="button"
            onClick={() => handleActivateDirection('en-to-pl')}
            className={`min-h-[46px] rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              interpreter.isListening && interpreter.activeDirection === 'en-to-pl'
                ? 'bg-amber-400 text-zinc-950'
                : 'bg-[#121418] border border-zinc-800 text-amber-200'
            }`}
          >
            <Mic className="w-4 h-4" />
            <span>Speak EN</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveView(activeView === 'phrasebook' ? 'live' : 'phrasebook')}
            className="min-h-[46px] rounded-xl bg-[#121418] border border-zinc-800 text-zinc-200 text-xs font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <BookOpen className="w-4 h-4" />
            <span>{activeView === 'phrasebook' ? 'Live' : 'Phrases'}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
