import React, { useMemo, useState } from 'react';
import { Search, Square, Volume2 } from 'lucide-react';
import { POLISH_PHRASEBOOK } from '../data/phrasebook';
import { PhraseItem } from '../types/interpreter';

interface PhrasebookViewProps {
  speakingReplyId: string | null;
  showPhonetics: boolean;
  onSpeakPhrase: (phrase: PhraseItem) => void;
  onStopAudio: () => void;
}

const CATEGORIES: Array<'All' | PhraseItem['category']> = [
  'All',
  'Clarify',
  'Essentials',
  'Dining',
  'Transit',
  'Social',
];

export const PhrasebookView: React.FC<PhrasebookViewProps> = ({
  speakingReplyId,
  showPhonetics,
  onSpeakPhrase,
  onStopAudio,
}) => {
  const [category, setCategory] = useState<'All' | PhraseItem['category']>('All');
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return POLISH_PHRASEBOOK.filter((item) => {
      if (category !== 'All' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.polish.toLowerCase().includes(q) ||
        item.english.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q)
      );
    });
  }, [category, query]);

  return (
    <div className="max-w-5xl mx-auto w-full space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold text-zinc-50 tracking-tight">
            Polish Phrasebook
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Tap any phrase to read it aloud in Polish and display it on your Xreal glasses.
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search English or Polish…"
            className="w-full min-h-[44px] pl-10 pr-4 rounded-xl bg-[#121418] border border-zinc-800 text-sm text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400/60"
          />
        </div>
      </div>

      {/* Interactive Category Segmented Filter */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategory(cat)}
            className={`min-h-[40px] px-4 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              category === cat
                ? 'bg-zinc-100 text-zinc-950'
                : 'bg-[#121418] border border-zinc-800/80 text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Phrase Rows */}
      <div className="rounded-2xl bg-[#121418] border border-zinc-800/80 divide-y divide-zinc-800/70">
        {filtered.length === 0 ? (
          <div className="py-12 px-6 text-center text-sm text-zinc-400">
            No phrases matched &ldquo;{query}&rdquo;. Try another keyword or switch back to Live to speak freely.
          </div>
        ) : (
          filtered.map((item) => {
            const isSpeaking = speakingReplyId === item.id;
            return (
              <div
                key={item.id}
                className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-zinc-900/50 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => (isSpeaking ? onStopAudio() : onSpeakPhrase(item))}
                  className="flex-1 text-left cursor-pointer focus-visible:outline-none"
                >
                  <div className="text-xs text-zinc-500 mb-0.5">{item.category}</div>
                  <p className="font-display text-base font-semibold text-zinc-50 leading-snug">
                    {item.polish}
                  </p>
                  <p className="text-sm text-zinc-400 mt-0.5">{item.english}</p>
                  {showPhonetics && (
                    <p className="text-xs text-zinc-500 font-mono-tabular mt-1">{item.phonetic}</p>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => (isSpeaking ? onStopAudio() : onSpeakPhrase(item))}
                  className={`min-h-[44px] min-w-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-2 transition-colors shrink-0 cursor-pointer ${
                    isSpeaking
                      ? 'bg-amber-500 text-black'
                      : 'bg-zinc-900 border border-zinc-800 text-amber-300 hover:bg-amber-500/15 hover:border-amber-500/40'
                  }`}
                >
                  {isSpeaking ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-current" />
                      <span>Stop</span>
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-4 h-4" />
                      <span>Speak</span>
                    </>
                  )}
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
