import React, { useState, useMemo } from 'react';
import type { KanjiStudyMode } from '../../types/kanji';
import { DONGDU_KANJI_DECKS, getKanjiItemsForCategory } from '../../data/kanjiData';
import { KanjiFlashcardQuiz } from './KanjiFlashcardQuiz';
import { KanjiList } from './KanjiList';
import './dongdu.css';
import './kanji.css';

export const DongDuKanjiView: React.FC = () => {
  const [selectedDeckIndex, setSelectedDeckIndex] = useState(0);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [activeStudyMode, setActiveStudyMode] = useState<KanjiStudyMode>('flashcard');
  const [includeRadicals, setIncludeRadicals] = useState<boolean>(true);

  const currentDeck = DONGDU_KANJI_DECKS[selectedDeckIndex] || DONGDU_KANJI_DECKS[0];

  const uniqueAllCount = useMemo(() => {
    if (!currentDeck) return 0;
    return getKanjiItemsForCategory(currentDeck, 'all', includeRadicals).length;
  }, [currentDeck, includeRadicals]);

  const activeItems = useMemo(() => {
    if (!currentDeck) return [];
    return getKanjiItemsForCategory(currentDeck, selectedCategory, includeRadicals);
  }, [currentDeck, selectedCategory, includeRadicals]);

  if (!currentDeck) {
    return (
      <div className="vocab-empty-state">
        <p>No Kanji database files found in <code>src/assets/dongdu/kanji/</code>.</p>
      </div>
    );
  }

  return (
    <div className="dongdu-vocab-view dongdu-kanji-view">
      <div className="dongdu-vocab-layout">
        {/* Left Sidebar: Kanji Deck & Categories */}
        <aside className="dongdu-lessons-sidebar" aria-label="Kanji tables">
          {DONGDU_KANJI_DECKS.length > 1 && (
            <div className="kanji-deck-switcher">
              <label htmlFor="kanji-deck-select" className="filter-label">Book:</label>
              <select
                id="kanji-deck-select"
                className="filter-select"
                value={selectedDeckIndex}
                onChange={(e) => {
                  setSelectedDeckIndex(Number(e.target.value));
                  setSelectedCategory('all');
                }}
              >
                {DONGDU_KANJI_DECKS.map((deck, idx) => (
                  <option key={deck.metadata.title} value={idx}>
                    {deck.metadata.level} — {deck.metadata.title}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="lesson-cards-list" role="tablist" aria-label="Select Kanji table">
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === 'all'}
              className={`lesson-nav-card ${selectedCategory === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedCategory('all')}
            >
              <div className="lesson-card-top-row">
                <div className="lesson-badge-cluster">
                  <span className="lesson-tag-pill">All</span>
                  <span className="lesson-jp-badge">全漢字</span>
                </div>
                <span className="lesson-word-counter">{uniqueAllCount} chars</span>
              </div>
              <h4 className="lesson-card-heading">All Kanji (Unique)</h4>
            </button>

            {currentDeck.categories.map((cat) => {
              const isSelected = selectedCategory === cat.id;
              const catCount = getKanjiItemsForCategory(currentDeck, cat.id, includeRadicals).length;
              const shortLabel = cat.id === 'HT400_CB'
                ? 'Cơ bản'
                : cat.id.replace(/^HT400_/, 'Bảng ');

              return (
                <button
                  key={cat.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`lesson-nav-card ${isSelected ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(cat.id)}
                >
                  <div className="lesson-card-top-row">
                    <div className="lesson-badge-cluster">
                      <span className="lesson-tag-pill">{shortLabel}</span>
                      <span className="lesson-jp-badge">{cat.name_ja}</span>
                    </div>
                    <span className="lesson-word-counter">{catCount} chars</span>
                  </div>
                  <h4 className="lesson-card-heading">{cat.name_vi}</h4>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Main Panel */}
        <section className="dongdu-main-panel" aria-label="Kanji study content">
          <div className="vocab-subnav" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeStudyMode === 'flashcard'}
              className={`vocab-subnav-btn ${activeStudyMode === 'flashcard' ? 'active' : ''}`}
              onClick={() => setActiveStudyMode('flashcard')}
            >
              <span className="subnav-icon">🃏</span>
              <span className="subnav-text">Flashcard Typing</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeStudyMode === 'list'}
              className={`vocab-subnav-btn ${activeStudyMode === 'list' ? 'active' : ''}`}
              onClick={() => setActiveStudyMode('list')}
            >
              <span className="subnav-icon">📖</span>
              <span className="subnav-text">Kanji Reference</span>
            </button>
          </div>

          <div className="vocab-mode-body">
            {activeStudyMode === 'flashcard' && (
              <KanjiFlashcardQuiz
                key={`${selectedDeckIndex}-${selectedCategory}-${includeRadicals}`}
                items={activeItems}
                categories={currentDeck.categories}
                includeRadicals={includeRadicals}
                onToggleRadicals={() => setIncludeRadicals((prev) => !prev)}
              />
            )}

            {activeStudyMode === 'list' && (
              <KanjiList
                key={`${selectedDeckIndex}-${selectedCategory}`}
                items={activeItems}
                categories={currentDeck.categories}
                onPracticeSingleCategory={() => setActiveStudyMode('flashcard')}
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
