import React, { useState, useEffect, useCallback } from 'react';
import type { DongDuVocabItem, DongDuCategory } from '../../types/vocabulary';
import { soundFx } from '../../utils/audio';

interface VocabFlashcardProps {
  vocabList: DongDuVocabItem[];
  categories: DongDuCategory[];
  selectedCategory: string;
  onSelectCategory: (catId: string) => void;
  hideCategoryFilter?: boolean;
}

function shuffleDeck(items: DongDuVocabItem[]): DongDuVocabItem[] {
  const array = [...items];
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

export const VocabFlashcard: React.FC<VocabFlashcardProps> = ({
  vocabList,
  categories,
  selectedCategory,
  onSelectCategory,
  hideCategoryFilter = false,
}) => {
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [showHanViet, setShowHanViet] = useState(true);
  const [showKana, setShowKana] = useState(true);
  const [autoSpeak, setAutoSpeak] = useState(true);

  // Flashcards are mixed/shuffled by default
  const [deck, setDeck] = useState<DongDuVocabItem[]>(() => {
    const initial = selectedCategory === 'all'
      ? vocabList
      : vocabList.filter((v) => v.category === selectedCategory);
    return shuffleDeck(initial.length > 0 ? initial : vocabList);
  });

  // Re-shuffle deck when selectedCategory or vocabList changes from parent
  useEffect(() => {
    const items = selectedCategory === 'all'
      ? vocabList
      : vocabList.filter((v) => v.category === selectedCategory);
    setDeck(shuffleDeck(items.length > 0 ? items : vocabList));
    setCurrentIndex(0);
    setIsFlipped(false);
  }, [vocabList, selectedCategory]);

  const handleSelectCategory = (catId: string) => {
    onSelectCategory(catId);
  };

  const safeIndex = currentIndex >= deck.length ? 0 : currentIndex;
  const currentItem = deck[safeIndex] || deck[0];

  const handleNext = useCallback(() => {
    if (deck.length === 0) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev + 1) % deck.length);
  }, [deck.length]);

  const handlePrev = useCallback(() => {
    if (deck.length === 0) return;
    setIsFlipped(false);
    setCurrentIndex((prev) => (prev - 1 + deck.length) % deck.length);
  }, [deck.length]);

  const handleFlip = useCallback(() => {
    setIsFlipped((prev) => !prev);
  }, []);

  const handleSpeak = useCallback((e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (!currentItem) return;
    const textToSpeak = currentItem.kana || currentItem.kanji || '';
    soundFx.speakJapaneseRepeated(textToSpeak, 3);
  }, [currentItem]);

  // Auto pronounce 3 times whenever jumping to a new card
  useEffect(() => {
    if (!currentItem || !autoSpeak) return;
    const textToSpeak = currentItem.kana || currentItem.kanji || '';
    soundFx.speakJapaneseRepeated(textToSpeak, 3);

    return () => {
      soundFx.cancelSpeech();
    };
  }, [currentItem, autoSpeak]);

  // Keyboard navigation
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't trigger if user is focused on an input/select
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes((e.target as HTMLElement)?.tagName)) {
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        handleFlip();
      } else if (e.code === 'ArrowRight' || e.key === 'j') {
        e.preventDefault();
        handleNext();
      } else if (e.code === 'ArrowLeft' || e.key === 'k') {
        e.preventDefault();
        handlePrev();
      } else if (e.key === 'r' || e.key === 'R') {
        e.preventDefault();
        handleSpeak();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleFlip, handleNext, handlePrev, handleSpeak]);

  if (!currentItem) {
    return (
      <div className="vocab-empty-state">
        <p>No vocabulary found in this category.</p>
      </div>
    );
  }

  // Find category name
  const catObj = categories.find((c) => c.id === currentItem.category);
  const catName = catObj ? `${catObj.name_ja} (${catObj.name_vi})` : currentItem.category;

  const progressPercent = Math.round(((safeIndex + 1) / deck.length) * 100);

  return (
    <div className="vocab-flashcard-container">
      {/* Top Filter and Controls Bar */}
      <div className={`flashcard-toolbar ${hideCategoryFilter ? 'compact-right' : ''}`}>
        {!hideCategoryFilter && (
          <div className="category-selector-group">
            <label htmlFor="vocab-category-select" className="filter-label">Category:</label>
            <select
              id="vocab-category-select"
              className="filter-select"
              value={selectedCategory}
              onChange={(e) => handleSelectCategory(e.target.value)}
            >
              <option value="all">All categories ({vocabList.length} words)</option>
              {categories.map((c) => {
                const count = vocabList.filter((v) => v.category === c.id).length;
                return (
                  <option key={c.id} value={c.id}>
                    {c.name_vi} ({count})
                  </option>
                );
              })}
            </select>
          </div>
        )}

        <div className="flashcard-toggles">
          <button
            type="button"
            className={`toggle-pill ${autoSpeak ? 'active' : ''}`}
            onClick={() => {
              const next = !autoSpeak;
              setAutoSpeak(next);
              if (!next) {
                soundFx.cancelSpeech();
              }
            }}
            title="Auto-pronounce 3 times on new card"
          >
            {autoSpeak ? '🔊 Auto-speak (3x)' : '🔈 Auto-speak: Off'}
          </button>
          <button
            type="button"
            className={`toggle-pill ${showKana ? 'active' : ''}`}
            onClick={() => setShowKana(!showKana)}
            title="Show/Hide Furigana (Kana)"
          >
            Furigana
          </button>
          <button
            type="button"
            className={`toggle-pill ${showHanViet ? 'active' : ''}`}
            onClick={() => setShowHanViet(!showHanViet)}
            title="Show/Hide Sino-Vietnamese (Hán-Việt)"
          >
            Hán-Việt
          </button>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="flashcard-progress-wrapper">
        <div className="flashcard-progress-info">
          <span className="progress-counter">
            Card <strong>{safeIndex + 1}</strong> / {deck.length}
          </span>
          <span className="progress-percentage">{progressPercent}%</span>
        </div>
        <div className="flashcard-progress-track">
          <div
            className="flashcard-progress-fill"
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* 3D Flip Flashcard with Flanking Navigation Arrows */}
      <div className="flashcard-stage">
        <button
          type="button"
          className="stage-nav-btn prev-stage-btn"
          onClick={handlePrev}
          title="Previous card (← or K)"
          aria-label="Previous card"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>

        <div
          className={`vocab-card-scene ${isFlipped ? 'flipped' : ''}`}
          onClick={handleFlip}
          role="button"
          tabIndex={0}
          aria-label="Click to flip card"
        >
          <div className="vocab-card-inner">
            {/* Front Side: Japanese (Kanji / Kana) */}
            <div className="vocab-card-face card-front">
              <div className="card-badge-row">
                <span className="card-category-badge">{catName}</span>
                <button
                  type="button"
                  className="card-audio-btn"
                  onClick={handleSpeak}
                  title="Pronounce Japanese 3 times (press R)"
                >
                  🔊 Audio (3x)
                </button>
              </div>

              <div className="card-main-content">
                {/* If word has Kanji, show Kanji as primary and Kana as furigana */}
                {currentItem.kanji ? (
                  <div className="kanji-display-block">
                    {showKana && <div className="kanji-furigana">{currentItem.kana}</div>}
                    <div className="kanji-primary-glyph">{currentItem.kanji}</div>
                  </div>
                ) : (
                  <div className="kana-primary-glyph">{currentItem.kana}</div>
                )}

                {showHanViet && currentItem.han_viet && (
                  <div className="card-hanviet-badge">
                    <span className="hanviet-label">Hán-Việt:</span>
                    <span className="hanviet-val">{currentItem.han_viet}</span>
                  </div>
                )}
              </div>

              <div className="card-footer-hint">
                <span>Tap card or press <kbd>Space</kbd> to flip</span>
              </div>
            </div>

            {/* Back Side: Vietnamese, Han-Viet, Notes, Politeness */}
            <div className="vocab-card-face card-back">
              <div className="card-badge-row">
                <span className="card-category-badge">{catName}</span>
                <button
                  type="button"
                  className="card-audio-btn"
                  onClick={handleSpeak}
                  title="Pronounce again 3 times (press R)"
                >
                  🔊 Audio (3x)
                </button>
              </div>

              <div className="card-main-content back-content">
                <div className="back-japanese-summary">
                  <span className="back-jp-kana">{currentItem.kana}</span>
                  {currentItem.kanji && (
                    <span className="back-jp-kanji">({currentItem.kanji})</span>
                  )}
                </div>

                <div className="back-vietnamese-meaning">
                  {currentItem.vietnamese}
                </div>

                {currentItem.han_viet && (
                  <div className="back-hanviet-highlight">
                    <span className="badge-title">Hán-Việt:</span>
                    <span className="badge-body">{currentItem.han_viet}</span>
                  </div>
                )}

                {currentItem.notes && (
                  <div className="card-notes-box">
                    <span className="notes-icon">💡</span>
                    <span className="notes-text">{currentItem.notes}</span>
                  </div>
                )}

                <div className="card-meta-chips">
                  {currentItem.part_of_speech && (
                    <span className="meta-chip chip-pos">{currentItem.part_of_speech}</span>
                  )}
                  {currentItem.politeness && (
                    <span className="meta-chip chip-polite">{currentItem.politeness}</span>
                  )}
                </div>
              </div>

              <div className="card-footer-hint">
                <span>Tap card or press <kbd>Space</kbd> to flip back</span>
              </div>
            </div>
          </div>
        </div>

        <button
          type="button"
          className="stage-nav-btn next-stage-btn"
          onClick={handleNext}
          title="Next card (→ or J)"
          aria-label="Next card"
        >
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="9 18 15 12 9 6" />
          </svg>
        </button>
      </div>

      {/* Keyboard shortcuts reminder */}
      <div className="flashcard-shortcuts-legend">
        <span>Shortcuts:</span>
        <code>Space</code> flip &bull; <code>&larr;</code> or <code>K</code> prev &bull; <code>&rarr;</code> or <code>J</code> next &bull; <code>R</code> audio (3x)
      </div>
    </div>
  );
};
