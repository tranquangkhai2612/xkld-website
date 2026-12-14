import type { DongDuLesson, DongDuVocabItem } from '../types/vocabulary';

const lessonModules = import.meta.glob<DongDuLesson>(
  '../assets/dongdu/dong-du-bai-*-vocabulary.json',
  { eager: true, import: 'default' }
);

// Auto-discovered lessons from the Dong Du curriculum, sorted by lesson number
export const DONGDU_LESSONS: DongDuLesson[] = Object.values(lessonModules).sort(
  (a, b) => a.metadata.lesson - b.metadata.lesson
);

export function getLesson(lessonNumber: number): DongDuLesson {
  const found = DONGDU_LESSONS.find((l) => l.metadata.lesson === lessonNumber);
  return found || DONGDU_LESSONS[0];
}

export function filterVocab(
  vocabList: DongDuVocabItem[],
  categoryId: string,
  searchQuery: string
): DongDuVocabItem[] {
  let list = vocabList;

  if (categoryId && categoryId !== 'all') {
    list = list.filter((item) => item.category === categoryId);
  }

  if (searchQuery.trim()) {
    const q = searchQuery.trim().toLowerCase();
    list = list.filter((item) => {
      return (
        item.vietnamese.toLowerCase().includes(q) ||
        (item.english && item.english.toLowerCase().includes(q)) ||
        item.kana.toLowerCase().includes(q) ||
        (item.kanji && item.kanji.toLowerCase().includes(q)) ||
        item.romaji.toLowerCase().includes(q) ||
        (item.han_viet && item.han_viet.toLowerCase().includes(q)) ||
        (item.notes && item.notes.toLowerCase().includes(q))
      );
    });
  }

  return list;
}
