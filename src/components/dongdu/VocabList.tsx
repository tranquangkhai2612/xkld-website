import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import type { DongDuVocabItem, DongDuCategory } from '../../types/vocabulary';
import { soundFx } from '../../utils/audio';

interface VocabListProps {
  vocabList: DongDuVocabItem[];
  categories: DongDuCategory[];
  selectedCategory: string;
  onSelectCategory: (catId: string) => void;
}

export const VocabList: React.FC<VocabListProps> = ({
  vocabList,
  categories,
  selectedCategory,
  onSelectCategory,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [isPlayingAll, setIsPlayingAll] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isLooping, setIsLooping] = useState(true);
  const [playingIndex, setPlayingIndex] = useState<number | null>(null);
  const activeRowRef = useRef<HTMLTableRowElement | null>(null);

  // Filter items based on category and search query
  const filteredList = useMemo(() => {
    let list = vocabList;

    if (selectedCategory !== 'all') {
      list = list.filter((item) => item.category === selectedCategory);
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
  }, [vocabList, selectedCategory, searchQuery]);

  const stopPlayback = useCallback(() => {
    soundFx.cancelSpeech();
    setIsPlayingAll(false);
    setIsPaused(false);
    setPlayingIndex(null);
  }, []);

  // Stop playback when list changes or component unmounts
  useEffect(() => {
    stopPlayback();
  }, [filteredList, stopPlayback]);

  useEffect(() => {
    return () => {
      soundFx.cancelSpeech();
    };
  }, []);

  // Drive sequential bilingual playback
  useEffect(() => {
    if (!isPlayingAll || isPaused || playingIndex === null) return;
    const item = filteredList[playingIndex];
    if (!item) {
      stopPlayback();
      return;
    }

    soundFx.speakBilingualStep(
      item.kana || item.kanji || '',
      item.english || item.vietnamese,
      () => {
        setPlayingIndex((prev) => {
          if (prev === null) return null;
          const next = prev + 1;
          if (next < filteredList.length) return next;
          if (isLooping) return 0;
          setIsPlayingAll(false);
          return null;
        });
      }
    );
  }, [isPlayingAll, isPaused, playingIndex, filteredList, isLooping, stopPlayback]);

  // Keep active row visible
  useEffect(() => {
    if (playingIndex !== null && activeRowRef.current) {
      activeRowRef.current.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }, [playingIndex]);

  const handleTogglePlayAll = () => {
    if (filteredList.length === 0) return;

    if (!isPlayingAll) {
      setIsPlayingAll(true);
      setIsPaused(false);
      setPlayingIndex(0);
    } else if (isPaused) {
      setIsPaused(false);
    } else {
      soundFx.cancelSpeech();
      setIsPaused(true);
    }
  };

  const handleSpeak = (item: DongDuVocabItem) => {
    if (isPlayingAll) {
      stopPlayback();
    }
    soundFx.speakJapanese(item.kana || item.kanji || '');
  };

  return (
    <div className="vocab-list-container">
      {/* Search and Filter Bar */}
      <div className="vocab-list-header">
        <div className="search-input-wrapper">
          <svg className="search-icon" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            type="text"
            className="vocab-search-input"
            placeholder="Search by meaning, Kana, Kanji, Romaji, or Hán-Việt..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="search-clear-btn"
              onClick={() => setSearchQuery('')}
              title="Clear search"
            >
              ✕
            </button>
          )}
        </div>

        {/* Category Pills */}
        <div className="category-pills-scroll" role="tablist">
          <button
            type="button"
            className={`cat-pill-btn ${selectedCategory === 'all' ? 'active' : ''}`}
            onClick={() => onSelectCategory('all')}
          >
            All <span className="cat-count">({vocabList.length})</span>
          </button>
          {categories.map((c) => {
            const count = vocabList.filter((v) => v.category === c.id).length;
            return (
              <button
                key={c.id}
                type="button"
                className={`cat-pill-btn ${selectedCategory === c.id ? 'active' : ''}`}
                onClick={() => onSelectCategory(c.id)}
              >
                {c.name_vi} <span className="cat-count">({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Result stats & Listen All player bar */}
      <div className="vocab-list-toolbar">
        <div className="vocab-result-summary">
          <span>Showing <strong>{filteredList.length}</strong> / {vocabList.length} words</span>
        </div>

        {filteredList.length > 0 && (
          <div className="vocab-audio-player-bar">
            <button
              type="button"
              className={`player-main-btn ${isPlayingAll && !isPaused ? 'playing' : ''}`}
              onClick={handleTogglePlayAll}
              title={
                !isPlayingAll
                  ? 'Listen to all words (Japanese + meaning)'
                  : isPaused
                  ? 'Resume playback'
                  : 'Pause playback'
              }
            >
              {!isPlayingAll ? '▶ Listen All' : isPaused ? '▶ Resume' : '⏸ Pause'}
            </button>

            {isPlayingAll && (
              <button
                type="button"
                className="player-icon-btn stop"
                onClick={stopPlayback}
                title="Stop"
                aria-label="Stop playback"
              >
                ⏹
              </button>
            )}

            <button
              type="button"
              className={`toggle-pill ${isLooping ? 'active' : ''}`}
              onClick={() => setIsLooping((prev) => !prev)}
              title="Loop back to the beginning when finished"
            >
              🔁 Loop
            </button>
          </div>
        )}
      </div>

      {/* Audio playback progress bar */}
      {isPlayingAll && playingIndex !== null && filteredList[playingIndex] && (
        <div className="vocab-playback-progress">
          <div className="flashcard-progress-info">
            <span className="progress-counter">
              Playing <strong>{playingIndex + 1}</strong> / {filteredList.length}:{' '}
              <strong className="playback-word-kana">{filteredList[playingIndex].kana}</strong>
              {filteredList[playingIndex].english && (
                <span> &mdash; {filteredList[playingIndex].english}</span>
              )}
            </span>
            <span className="progress-percentage">
              {Math.round(((playingIndex + 1) / filteredList.length) * 100)}%
            </span>
          </div>
          <div className="flashcard-progress-track">
            <div
              className="flashcard-progress-fill"
              style={{ width: `${Math.round(((playingIndex + 1) / filteredList.length) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Vocabulary Table */}
      {filteredList.length === 0 ? (
        <div className="vocab-empty-state">
          <p>No vocabulary found matching "{searchQuery}".</p>
          <button
            type="button"
            className="zen-btn-secondary"
            onClick={() => {
              setSearchQuery('');
              onSelectCategory('all');
            }}
          >
            Clear filters
          </button>
        </div>
      ) : (
        <div className="vocab-table-wrapper">
          <table className="vocab-table">
            <thead>
              <tr>
                <th className="col-idx">#</th>
                <th className="col-kana">Hiragana / Kana</th>
                <th className="col-kanji">Kanji</th>
                <th className="col-hanviet">Hán-Việt</th>
                <th className="col-meaning">Meaning</th>
                <th className="col-audio" aria-label="Audio" />
              </tr>
            </thead>
            <tbody>
              {filteredList.map((item, idx) => {
                const isPlayingRow = isPlayingAll && playingIndex === idx;
                return (
                <tr
                  key={item.id}
                  ref={isPlayingRow ? activeRowRef : null}
                  className={`vocab-table-row ${isPlayingRow ? 'active-playing-row' : ''}`}
                >
                  <td className="col-idx">{idx + 1}</td>
                  <td className="col-kana">
                    <span className="table-kana-text">{item.kana}</span>
                  </td>
                  <td className="col-kanji">
                    {item.kanji ? (
                      <span className="table-kanji-text">{item.kanji}</span>
                    ) : (
                      <span className="table-empty-dash">—</span>
                    )}
                  </td>
                  <td className="col-hanviet">
                    {item.han_viet ? (
                      <span className="table-hanviet-badge">{item.han_viet}</span>
                    ) : (
                      <span className="table-empty-dash">—</span>
                    )}
                  </td>
                  <td className="col-meaning">
                    <div className="table-meaning-text">
                      {item.vietnamese}
                      {item.english && (
                        <span className="table-english-sub"> &bull; {item.english}</span>
                      )}
                    </div>
                    {item.notes && (
                      <div className="table-note-text">{item.notes}</div>
                    )}
                  </td>
                  <td className="col-audio">
                    <button
                      type="button"
                      className="item-speak-btn"
                      onClick={() => handleSpeak(item)}
                      title="Listen to pronunciation"
                      aria-label={`Pronounce ${item.kana}`}
                    >
                      🔊
                    </button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
