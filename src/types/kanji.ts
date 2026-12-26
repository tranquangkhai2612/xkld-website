export interface KanjiExample {
  word: string;
  reading: string;
  romaji: string;
  vietnamese: string;
  lesson?: number;
  english?: string;
}

export interface DongDuKanjiItem {
  id: string;
  category: string;
  kanji: string;
  han_viet: string;
  vietnamese: string;
  part_of_speech: string;
  is_radical: boolean;
  row: number;
  col: number;
  onyomi: string[];
  kunyomi: string[];
  onyomi_romaji: string[];
  kunyomi_romaji: string[];
  english: string;
  examples: KanjiExample[];
}

export interface DongDuKanjiCategory {
  id: string;
  name_vi: string;
  name_ja: string;
}

export interface DongDuKanjiDeckMetadata {
  title: string;
  source: string;
  level: string;
  description: string;
  language_pairs: string[];
  schema_version: string;
  total_entries: number;
  kanji_entries: number;
  radical_entries: number;
}

export interface DongDuKanjiDeck {
  metadata: DongDuKanjiDeckMetadata;
  categories: DongDuKanjiCategory[];
  vocabulary: DongDuKanjiItem[];
}

export type KanjiStudyMode = 'flashcard' | 'list';
