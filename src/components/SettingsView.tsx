import React, { useState } from 'react';
import { Check, Copy, Glasses, RefreshCw, Trash2, Volume2 } from 'lucide-react';
import { HudPreferences, TonePreference, VoiceOption } from '../types/interpreter';

interface SettingsViewProps {
  prefs: HudPreferences;
  roomCode: string;
  peerCount: number;
  isSyncConnected: boolean;
  isSpeakingPolish: boolean;
  onUpdatePrefs: (patch: Partial<HudPreferences>) => void;
  onJoinRoom: (code: string) => void;
  onRegenerateRoom: () => void;
  onTestPolishVoice: () => void;
  onLaunchHud: () => void;
  onClearHistory: () => void;
}

const VOICES: Array<{ id: VoiceOption; label: string; note: string }> = [
  { id: 'Kore', label: 'Kore', note: 'Clear, calm' },
  { id: 'Puck', label: 'Puck', note: 'Warm, lively' },
  { id: 'Charon', label: 'Charon', note: 'Deep, steady' },
  { id: 'Fenrir', label: 'Fenrir', note: 'Direct, crisp' },
  { id: 'Zephyr', label: 'Zephyr', note: 'Soft, natural' },
];

const TONES: Array<{ id: TonePreference; label: string }> = [
  { id: 'natural', label: 'Natural' },
  { id: 'polite', label: 'Polite (Pan/Pani)' },
  { id: 'casual', label: 'Casual (Ty)' },
];

