import React, { useState, useMemo, useEffect } from 'react';
import type { DongDuKanjiCategory, DongDuKanjiItem } from '../../types/kanji';
import { filterKanjiItems } from '../../data/kanjiData';
import { soundFx } from '../../utils/audio';

interface KanjiListProps {
  items: DongDuKanjiItem[];
  categories: DongDuKanjiCategory[];
  onPracticeSingleCategory?: () => void;
}

export const KanjiList: React.FC<KanjiListProps> = ({
  items,
  categories,
  onPracticeSingleCategory,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [radicalFilter, setRadicalFilter] = useState<'all' | 'kanji' | 'radical'>('all');
  const [selectedItem, setSelectedItem] = useState<DongDuKanjiItem | null>(null);

  const categoryMap = useMemo(() => {
    const map = new Map<string, DongDuKanjiCategory>();
    for (const c of categories) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  const filteredItems = useMemo(
    () => filterKanjiItems(items, searchQuery, radicalFilter),
    [items, searchQuery, radicalFilter]
  );

  const kanjiCount = useMemo(() => items.filter((i) => !i.is_radical).length, [items]);
  const radicalCount = useMemo(() => items.filter((i) => i.is_radical).length, [items]);

  // Close modal with Escape
  useEffect(() => {
    if (!selectedItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedItem(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedItem]);

  return (
    <div className="kanji-list-container">
      {/* Toolbar */}
      <div className="kanji-list-toolbar">
        <div className="kanji-search-wrapper">
          <span className="kanji-search-icon" aria-hidden="true">🔍</span>
          <input
            type="text"
            className="kanji-search-input"
            placeholder="Search Kanji, Hán-Việt, meaning, On/Kun..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="kanji-search-clear"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
            >
              ✕
            </button>
          )}
        </div>

        <div className="kanji-filter-pills" role="group" aria-label="Filter by entry type">
          <button
            type="button"
            className={`toggle-pill ${radicalFilter === 'all' ? 'active' : ''}`}
            onClick={() => setRadicalFilter('all')}
          >
            All ({items.length})
          </button>
          <button
            type="button"
            className={`toggle-pill ${radicalFilter === 'kanji' ? 'active' : ''}`}
            onClick={() => setRadicalFilter('kanji')}
          >
            Kanji ({kanjiCount})
          </button>
          {radicalCount > 0 && (
            <button
              type="button"
              className={`toggle-pill ${radicalFilter === 'radical' ? 'active' : ''}`}
              onClick={() => setRadicalFilter('radical')}
            >
              Radicals ({radicalCount})
            </button>
          )}
        </div>

        {onPracticeSingleCategory && (
          <button
            type="button"
            className="zen-btn-primary kanji-start-practice-btn"
            onClick={onPracticeSingleCategory}
          >
            🃏 Practice Flashcards
          </button>
        )}
      </div>

      {/* Results count */}
      <div className="kanji-list-summary">
        Showing <strong>{filteredItems.length}</strong> of {items.length} entries
      </div>

      {/* Tile Grid */}
      {filteredItems.length === 0 ? (
        <div className="vocab-empty-state">
          <p>No Kanji match &ldquo;{searchQuery}&rdquo;.</p>
        </div>
      ) : (
        <div className="kanji-tile-grid">
          {filteredItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`kanji-tile ${item.is_radical ? 'is-radical' : ''}`}
              onClick={() => setSelectedItem(item)}
            >
              {item.is_radical && <span className="tile-radical-dot">Bộ</span>}
              <span className="kanji-tile-char">{item.kanji}</span>
              <span className="kanji-tile-hv">{item.han_viet}</span>
              <span className="kanji-tile-vi">
                {item.vietnamese || (item.is_radical ? 'Bộ thủ' : item.english)}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      {selectedItem && (
        <div
          className="kanji-modal-overlay"
          onClick={() => setSelectedItem(null)}
          role="presentation"
        >
          <div
            className="kanji-detail-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`Details for ${selectedItem.kanji}`}
          >
            <div className="kanji-modal-header">
              <div className="kanji-card-badges">
                <span className="card-category-badge">
                  {categoryMap.get(selectedItem.category)?.name_vi || selectedItem.category}
                </span>
                {selectedItem.is_radical && (
                  <span className="kanji-radical-badge">Bộ thủ</span>
                )}
                <span className="kanji-position-tag">
                  Hàng {selectedItem.row} &bull; Cột {selectedItem.col}
                </span>
              </div>
              <button
                type="button"
                className="kanji-modal-close"
                onClick={() => setSelectedItem(null)}
                aria-label="Close detail modal"
              >
                ✕
              </button>
            </div>

            <div className="kanji-modal-hero">
              <div className="kanji-glyph-box compact">
                <span className="kanji-glyph-char">{selectedItem.kanji}</span>
              </div>
              <div className="kanji-modal-meta">
                <div className="kanji-hanviet-answer">
                  <span className="answer-label">Hán-Việt</span>
                  <span className="answer-value">{selectedItem.han_viet}</span>
                </div>
                {selectedItem.vietnamese && (
                  <div className="meaning-vi">{selectedItem.vietnamese}</div>
                )}
                {selectedItem.english && (
                  <div className="meaning-en">{selectedItem.english}</div>
                )}
              </div>
            </div>

            {(selectedItem.onyomi.length > 0 || selectedItem.kunyomi.length > 0) && (
              <div className="kanji-readings-grid">
                {selectedItem.onyomi.length > 0 && (
                  <div className="kanji-reading-group">
                    <span className="reading-type-label onyomi">音読み (On)</span>
                    <div className="reading-chips">
                      {selectedItem.onyomi.map((r, i) => (
                        <button
                          key={`${r}-${i}`}
                          type="button"
                          className="reading-chip on"
                          onClick={() => soundFx.speakJapanese(r)}
                          title={`Play ${r}`}
                        >
                          <span className="reading-kana">{r}</span>
                          {selectedItem.onyomi_romaji[i] && (
                            <span className="reading-romaji">{selectedItem.onyomi_romaji[i]}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedItem.kunyomi.length > 0 && (
                  <div className="kanji-reading-group">
                    <span className="reading-type-label kunyomi">訓読み (Kun)</span>
                    <div className="reading-chips">
                      {selectedItem.kunyomi.map((r, i) => (
                        <button
                          key={`${r}-${i}`}
                          type="button"
                          className="reading-chip kun"
                          onClick={() => soundFx.speakJapanese(r.replace(/\./g, ''))}
                          title={`Play ${r.replace(/\./g, '')}`}
                        >
                          <span className="reading-kana">{r}</span>
                          {selectedItem.kunyomi_romaji[i] && (
                            <span className="reading-romaji">{selectedItem.kunyomi_romaji[i]}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {selectedItem.examples.length > 0 && (
              <div className="kanji-examples-section">
                <div className="examples-title">Ví dụ từ vựng</div>
                <ul className="kanji-examples-list">
                  {selectedItem.examples.map((ex, i) => (
                    <li key={`${ex.word}-${i}`} className="kanji-example-item">
                      <div className="example-left">
                        <span className="example-word">{ex.word}</span>
                        <span className="example-reading">{ex.reading}</span>
                        {ex.romaji && <span className="example-romaji">({ex.romaji})</span>}
                      </div>
                      <div className="example-right">
                        <span className="example-vi">{ex.vietnamese}</span>
                        {typeof ex.lesson === 'number' && (
                          <span className="example-lesson-badge">Bài {ex.lesson}</span>
                        )}
                        <button
                          type="button"
                          className="example-audio-btn"
                          onClick={() => soundFx.speakJapanese(ex.reading || ex.word)}
                          title={`Play ${ex.word}`}
                          aria-label={`Play pronunciation of ${ex.word}`}
                        >
                          🔊
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
