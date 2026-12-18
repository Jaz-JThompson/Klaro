export type InterpreterDirection = 'pl-to-en' | 'en-to-pl';

export type ActiveView = 'live' | 'hud' | 'phrasebook' | 'settings';

export type VoiceOption = 'Kore' | 'Puck' | 'Charon' | 'Fenrir' | 'Zephyr';

export type TonePreference = 'natural' | 'polite' | 'casual';

export interface SuggestedReply {
  id: string;
  polish: string;
  english: string;
  phonetic?: string;
  tone: string;
}

export interface ConversationTurn {
  id: string;
  role: 'other' | 'me';
  polish: string;
  english: string;
  phonetic?: string;
  timestamp: number;
  spokenAloud?: boolean;
}

export interface LiveSubtitleState {
  activeDirection: InterpreterDirection;
  isListening: boolean;
  isSpeakingPolish: boolean;
  interimPolish: string;
  interimEnglish: string;
  latestEnglishSubtitle: string;
  latestPolishSubtitle: string;
  latestRole: 'other' | 'me';
  suggestions: SuggestedReply[];
  updatedAt: number;
}

export interface HudPreferences {
  fontSize: 'md' | 'lg' | 'xl';
  verticalPosition: number; // percentage from bottom: 8 to 55
  brightness: number; // 0.55 to 1.0
  showOriginalPolish: boolean;
  showSuggestionsInHud: boolean;
  showPhonetics: boolean;
  mirrorHorizontal: boolean;
  autoReadEnglishAsPolish: boolean;
  playEnglishWhisperAudio: boolean;
  voice: VoiceOption;
  tonePreference: TonePreference;
  speechRate: number; // 0.85 to 1.15
}

export interface PhraseItem {
  id: string;
  category: 'Essentials' | 'Dining' | 'Transit' | 'Social' | 'Clarify';
  polish: string;
  english: string;
  phonetic: string;
}