export const SettingsView: React.FC<SettingsViewProps> = ({
  prefs,
  roomCode,
  peerCount,
  isSyncConnected,
  isSpeakingPolish,
  onUpdatePrefs,
  onJoinRoom,
  onRegenerateRoom,
  onTestPolishVoice,
  onLaunchHud,
  onClearHistory,
}) => {
  const [joinInput, setJoinInput] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const hudShareUrl = `${window.location.origin}/?mode=hud&room=${roomCode}`;

  const handleCopyHudLink = async () => {
    try {
      await navigator.clipboard.writeText(hudShareUrl);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      // Clipboard may be restricted
    }
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (joinInput.trim().length >= 4) {
      onJoinRoom(joinInput.trim());
      setJoinInput('');
    }
  };

  return (
    <div className="max-w-5xl mx-auto w-full space-y-6">
      <div>
        <h1 className="font-display text-2xl font-bold text-zinc-50 tracking-tight">
          Xreal Air Pro &amp; Audio Settings
        </h1>
        <p className="text-sm text-zinc-400 mt-1">
          Calibrate optical subtitle position, Polish speech readout, and dual-screen phone pairing.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Voice & Automatic Readout Settings */}
        <section className="rounded-2xl bg-[#121418] border border-zinc-800/80 p-6 space-y-5">
          <div>
            <h2 className="font-display text-base font-semibold text-zinc-100">
              Voice &amp; Automatic Readout
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Control how your spoken English is automatically read aloud in Polish.
            </p>
          </div>

          <div className="space-y-3 divide-y divide-zinc-800/70">
            <label className="flex items-start justify-between gap-4 pt-1 cursor-pointer">
              <div>
                <span className="text-sm font-medium text-zinc-100 block">
                  Auto-read my English aloud in Polish
                </span>
                <span className="text-xs text-zinc-400 block mt-0.5">
                  Automatically voices Polish translations through your phone speaker whenever you speak or send English.
                </span>
              </div>
              <input
                type="checkbox"
                checked={prefs.autoReadEnglishAsPolish}
                onChange={(e) => onUpdatePrefs({ autoReadEnglishAsPolish: e.target.checked })}
                className="accent-amber-400 w-5 h-5 mt-0.5 shrink-0"
              />
            </label>

            <label className="flex items-start justify-between gap-4 pt-3.5 cursor-pointer">
              <div>
                <span className="text-sm font-medium text-zinc-100 block">
                  Also whisper incoming English audio
                </span>
                <span className="text-xs text-zinc-400 block mt-0.5">
                  Keep off to read silent English subtitles on your Xreal glasses while listening to the real speaker.
                </span>
              </div>
              <input
                type="checkbox"
                checked={prefs.playEnglishWhisperAudio}
                onChange={(e) => onUpdatePrefs({ playEnglishWhisperAudio: e.target.checked })}
                className="accent-amber-400 w-5 h-5 mt-0.5 shrink-0"
              />
            </label>
          </div>

          <div className="space-y-2 pt-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-zinc-300">Polish speaker voice</span>
              <button
                type="button"
                onClick={onTestPolishVoice}
                disabled={isSpeakingPolish}
                className="text-xs text-amber-300 hover:text-amber-200 inline-flex items-center gap-1.5 font-medium cursor-pointer disabled:opacity-50"
              >
                <Volume2 className="w-3.5 h-3.5" />
                <span>{isSpeakingPolish ? 'Playing…' : 'Test Polish voice'}</span>
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {VOICES.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => onUpdatePrefs({ voice: v.id })}
                  className={`min-h-[44px] px-3 py-2 rounded-xl border text-left transition-colors cursor-pointer ${
                    prefs.voice === v.id
                      ? 'bg-amber-500/15 border-amber-400/70 text-zinc-50'
                      : 'bg-zinc-950/60 border-zinc-800 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <div className="text-xs font-semibold">{v.label}</div>
                  <div className="text-[11px] text-zinc-500">{v.note}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <span className="text-xs font-medium text-zinc-300 block">
              Suggested reply formality
            </span>
            <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl bg-zinc-950 border border-zinc-800">
              {TONES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onUpdatePrefs({ tonePreference: t.id })}
                  className={`min-h-[40px] px-2 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap truncate ${
                    prefs.tonePreference === t.id
                      ? 'bg-zinc-800 text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs text-zinc-400">
              <span>Polish speaking speed</span>
              <span className="font-mono-tabular text-zinc-200">
                {prefs.speechRate.toFixed(2)}x
              </span>
            </div>
            <input
              type="range"
              min={0.85}
              max={1.15}
              step={0.05}
              value={prefs.speechRate}
              onChange={(e) => onUpdatePrefs({ speechRate: Number(e.target.value) })}
              className="w-full accent-amber-400"
            />
          </div>
        </section>

        {/* Xreal Optical HUD Calibration & Dual-Screen Pairing */}
        <div className="space-y-6">
          <section className="rounded-2xl bg-[#121418] border border-zinc-800/80 p-6 space-y-5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-semibold text-zinc-100">
                  Xreal Air Pro Optical HUD
                </h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Pure #000000 black stays optically transparent on Birdbath OLED prisms.
                </p>
              </div>
              <button
                type="button"
                onClick={onLaunchHud}
                className="min-h-[40px] px-3.5 rounded-xl bg-zinc-100 text-zinc-950 hover:bg-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Glasses className="w-4 h-4" />
                <span>Open HUD</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs text-zinc-400">
                  <span>Subtitle height</span>
                  <span className="font-mono-tabular text-zinc-200">
                    {prefs.verticalPosition}% from bottom
                  </span>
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
                  <span>Lens brightness</span>
                  <span className="font-mono-tabular text-zinc-200">
                    {Math.round(prefs.brightness * 100)}%
                  </span>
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
            </div>

            <div className="space-y-2.5 pt-2 border-t border-zinc-800/70 text-sm">
              <label className="flex items-center justify-between text-zinc-200 cursor-pointer py-1">
                <span>Show Polish original beneath English subtitles</span>
                <input
                  type="checkbox"
                  checked={prefs.showOriginalPolish}
                  onChange={(e) => onUpdatePrefs({ showOriginalPolish: e.target.checked })}
                  className="accent-amber-400 w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between text-zinc-200 cursor-pointer py-1">
                <span>Show suggested Polish replies on HUD</span>
                <input
                  type="checkbox"
                  checked={prefs.showSuggestionsInHud}
                  onChange={(e) => onUpdatePrefs({ showSuggestionsInHud: e.target.checked })}
                  className="accent-amber-400 w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between text-zinc-200 cursor-pointer py-1">
                <span>Show English phonetic pronunciation hints</span>
                <input
                  type="checkbox"
                  checked={prefs.showPhonetics}
                  onChange={(e) => onUpdatePrefs({ showPhonetics: e.target.checked })}
                  className="accent-amber-400 w-4 h-4"
                />
              </label>
              <label className="flex items-center justify-between text-zinc-200 cursor-pointer py-1">
                <span>Mirror HUD horizontally (reflection rigs)</span>
                <input
                  type="checkbox"
                  checked={prefs.mirrorHorizontal}
                  onChange={(e) => onUpdatePrefs({ mirrorHorizontal: e.target.checked })}
                  className="accent-amber-400 w-4 h-4"
                />
              </label>
            </div>
          </section>

          {/* Dual-Display Phone <-> Glasses Pairing */}
          <section className="rounded-2xl bg-[#121418] border border-zinc-800/80 p-6 space-y-4">
            <div>
              <h2 className="font-display text-base font-semibold text-zinc-100">
                Dual-Display Sync (Samsung DeX / Second Screen)
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Open the HUD link on your Xreal external display while keeping controls on your phone.
              </p>
            </div>

            <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-zinc-950 border border-zinc-800">
              <div>
                <div className="text-xs text-zinc-500">Sync room code</div>
                <div className="font-mono-tabular text-xl font-semibold tracking-widest text-zinc-100 mt-0.5">
                  {roomCode}
                </div>
                <div className="text-xs text-zinc-400 mt-0.5">
                  {isSyncConnected
                    ? peerCount > 1
                      ? `${peerCount} displays synced live`
                      : 'Ready for glasses display'
                    : 'Reconnecting sync…'}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyHudLink}
                  className="min-h-[44px] px-3.5 rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-200 hover:text-white text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {copiedLink ? <Check className="w-4 h-4 text-teal-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedLink ? 'Copied' : 'Copy HUD Link'}</span>
                </button>
                <button
                  type="button"
                  onClick={onRegenerateRoom}
                  aria-label="New room code"
                  className="min-h-[44px] min-w-[44px] rounded-xl bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-white inline-flex items-center justify-center cursor-pointer"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form onSubmit={handleJoinSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={joinInput}
                onChange={(e) => setJoinInput(e.target.value.toUpperCase())}
                maxLength={6}
                placeholder="Enter room code to join…"
                className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-zinc-950 border border-zinc-800 text-sm font-mono-tabular text-zinc-100 placeholder:text-zinc-500 uppercase focus:outline-none focus:border-amber-400/60"
              />
              <button
                type="submit"
                disabled={joinInput.trim().length < 4}
                className="min-h-[44px] px-4 rounded-xl bg-zinc-800 text-zinc-100 hover:bg-zinc-700 disabled:opacity-40 text-sm font-medium cursor-pointer whitespace-nowrap shrink-0"
              >
                Join Room
              </button>
            </form>

            <div className="pt-3 border-t border-zinc-800/70 flex items-center justify-between">
              <span className="text-xs text-zinc-400">Clear saved conversation transcript</span>
              <button
                type="button"
                onClick={onClearHistory}
                className="min-h-[40px] px-3.5 rounded-xl border border-zinc-800 text-zinc-400 hover:text-red-300 hover:border-red-500/40 text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear History</span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
