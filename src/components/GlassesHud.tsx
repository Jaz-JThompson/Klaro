import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Ear,
  Maximize2,
  Mic,
  Minimize2,
  SlidersHorizontal,
  Volume2,
  X,
} from 'lucide-react';
import {
  HudPreferences,
  InterpreterDirection,
  LiveSubtitleState,
  SuggestedReply,
} from '../types/interpreter';

interface GlassesHudProps {
  subtitleState: LiveSubtitleState;
  prefs: HudPreferences;
  roomCode: string;
  peerCount: number;
  speakingReplyId: string | null;
  onExitHud: () => void;
  onUpdatePrefs: (patch: Partial<HudPreferences>) => void;
  onToggleListen: () => void;
  onSwitchDirection: (dir: InterpreterDirection) => void;
  onSpeakReply: (reply: SuggestedReply) => void;
}

export const GlassesHud: React.FC<GlassesHudProps> = ({
  subtitleState,
  prefs,
  roomCode,
  peerCount,
  speakingReplyId,
  onExitHud,
  onUpdatePrefs,
  onToggleListen,
  onSwitchDirection,
  onSpeakReply,
}) => {
  const [controlsVisible, setControlsVisible] = useState(true);
  const [showCalibrator, setShowCalibrator] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Auto-hide HUD controls after 5s so Xreal Air Pro optical field stays pure black (#000000)
  useEffect(() => {
    if (!controlsVisible || showCalibrator) return;
    const timer = window.setTimeout(() => setControlsVisible(false), 5000);
    return () => window.clearTimeout(timer);
  }, [controlsVisible, showCalibrator]);

  // Keyboard shortcuts for quick hands-free or trackpad/ring control (1-3 speak reply, Space toggles listen, Esc exits)
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') {
        onExitHud();
      } else if (e.key === '1' && subtitleState.suggestions[0]) {
        onSpeakReply(subtitleState.suggestions[0]);
      } else if (e.key === '2' && subtitleState.suggestions[1]) {
        onSpeakReply(subtitleState.suggestions[1]);
      } else if (e.key === '3' && subtitleState.suggestions[2]) {
        onSpeakReply(subtitleState.suggestions[2]);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onExitHud, onSpeakReply, subtitleState.suggestions]);

  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener('fullscreenchange', handleFsChange);
    return () => document.removeEventListener('fullscreenchange', handleFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Fullscreen may be blocked in embedded iframe
    }
  };

  const activeEnglish =
    subtitleState.interimEnglish ||
    subtitleState.latestEnglishSubtitle ||
    'Waiting for Polish speech…';
  const activePolish = subtitleState.interimPolish || subtitleState.latestPolishSubtitle;
  const isInterim = Boolean(subtitleState.interimEnglish || subtitleState.interimPolish);
  const isMeSpeaking =
    subtitleState.isSpeakingPolish ||
    (subtitleState.activeDirection === 'en-to-pl' && subtitleState.isListening) ||
    (!isInterim && subtitleState.latestRole === 'me' && Boolean(subtitleState.latestPolishSubtitle));

  const subtitleFontClass =
    prefs.fontSize === 'xl'
      ? 'text-3xl sm:text-4xl lg:text-5xl leading-[1.2]'
      : prefs.fontSize === 'lg'
        ? 'text-2xl sm:text-3xl lg:text-4xl leading-[1.24]'
        : 'text-xl sm:text-2xl lg:text-3xl leading-[1.3]';

  return (
    <div
      className="fixed inset-0 z-50 bg-black text-white select-none overflow-hidden"
      onPointerMove={() => setControlsVisible(true)}
      onClick={() => setControlsVisible(true)}
    >
      {/* Top Auto-Hiding Control Bar (pure black fade so lenses stay clear when idle) */}
      <div
        className={`fixed top-0 inset-x-0 z-30 flex items-center justify-between gap-4 px-5 py-4 transition-opacity duration-200 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onExitHud}
            className="min-h-[44px] px-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-200 hover:text-white hover:border-zinc-700 text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Phone View</span>
          </button>

          <span className="hidden sm:inline text-xs text-zinc-500 font-mono-tabular">
            Xreal Optical HUD · Room {roomCode}
            {peerCount > 1 ? ` · ${peerCount} screens synced` : ''}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCalibrator((prev) => !prev)}
            className="min-h-[44px] px-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-200 hover:text-white text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SlidersHorizontal className="w-4 h-4" />
            <span className="hidden sm:inline">Adjust HUD</span>
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="min-h-[44px] min-w-[44px] rounded-xl bg-zinc-950 border border-zinc-800 text-zinc-200 hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Inline Optical Calibrator Drawer */}
      {showCalibrator && (
        <div
          className="fixed top-20 right-5 z-40 w-[300px] rounded-2xl bg-[#0D0F12] border border-zinc-800 p-4 space-y-4 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-zinc-100">Optical Placement</h3>
            <button
              type="button"
              onClick={() => setShowCalibrator(false)}
              className="min-h-[36px] min-w-[36px] rounded-lg text-zinc-400 hover:text-white inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-zinc-400">
              <span>Vertical height</span>
              <span className="font-mono-tabular">{prefs.verticalPosition}%</span>
            </div>
            <input
              type="range"
              min={8}
              max={52}
              value={prefs.verticalPosition}
              onChange={(e) => onUpdatePrefs({ verticalPosition: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-zinc-400">
              <span>Optical brightness</span>
              <span className="font-mono-tabular">{Math.round(prefs.brightness * 100)}%</span>
            </div>
            <input
              type="range"
              min={55}
              max={100}
              value={Math.round(prefs.brightness * 100)}
              onChange={(e) => onUpdatePrefs({ brightness: Number(e.target.value) / 100 })}
              className="w-full accent-amber-400"
            />
          </div>

          <div className="space-y-1.5">
            <span className="text-xs text-zinc-400 block">Subtitle size</span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-black border border-zinc-800">
              {(['md', 'lg', 'xl'] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => onUpdatePrefs({ fontSize: sz })}
                  className={`py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer ${
                    prefs.fontSize === sz
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {sz === 'md' ? 'Medium' : sz === 'lg' ? 'Large' : 'XL'}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 pt-1 border-t border-zinc-800/80 text-xs">
            <label className="flex items-center justify-between text-zinc-300 cursor-pointer py-1">
              <span>Show Polish original</span>
              <input
                type="checkbox"
                checked={prefs.showOriginalPolish}
                onChange={(e) => onUpdatePrefs({ showOriginalPolish: e.target.checked })}
                className="accent-amber-400 w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between text-zinc-300 cursor-pointer py-1">
              <span>Show suggested replies</span>
              <input
                type="checkbox"
                checked={prefs.showSuggestionsInHud}
                onChange={(e) => onUpdatePrefs({ showSuggestionsInHud: e.target.checked })}
                className="accent-amber-400 w-4 h-4"
              />
            </label>
          </div>
        </div>
      )}

      {/* Main Optical Subtitle Region — Positioned in Lower Field so Top 55% Stays 100% Pure Black */}
      <div
        className="fixed inset-x-0 px-6 sm:px-12 flex flex-col items-center pointer-events-none transition-all duration-150"
        style={{
          bottom: `${prefs.verticalPosition}%`,
          opacity: prefs.brightness,
          transform: prefs.mirrorHorizontal ? 'scaleX(-1)' : undefined,
        }}
      >
        <div className="w-full max-w-4xl flex flex-col items-center text-center space-y-3">
          {/* Quiet mode context line (no pill boxes) */}
          <div className="flex items-center gap-2 text-xs font-medium tracking-wide">
            {subtitleState.isSpeakingPolish ? (
              <span className="text-amber-400 inline-flex items-center gap-1.5">
                <Volume2 className="w-3.5 h-3.5" />
                Speaking Polish aloud
              </span>
            ) : subtitleState.isListening ? (
              subtitleState.activeDirection === 'pl-to-en' ? (
                <span className="text-teal-300">Listening to Polish · English subtitles</span>
              ) : (
                <span className="text-amber-300">Speaking English · Auto-reading in Polish</span>
              )
            ) : (
              <span className="text-zinc-500">Paused · Tap below to listen</span>
            )}
          </div>

          {/* Primary High-Contrast Subtitle */}
          <p
            className={`font-display font-semibold tracking-tight text-balance max-w-3xl ${subtitleFontClass} ${
              isMeSpeaking ? 'text-amber-200' : 'text-white'
            }`}
          >
            {isMeSpeaking && activePolish ? activePolish : activeEnglish}
          </p>

          {/* Secondary Line: Original Polish (when listening) or English gloss (when speaking Polish) */}
          {prefs.showOriginalPolish && activePolish && (
            <p className="text-base sm:text-lg text-zinc-400 max-w-2xl leading-snug">
              {isMeSpeaking ? activeEnglish : activePolish}
            </p>
          )}

          {/* Compact Suggested Polish Replies on HUD */}
          {prefs.showSuggestionsInHud && subtitleState.suggestions.length > 0 && (
            <div
              className="w-full max-w-3xl pt-4 grid grid-cols-1 md:grid-cols-3 gap-2.5 pointer-events-auto"
              onClick={(e) => e.stopPropagation()}
            >
              {subtitleState.suggestions.slice(0, 3).map((reply, index) => {
                const isSpeakingThis = speakingReplyId === reply.id;
                return (
                  <button
                    key={reply.id}
                    type="button"
                    onClick={() => onSpeakReply(reply)}
                    className={`text-left px-3.5 py-2.5 rounded-xl border transition-colors cursor-pointer ${
                      isSpeakingThis
                        ? 'bg-amber-500/15 border-amber-400/70'
                        : 'bg-black/90 border-zinc-800/90 hover:border-zinc-600'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-sm font-semibold text-white leading-snug">
                        {reply.polish}
                      </span>
                      <span className="text-[11px] font-mono-tabular text-zinc-500 shrink-0 mt-0.5">
                        {index + 1}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-400 mt-1 leading-snug">{reply.english}</p>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Auto-Hiding Quick Action Bar for Mirrored Phone-to-Xreal Ergonomics */}
      <div
        className={`fixed bottom-4 inset-x-0 z-30 flex items-center justify-center px-4 transition-opacity duration-200 ${
          controlsVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
        }`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-[#0D0F12]/95 border border-zinc-800">
          <button
            type="button"
            onClick={() => {
              if (subtitleState.isListening && subtitleState.activeDirection === 'pl-to-en') {
                onToggleListen();
              } else {
                onSwitchDirection('pl-to-en');
                if (!subtitleState.isListening) onToggleListen();
              }
            }}
            className={`min-h-[44px] px-4 rounded-xl text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subtitleState.isListening && subtitleState.activeDirection === 'pl-to-en'
                ? 'bg-teal-500/20 text-teal-200 border border-teal-400/50'
                : 'text-zinc-300 hover:bg-zinc-900'
            }`}
          >
            <Ear className="w-4 h-4" />
            <span>
              {subtitleState.isListening && subtitleState.activeDirection === 'pl-to-en'
                ? 'Listening Polish'
                : 'Listen Polish'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (subtitleState.isListening && subtitleState.activeDirection === 'en-to-pl') {
                onToggleListen();
              } else {
                onSwitchDirection('en-to-pl');
                if (!subtitleState.isListening) onToggleListen();
              }
            }}
            className={`min-h-[44px] px-4 rounded-xl text-sm font-medium inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              subtitleState.isListening && subtitleState.activeDirection === 'en-to-pl'
                ? 'bg-amber-500 text-black font-semibold'
                : 'text-zinc-200 hover:bg-zinc-900'
            }`}
          >
            <Mic className="w-4 h-4" />
            <span>
              {subtitleState.isListening && subtitleState.activeDirection === 'en-to-pl'
                ? 'Speaking EN → PL'
                : 'Speak English'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
