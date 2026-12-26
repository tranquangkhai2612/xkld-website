import type { DongDuKanjiDeck, DongDuKanjiItem } from '../types/kanji';

const kanjiModules = import.meta.glob<DongDuKanjiDeck>(
  '../assets/dongdu/kanji/*.json',
  { eager: true, import: 'default' }
);

export const DONGDU_KANJI_DECKS: DongDuKanjiDeck[] = Object.values(kanjiModules).sort(
  (a, b) => a.metadata.title.localeCompare(b.metadata.title)
);

export function stripVietnameseDiacritics(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D');
}

export function normalizeHanViet(input: string): string {
  return input.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function getKanjiItemsForCategory(
  deck: DongDuKanjiDeck,
  categoryId: string,
  includeRadicals: boolean
): DongDuKanjiItem[] {
  const filteredByRadical = includeRadicals
    ? deck.vocabulary
    : deck.vocabulary.filter((item) => !item.is_radical);

  if (categoryId === 'all') {
    const seen = new Set<string>();
    const unique: DongDuKanjiItem[] = [];
    for (const item of filteredByRadical) {
      if (!seen.has(item.kanji)) {
        seen.add(item.kanji);
        unique.push(item);
      }
    }
    return unique;
  }

  return filteredByRadical.filter((item) => item.category === categoryId);
}

export function checkHanVietMatch(
  userInput: string,
  item: DongDuKanjiItem,
  strictAccents: boolean
): boolean {
  const normalizedInput = normalizeHanViet(userInput);
  if (!normalizedInput) return false;

  const baseAccepted = item.han_viet
    .split(/[/,]/)
    .map(normalizeHanViet)
    .filter(Boolean);

  const accepted = [...baseAccepted];
  if (item.is_radical) {
    for (const entry of baseAccepted) {
      if (entry.startsWith('bộ ')) {
        const stripped = entry.slice(3).trim();
        if (stripped && !accepted.includes(stripped)) {
          accepted.push(stripped);
        }
      }
    }
  }

  if (strictAccents) {
    return accepted.includes(normalizedInput);
  }

  const inputStripped = stripVietnameseDiacritics(normalizedInput);
  const inputHasDiacritics = inputStripped !== normalizedInput;

  if (inputHasDiacritics) {
    return accepted.includes(normalizedInput);
  }

  return accepted.some((ans) => stripVietnameseDiacritics(ans) === inputStripped);
}

export function filterKanjiItems(
  items: DongDuKanjiItem[],
  searchQuery: string,
  radicalFilter: 'all' | 'kanji' | 'radical'
): DongDuKanjiItem[] {
  let list = items;

  if (radicalFilter === 'kanji') {
    list = list.filter((item) => !item.is_radical);
  } else if (radicalFilter === 'radical') {
    list = list.filter((item) => item.is_radical);
  }

  const rawQuery = searchQuery.trim();
  if (!rawQuery) return list;

  const qNorm = normalizeHanViet(rawQuery);
  const qStripped = stripVietnameseDiacritics(qNorm);

  return list.filter((item) => {
    if (item.kanji.includes(rawQuery)) return true;

    const hvNorm = normalizeHanViet(item.han_viet);
    if (hvNorm.includes(qNorm) || stripVietnameseDiacritics(hvNorm).includes(qStripped)) {
      return true;
    }

    if (item.vietnamese) {
      const viNorm = normalizeHanViet(item.vietnamese);
      if (viNorm.includes(qNorm) || stripVietnameseDiacritics(viNorm).includes(qStripped)) {
        return true;
      }
    }

    if (item.english && item.english.toLowerCase().includes(qNorm)) {
      return true;
    }

    if (item.onyomi.some((r) => r.includes(rawQuery))) return true;
    if (item.kunyomi.some((r) => r.includes(rawQuery) || r.replace(/\./g, '').includes(rawQuery))) {
      return true;
    }
    if (item.onyomi_romaji.some((r) => r.toLowerCase().includes(qNorm))) return true;
    if (item.kunyomi_romaji.some((r) => r.toLowerCase().includes(qNorm))) return true;

    return false;
  });
}
