import React from 'react';
import { Loader2, RefreshCw, Square, Volume2 } from 'lucide-react';
import { SuggestedReply } from '../types/interpreter';

interface SuggestionsPanelProps {
  suggestions: SuggestedReply[];
  isLoading: boolean;
  speakingReplyId: string | null;
  showPhonetics: boolean;
  onSpeakReply: (reply: SuggestedReply) => void;
  onStopAudio: () => void;
  onRefresh: () => void;
}

export const SuggestionsPanel: React.FC<SuggestionsPanelProps> = ({
  suggestions,
  isLoading,
  speakingReplyId,
  showPhonetics,
  onSpeakReply,
  onStopAudio,
  onRefresh,
}) => {
  return (
    <section className="rounded-2xl bg-[#121418] border border-zinc-800/80 p-5 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold text-zinc-100">
            Suggested Polish Replies
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Tap any reply to speak it aloud in Polish automatically
          </p>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          aria-label="Refresh reply suggestions"
          className="min-h-[40px] min-w-[40px] px-3 rounded-xl border border-zinc-800 text-zinc-300 hover:text-white hover:border-zinc-700 inline-flex items-center justify-center gap-1.5 text-xs font-medium transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Refresh</span>
        </button>
      </div>

      {isLoading ? (
        <div className="py-8 flex flex-col items-center justify-center gap-2 text-zinc-400 text-sm">
          <Loader2 className="w-5 h-5 animate-spin text-amber-400" />
          <span>Drafting natural Polish replies…</span>
        </div>
      ) : (
        <div className="divide-y divide-zinc-800/70">
          {suggestions.map((reply, index) => {
            const isSpeakingThis = speakingReplyId === reply.id;
            return (
              <div
                key={reply.id}
                className="py-3.5 first:pt-1 last:pb-1 flex items-start justify-between gap-4"
              >
                <button
                  type="button"
                  onClick={() => (isSpeakingThis ? onStopAudio() : onSpeakReply(reply))}
                  className="flex-1 text-left group cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400/70 rounded-xl -m-1.5 p-1.5 transition-colors hover:bg-zinc-900/60"
                >
                  <div className="flex items-center gap-2 text-xs text-zinc-500 mb-1">
                    <span className="font-mono-tabular text-zinc-400">0{index + 1}</span>
                    <span aria-hidden="true">·</span>
                    <span>{reply.tone}</span>
                  </div>

                  <p className="font-display text-base font-semibold text-zinc-50 group-hover:text-amber-200 transition-colors leading-snug">
                    {reply.polish}
                  </p>

                  <p className="text-sm text-zinc-400 mt-1 leading-snug">{reply.english}</p>

                  {showPhonetics && reply.phonetic && (
                    <p className="text-xs text-zinc-500 mt-1.5 font-mono-tabular leading-relaxed">
                      {reply.phonetic}
                    </p>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => (isSpeakingThis ? onStopAudio() : onSpeakReply(reply))}
                  aria-label={isSpeakingThis ? 'Stop speaking' : `Speak ${reply.polish} aloud`}
                  className={`min-h-[44px] min-w-[44px] px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors shrink-0 self-center cursor-pointer ${
                    isSpeakingThis
                      ? 'bg-amber-500 text-black'
                      : 'bg-zinc-900 border border-zinc-800 text-amber-300 hover:bg-amber-500/15 hover:border-amber-500/40'
                  }`}
                >
                  {isSpeakingThis ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span className="hidden sm:inline">Stop</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4" />
                      <span className="hidden sm:inline">Speak</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
