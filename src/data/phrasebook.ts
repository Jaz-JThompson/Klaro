import { PhraseItem } from '../types/interpreter';

export const POLISH_PHRASEBOOK: PhraseItem[] = [
  {
    id: 'ess-1',
    category: 'Clarify',
    polish: 'Przepraszam, czy może pan mówić trochę wolniej?',
    english: 'Excuse me, could you speak a little more slowly?',
    phonetic: 'psheh-PRA-sham, chi MO-zheh pan MOO-veech TRO-heh VOL-nyey',
  },
  {
    id: 'ess-2',
    category: 'Clarify',
    polish: 'Używam tłumacza na okularach, chwilkę proszę.',
    english: 'I am using a translator on my glasses, one moment please.',
    phonetic: 'oo-ZHI-vam twoo-MA-cha na o-koo-LA-rah, HVEEL-keh PRO-sheh',
  },
  {
    id: 'ess-3',
    category: 'Clarify',
    polish: 'Czy może pani to powtórzyć?',
    english: 'Could you repeat that, please? (to a woman)',
    phonetic: 'chi MO-zheh PA-nee to pov-TOO-zhich',
  },
  {
    id: 'ess-4',
    category: 'Essentials',
    polish: 'Dzień dobry, bardzo dziękuję za pomoc.',
    english: 'Good day, thank you very much for your help.',
    phonetic: 'jen DOB-ri, BAR-dzo jen-KOO-yeh za PO-mots',
  },
  {
    id: 'ess-5',
    category: 'Essentials',
    polish: 'Rozumiem, wszystko jasne.',
    english: 'I understand, everything is clear.',
    phonetic: 'ro-ZOO-myem, FSHIST-ko YAS-neh',
  },
  {
    id: 'ess-6',
    category: 'Essentials',
    polish: 'Przepraszam, nie mówię dobrze po polsku.',
    english: 'Sorry, I do not speak Polish well.',
    phonetic: 'psheh-PRA-sham, nyeh MOO-vyeh DOB-zheh po POL-skoo',
  },
  {
    id: 'din-1',
    category: 'Dining',
    polish: 'Poproszę rachunek, zapłacę kartą.',
    english: 'The check please, I will pay by card.',
    phonetic: 'po-PRO-sheh ra-HOO-nek, za-PWA-tseh KAR-tow',
  },
  {
    id: 'din-2',
    category: 'Dining',
    polish: 'Czy mogę prosić o stolik dla dwóch osób?',
    english: 'May I ask for a table for two?',
    phonetic: 'chi MO-geh PRO-sheech o STO-leek dla dvooh O-soop',
  },
  {
    id: 'din-3',
    category: 'Dining',
    polish: 'Co pan dzisiaj poleca z menu?',
    english: 'What do you recommend from the menu today?',
    phonetic: 'tso pan JEE-shai po-LEH-tsa z MEH-noo',
  },
  {
    id: 'trn-1',
    category: 'Transit',
    polish: 'Przepraszam, z którego peronu odjeżdża pociąg?',
    english: 'Excuse me, which platform does the train leave from?',
    phonetic: 'psheh-PRA-sham, z ktoo-REH-go peh-RO-noo od-YEZH-dja PO-chong',
  },
  {
    id: 'trn-2',
    category: 'Transit',
    polish: 'Gdzie mogę kupić bilet na tramwaj?',
    english: 'Where can I buy a tram ticket?',
    phonetic: 'gjeh MO-geh KOO-peech BEE-let na TRAM-vai',
  },
  {
    id: 'soc-1',
    category: 'Social',
    polish: 'Miło mi cię poznać, jestem tu pierwszy raz.',
    english: 'Nice to meet you, it is my first time here.',
    phonetic: 'MEE-wo mee cheh POZ-nach, YES-tem too PYER-fshi raz',
  },
  {
    id: 'soc-2',
    category: 'Social',
    polish: 'Brzmi świetnie, bardzo chętnie!',
    english: 'Sounds great, I would love to!',
    phonetic: 'bzhmee SHFYET-nyeh, BAR-dzo HENT-nyeh',
  },
];

export const QUICK_POLISH_SAMPLES = [
  {
    label: 'Cafe greeting',
    polish: 'Dzień dobry! Czy podać coś do picia na początek, czy od razu zamawiamy jedzenie?',
  },
  {
    label: 'Train station',
    polish: 'Przepraszam, ten pociąg do Krakowa ma dziesięć minut opóźnienia i odjedzie z peronu trzeciego.',
  },
  {
    label: 'Casual chat',
    polish: 'Jak ci się podoba Warszawa? Masz jakieś plany na dzisiejszy wieczór?',
  },
];
