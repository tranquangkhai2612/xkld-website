import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import type { DongDuKanjiCategory, DongDuKanjiItem } from '../../types/kanji';
import { checkHanVietMatch } from '../../data/kanjiData';
import { soundFx } from '../../utils/audio';

interface KanjiFlashcardQuizProps {
  items: DongDuKanjiItem[];
  categories: DongDuKanjiCategory[];
  includeRadicals: boolean;
  onToggleRadicals: () => void;
}

type AnswerStatus = 'idle' | 'correct' | 'incorrect' | 'revealed';

function shuffleItems(list: DongDuKanjiItem[]): DongDuKanjiItem[] {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getSpeakableReading(item: DongDuKanjiItem): string {
  const firstKun = item.kunyomi[0];
  if (firstKun) {
    return firstKun.replace(/\./g, '').trim();
  }
  const firstOn = item.onyomi[0];
  if (firstOn) {
    return firstOn.trim();
  }
  return item.kanji.replace(/~/g, '').trim();
}

export const KanjiFlashcardQuiz: React.FC<KanjiFlashcardQuizProps> = ({
  items,
  categories,
  includeRadicals,
  onToggleRadicals,
}) => {
  const [isShuffled, setIsShuffled] = useState(true);
  const [strictAccents, setStrictAccents] = useState(false);
  const [autoCheck, setAutoCheck] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [autoNext, setAutoNext] = useState(false);

  const [deck, setDeck] = useState<DongDuKanjiItem[]>(() =>
    isShuffled ? shuffleItems(items) : [...items]
  );
  const [deckIndex, setDeckIndex] = useState(0);
  const [reviewQueue, setReviewQueue] = useState<DongDuKanjiItem[]>([]);
  const [currentReviewItem, setCurrentReviewItem] = useState<DongDuKanjiItem | null>(null);

  const [userInput, setUserInput] = useState('');
  const [submittedInput, setSubmittedInput] = useState('');
  const [status, setStatus] = useState<AnswerStatus>('idle');
  const [showHint, setShowHint] = useState(false);

  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const autoNextTimeoutRef = useRef<number | null>(null);
  const isComposingRef = useRef(false);

  const categoryMap = useMemo(() => {
    const map = new Map<string, DongDuKanjiCategory>();
    for (const c of categories) {
      map.set(c.id, c);
    }
    return map;
  }, [categories]);

  const clearTimersAndSpeech = useCallback(() => {
    if (autoNextTimeoutRef.current !== null) {
      window.clearTimeout(autoNextTimeoutRef.current);
      autoNextTimeoutRef.current = null;
    }
    soundFx.cancelSpeech();
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearTimersAndSpeech();
    };
  }, [clearTimersAndSpeech]);

  const handleToggleShuffle = useCallback(() => {
    const nextShuffled = !isShuffled;
    clearTimersAndSpeech();
    setIsShuffled(nextShuffled);
    setDeck(nextShuffled ? shuffleItems(items) : [...items]);
    setDeckIndex(0);
    setReviewQueue([]);
    setCurrentReviewItem(null);
    setUserInput('');
    setSubmittedInput('');
    setStatus('idle');
    setShowHint(false);
  }, [isShuffled, clearTimersAndSpeech, items]);

  const currentItem = currentReviewItem || deck[deckIndex] || null;

  // Focus typing input whenever returning to idle state on a card
  useEffect(() => {
    if (status === 'idle' && currentItem) {
      const timer = window.setTimeout(() => {
        inputRef.current?.focus();
      }, 30);
      return () => window.clearTimeout(timer);
    }
  }, [status, currentItem]);

  const enqueueReview = useCallback((item: DongDuKanjiItem) => {
    setReviewQueue((prev) => {
      if (prev.some((k) => k.id === item.id)) return prev;
      return [...prev, item];
    });
  }, []);

  const handleNext = useCallback(() => {
    clearTimersAndSpeech();
    setUserInput('');
    setSubmittedInput('');
    setStatus('idle');
    setShowHint(false);

    if (deck.length === 0) {
      if (reviewQueue.length > 0) {
        const [nextReview, ...rest] = reviewQueue;
        setCurrentReviewItem(nextReview);
        setReviewQueue(rest);
      } else {
        setCurrentReviewItem(null);
      }
      return;
    }

    const atEndOfDeck = deckIndex + 1 >= deck.length;
    const shouldServeReview =
      reviewQueue.length > 0 &&
      (atEndOfDeck || (currentReviewItem === null && Math.random() < 0.35));

    if (shouldServeReview) {
      const [nextReview, ...rest] = reviewQueue;
      setCurrentReviewItem(nextReview);
      setReviewQueue(rest);
      return;
    }

    setCurrentReviewItem(null);
    if (atEndOfDeck) {
      setDeck(isShuffled ? shuffleItems(items) : [...items]);
      setDeckIndex(0);
    } else {
      setDeckIndex((prev) => prev + 1);
    }
  }, [clearTimersAndSpeech, deck.length, deckIndex, reviewQueue, currentReviewItem, isShuffled, items]);

  const handleReset = useCallback(() => {
    clearTimersAndSpeech();
    setDeck(isShuffled ? shuffleItems(items) : [...items]);
    setDeckIndex(0);
    setReviewQueue([]);
    setCurrentReviewItem(null);
    setUserInput('');
    setSubmittedInput('');
    setStatus('idle');
    setShowHint(false);
    setScore({ correct: 0, total: 0 });
    setStreak(0);
    setBestStreak(0);
  }, [clearTimersAndSpeech, isShuffled, items]);

  const handleSpeakKanji = useCallback((item: DongDuKanjiItem) => {
    soundFx.speakJapanese(getSpeakableReading(item));
  }, []);

  const evaluateAnswer = useCallback(
    (rawValue: string) => {
      const trimmed = rawValue.trim();
      if (status !== 'idle' || !currentItem || !trimmed) return;

      const matched = checkHanVietMatch(trimmed, currentItem, strictAccents);

      setSubmittedInput(trimmed);
      setStatus(matched ? 'correct' : 'incorrect');

      if (autoSpeak) {
        handleSpeakKanji(currentItem);
      }

      if (matched) {
        soundFx.playCorrectSound();
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        setBestStreak((prev) => Math.max(prev, nextStreak));
        if (nextStreak % 5 === 0) {
          soundFx.playStreakSound();
        }
        setScore((prev) => ({ correct: prev.correct + 1, total: prev.total + 1 }));

        if (autoNext) {
          autoNextTimeoutRef.current = window.setTimeout(() => {
            handleNext();
          }, 1600);
        }
      } else {
        soundFx.playIncorrectSound();
        setStreak(0);
        setScore((prev) => ({ ...prev, total: prev.total + 1 }));
        enqueueReview(currentItem);
      }
    },
    [status, currentItem, strictAccents, autoSpeak, handleSpeakKanji, streak, autoNext, handleNext, enqueueReview]
  );

  const handleCheck = useCallback(
    (e?: React.FormEvent) => {
      e?.preventDefault();
      evaluateAnswer(userInput);
    },
    [evaluateAnswer, userInput]
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const val = e.target.value;
      setUserInput(val);
      if (
        autoCheck &&
        status === 'idle' &&
        currentItem &&
        !isComposingRef.current &&
        checkHanVietMatch(val, currentItem, strictAccents)
      ) {
        evaluateAnswer(val);
      }
    },
    [autoCheck, status, currentItem, strictAccents, evaluateAnswer]
  );

  const handleReveal = useCallback(() => {
    if (status !== 'idle' || !currentItem) return;
    setSubmittedInput('');
    setStatus('revealed');
    setStreak(0);
    setScore((prev) => ({ ...prev, total: prev.total + 1 }));
    enqueueReview(currentItem);
    soundFx.playIncorrectSound();
    if (autoSpeak) {
      handleSpeakKanji(currentItem);
    }
  }, [status, currentItem, enqueueReview, autoSpeak, handleSpeakKanji]);

  // Global keyboard handler when answer is already shown
  useEffect(() => {
    if (status === 'idle') return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.isComposing || e.repeat) return;
      if (e.key === 'Enter' || e.key === 'ArrowRight') {
        e.preventDefault();
        handleNext();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, handleNext]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (status === 'idle') {
        setShowHint((prev) => !prev);
      }
    }
  };

  if (!currentItem) {
    return (
      <div className="vocab-empty-state">
        <p>No Kanji found in this selection. Try enabling radicals or picking another table.</p>
      </div>
    );
  }

  const catInfo = categoryMap.get(currentItem.category);
  const progressCurrent = Math.min(deckIndex + 1, deck.length);
  const progressPercent = deck.length > 0 ? Math.round((progressCurrent / deck.length) * 100) : 0;
  const accuracy = score.total > 0 ? Math.round((score.correct / score.total) * 100) : 0;
  const hasHintContent = Boolean(currentItem.vietnamese || currentItem.english);

  return (
    <div className="kanji-quiz-container">
      {/* Toolbar */}
      <div className="kanji-toolbar">
        <div className="kanji-toggle-group">
          <button
            type="button"
            className={`toggle-pill ${isShuffled ? 'active' : ''}`}
            onClick={handleToggleShuffle}
            title="Toggle shuffled or book order"
          >
            {isShuffled ? '🔀 Shuffled' : '📋 In Order'}
          </button>

          <button
            type="button"
            className={`toggle-pill ${includeRadicals ? 'active' : ''}`}
            onClick={onToggleRadicals}
            title="Include or exclude radicals (Bộ thủ)"
          >
            部 Radicals: {includeRadicals ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            className={`toggle-pill ${strictAccents ? 'active' : ''}`}
            onClick={() => setStrictAccents((prev) => !prev)}
            title="Require exact Vietnamese diacritics (off = accepts plain ASCII too, but still checks wrong tones if you type diacritics)"
          >
            Strict Accents: {strictAccents ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            className={`toggle-pill ${autoCheck ? 'active' : ''}`}
            onClick={() => setAutoCheck((prev) => !prev)}
            title="Automatically check as soon as your input matches Hán-Việt (no Enter needed)"
          >
            ⚡ Auto-check: {autoCheck ? 'On' : 'Off'}
          </button>

          <button
            type="button"
            className={`toggle-pill ${autoSpeak ? 'active' : ''}`}
            onClick={() => {
              const next = !autoSpeak;
              setAutoSpeak(next);
              if (!next) soundFx.cancelSpeech();
            }}
            title="Speak Japanese reading after checking or revealing"
          >
            {autoSpeak ? '🔊 Auto-speak' : '🔈 Audio: Off'}
          </button>

          <button
            type="button"
            className={`toggle-pill ${autoNext ? 'active' : ''}`}
            onClick={() => setAutoNext((prev) => !prev)}
            title="Automatically advance after a correct answer"
          >
            ⏩ Auto-next: {autoNext ? 'On' : 'Off'}
          </button>
        </div>

        <button
          type="button"
          className="kanji-reset-btn"
          onClick={handleReset}
          title="Reset progress and score"
        >
          ↺ Reset
        </button>
      </div>

      {/* Stats Bar */}
      <div className="quiz-stats-bar kanji-stats-bar">
        <div className="kanji-stats-left">
          <div className="quiz-stat-pill">
            <span className="flame-icon">🔥</span>
            <span>Streak: <strong>{streak}</strong></span>
            <span className="best-streak-sub">(Best: {bestStreak})</span>
          </div>
          {reviewQueue.length > 0 && (
            <div className="quiz-stat-pill kanji-review-pill" title="Missed cards queued for review">
              <span>🔁 Review: <strong>{reviewQueue.length}</strong></span>
            </div>
          )}
        </div>

        <div className="quiz-stat-pill">
          <span>Score: <strong>{score.correct}/{score.total}</strong></span>
          {score.total > 0 && <span className="accuracy-rate">({accuracy}%)</span>}
        </div>
      </div>

      {/* Progress Bar */}
      {deck.length > 0 && (
        <div className="quiz-progress-wrapper kanji-progress-wrapper">
          <div className="flashcard-progress-info">
            <span className="progress-counter">
              Card <strong>{progressCurrent}</strong> / {deck.length}
              {currentReviewItem && <span className="kanji-review-tag"> • Review</span>}
            </span>
            <span className="progress-percentage">{progressPercent}%</span>
          </div>
          <div className="flashcard-progress-track">
            <div className="flashcard-progress-fill" style={{ width: `${progressPercent}%` }} />
          </div>
        </div>
      )}

      {/* Main Flashcard Stage with Separate Right-Side Next Button */}
      <div className="kanji-card-stage">
        <div className={`kanji-flashcard ${status !== 'idle' ? `state-${status}` : ''}`}>
        {/* Card Header Badges */}
        <div className="kanji-card-header">
          <div className="kanji-card-badges">
            <span className="card-category-badge">
              {catInfo ? catInfo.name_vi : currentItem.category}
            </span>
            {currentItem.is_radical && (
              <span className="kanji-radical-badge">Bộ thủ</span>
            )}
            <span className="kanji-position-tag">
              Hàng {currentItem.row} &bull; Cột {currentItem.col}
            </span>
          </div>

          {status === 'idle' && hasHintContent && (
            <button
              type="button"
              className={`kanji-hint-btn ${showHint ? 'active' : ''}`}
              onClick={() => setShowHint((prev) => !prev)}
              title="Toggle meaning hint (Esc)"
            >
              💡 Hint <kbd>Esc</kbd>
            </button>
          )}
        </div>

        {/* Center Original Kanji Display */}
        <div className="kanji-stage">
          <div className="kanji-glyph-box" aria-label={`Kanji ${currentItem.kanji}`}>
            <span className="kanji-glyph-char">{currentItem.kanji}</span>
          </div>

          <p className="kanji-prompt-label">
            Gõ âm <strong>Hán-Việt</strong> của {currentItem.is_radical ? 'bộ thủ' : 'chữ Hán'} này
          </p>

          {showHint && status === 'idle' && hasHintContent && (
            <div className="kanji-hint-banner">
              <span className="hint-icon">💡</span>
              <span className="hint-text">
                {currentItem.vietnamese && (
                  <>Nghĩa: <strong>{currentItem.vietnamese}</strong></>
                )}
                {currentItem.vietnamese && currentItem.english && ' • '}
                {currentItem.english && <span>{currentItem.english}</span>}
              </span>
            </div>
          )}
        </div>

        {/* Typing Input Form */}
        <form className="kanji-typing-form" onSubmit={handleCheck}>
          <div className="kanji-input-row">
            <input
              ref={inputRef}
              type="text"
              className={`kanji-hanviet-input ${
                status === 'correct'
                  ? 'is-true'
                  : status === 'incorrect'
                    ? 'is-false'
                    : status === 'revealed'
                      ? 'is-revealed'
                      : ''
              }`}
              placeholder="Nhập âm Hán-Việt (vd: nhất, mộc, bộ đao)..."
              value={userInput}
              onChange={handleInputChange}
              onCompositionStart={() => {
                isComposingRef.current = true;
              }}
              onCompositionEnd={(e) => {
                isComposingRef.current = false;
                const val = e.currentTarget.value;
                if (
                  autoCheck &&
                  status === 'idle' &&
                  currentItem &&
                  checkHanVietMatch(val, currentItem, strictAccents)
                ) {
                  evaluateAnswer(val);
                }
              }}
              onKeyDown={handleInputKeyDown}
              disabled={status !== 'idle'}
              autoComplete="off"
              autoCapitalize="off"
              spellCheck="false"
            />
            {status === 'idle' && (
              <>
                <button
                  type="submit"
                  className="kanji-check-btn"
                  disabled={!userInput.trim()}
                >
                  Check
                </button>
                <button
                  type="button"
                  className="kanji-reveal-btn"
                  onClick={handleReveal}
                  title="Reveal the answer (marks card for review)"
                >
                  Show Answer
                </button>
              </>
            )}
          </div>
          {status === 'idle' && (
            <div className="kanji-input-helper">
              {strictAccents
                ? 'Chế độ nghiêm ngặt: yêu cầu gõ đúng dấu tiếng Việt.'
                : 'Hỗ trợ cả không dấu (vd: nhat) và có dấu (sai dấu sẽ báo FALSE).'}
              {currentItem.is_radical && ' Với bộ thủ có thể bỏ chữ "bộ" (vd: đao).'}
              {autoCheck && ' Tự động kiểm tra khi gõ đúng (không cần Enter).'}
            </div>
          )}
        </form>

        {/* Result Banner + Full Kanji Details */}
        {status !== 'idle' && (
          <div
            className={`kanji-result-banner ${
              status === 'correct'
                ? 'is-true'
                : status === 'incorrect'
                  ? 'is-false'
                  : 'is-revealed'
            }`}
          >
            <div className="kanji-result-header">
              <div className="kanji-result-status">
                {status === 'correct' && (
                  <span className="result-verdict is-true">✓ TRUE — Chính xác!</span>
                )}
                {status === 'incorrect' && (
                  <span className="result-verdict is-false">✕ FALSE — Chưa đúng</span>
                )}
                {status === 'revealed' && (
                  <span className="result-verdict is-revealed">👁 Đã xem đáp án</span>
                )}
                {status === 'incorrect' && submittedInput && (
                  <span className="result-user-answer">
                    Bạn nhập: <strong>&ldquo;{submittedInput}&rdquo;</strong>
                  </span>
                )}
              </div>

              <button
                type="button"
                className="kanji-audio-chip-btn"
                onClick={() => handleSpeakKanji(currentItem)}
                title="Listen to Japanese reading"
              >
                🔊 Listen
              </button>
            </div>

            <div className="kanji-answer-summary">
              <div className="kanji-hanviet-answer">
                <span className="answer-label">Hán-Việt</span>
                <span className="answer-value">{currentItem.han_viet}</span>
              </div>
              {(currentItem.vietnamese || currentItem.english) && (
                <div className="kanji-meaning-block">
                  {currentItem.vietnamese && (
                    <div className="meaning-vi">{currentItem.vietnamese}</div>
                  )}
                  {currentItem.english && (
                    <div className="meaning-en">{currentItem.english}</div>
                  )}
                </div>
              )}
            </div>

            {/* Onyomi & Kunyomi */}
            {(currentItem.onyomi.length > 0 || currentItem.kunyomi.length > 0) && (
              <div className="kanji-readings-grid">
                {currentItem.onyomi.length > 0 && (
                  <div className="kanji-reading-group">
                    <span className="reading-type-label onyomi">音読み (On)</span>
                    <div className="reading-chips">
                      {currentItem.onyomi.map((r, i) => (
                        <button
                          key={`${r}-${i}`}
                          type="button"
                          className="reading-chip on"
                          onClick={() => soundFx.speakJapanese(r)}
                          title={`Play ${r}`}
                        >
                          <span className="reading-kana">{r}</span>
                          {currentItem.onyomi_romaji[i] && (
                            <span className="reading-romaji">{currentItem.onyomi_romaji[i]}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {currentItem.kunyomi.length > 0 && (
                  <div className="kanji-reading-group">
                    <span className="reading-type-label kunyomi">訓読み (Kun)</span>
                    <div className="reading-chips">
                      {currentItem.kunyomi.map((r, i) => (
                        <button
                          key={`${r}-${i}`}
                          type="button"
                          className="reading-chip kun"
                          onClick={() => soundFx.speakJapanese(r.replace(/\./g, ''))}
                          title={`Play ${r.replace(/\./g, '')}`}
                        >
                          <span className="reading-kana">{r}</span>
                          {currentItem.kunyomi_romaji[i] && (
                            <span className="reading-romaji">{currentItem.kunyomi_romaji[i]}</span>
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Examples */}
            {currentItem.examples.length > 0 && (
              <div className="kanji-examples-section">
                <div className="examples-title">Ví dụ từ vựng</div>
                <ul className="kanji-examples-list">
                  {currentItem.examples.map((ex, i) => (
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
        )}
        </div>

        <button
          type="button"
          className={`kanji-side-next-btn ${status !== 'idle' ? 'is-ready' : ''}`}
          onClick={handleNext}
          aria-label="Next Kanji"
          title="Next Kanji (Enter or →)"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="9 18 15 12 9 6" />
          </svg>
          <span className="side-next-label">Next</span>
        </button>
      </div>

      {/* Shortcuts legend */}
      <div className="flashcard-shortcuts-legend">
        <span>Shortcuts:</span>{' '}
        <code>Enter</code> check / next &bull; <code>Esc</code> hint &bull; <code>&rarr;</code> next (after answering)
      </div>
    </div>
  );
};
