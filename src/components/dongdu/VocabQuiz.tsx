import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { DongDuVocabItem, DongDuCategory, VocabQuizType } from '../../types/vocabulary';
import { soundFx } from '../../utils/audio';

interface VocabQuizProps {
  vocabList: DongDuVocabItem[];
  categories: DongDuCategory[];
  selectedCategory: string;
  onSelectCategory: (catId: string) => void;
}

interface QuizOption {
  id: string;
  text: string;
  subtext?: string;
  isCorrect: boolean;
}

function getEligiblePool(
  vocabList: DongDuVocabItem[],
  selectedCategory: string,
  quizType: VocabQuizType
): DongDuVocabItem[] {
  let pool = selectedCategory === 'all'
    ? vocabList
    : vocabList.filter((v) => v.category === selectedCategory);

  if (quizType === 'kanji_hanviet') {
    pool = pool.filter((v) => Boolean(v.kanji && v.han_viet));
  }

  if (pool.length < 4 && selectedCategory !== 'all') {
    if (quizType === 'kanji_hanviet') {
      pool = vocabList.filter((v) => Boolean(v.kanji && v.han_viet));
    } else {
      pool = vocabList;
    }
  }

  return pool;
}

function shuffleItems(items: DongDuVocabItem[]): DongDuVocabItem[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildQuestion(
  target: DongDuVocabItem | null,
  pool: DongDuVocabItem[],
  type: VocabQuizType
): { target: DongDuVocabItem | null; options: QuizOption[] } {
  if (!target || pool.length === 0) return { target: null, options: [] };

  if (type === 'typing') {
    return { target, options: [] };
  }

  const distractors = pool.filter((item) => item.id !== target.id);
  const chosenDistractors = [...distractors].sort(() => 0.5 - Math.random()).slice(0, 3);
  const candidateList = [target, ...chosenDistractors].sort(() => 0.5 - Math.random());

  const options: QuizOption[] = candidateList.map((item) => {
    const isCorrect = item.id === target.id;
    if (type === 'ja_to_vi') {
      return {
        id: item.id,
        text: item.vietnamese,
        subtext: item.han_viet ? `[${item.han_viet}]` : undefined,
        isCorrect,
      };
    } else if (type === 'vi_to_ja') {
      return {
        id: item.id,
        text: item.kanji || item.kana,
        subtext: item.kanji ? item.kana : item.romaji,
        isCorrect,
      };
    } else {
      return {
        id: item.id,
        text: item.han_viet || '',
        subtext: item.vietnamese,
        isCorrect,
      };
    }
  });

  return { target, options };
}

export const VocabQuiz: React.FC<VocabQuizProps> = ({
  vocabList,
  categories,
  selectedCategory,
  onSelectCategory,
}) => {
  const [quizType, setQuizType] = useState<VocabQuizType>('ja_to_vi');

  // Initial pool, shuffled deck, and question
  const initialPool = useMemo(
    () => getEligiblePool(vocabList, selectedCategory, 'ja_to_vi'),
    [vocabList, selectedCategory]
  );

  const [deck, setDeck] = useState<DongDuVocabItem[]>(() => shuffleItems(initialPool));
  const [deckIndex, setDeckIndex] = useState(0);

  const [questionData, setQuestionData] = useState(() =>
    buildQuestion(deck[0] || null, initialPool, 'ja_to_vi')
  );

  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [showCardInfo, setShowCardInfo] = useState(false);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [typingInput, setTypingInput] = useState('');
  const [score, setScore] = useState({ correct: 0, total: 0 });
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);

  const typingInputRef = useRef<HTMLInputElement>(null);
  const autoNextTimeout = useRef<number | null>(null);

  const currentPool = useMemo(
    () => getEligiblePool(vocabList, selectedCategory, quizType),
    [vocabList, selectedCategory, quizType]
  );

  const currentQuestionItem = questionData.target;
  const options = questionData.options;

  // Next question handler
  const generateNextQuestion = useCallback(
    (pool = currentPool, type = quizType, resetDeck = false) => {
      if (autoNextTimeout.current) {
        window.clearTimeout(autoNextTimeout.current);
        autoNextTimeout.current = null;
      }

      setIsAnswered(false);
      setSelectedOptionId(null);
      setIsCorrect(false);
      setShowCardInfo(false);
      setTypingInput('');

      if (resetDeck || deck.length === 0 || deckIndex + 1 >= deck.length) {
        const nextDeck = shuffleItems(pool);
        setDeck(nextDeck);
        setDeckIndex(0);
        setQuestionData(buildQuestion(nextDeck[0] || null, pool, type));
      } else {
        const nextIdx = deckIndex + 1;
        setDeckIndex(nextIdx);
        setQuestionData(buildQuestion(deck[nextIdx] || null, pool, type));
      }
    },
    [currentPool, quizType, deck, deckIndex]
  );

  const handleSelectQuizType = (newType: VocabQuizType) => {
    setQuizType(newType);
    const newPool = getEligiblePool(vocabList, selectedCategory, newType);
    generateNextQuestion(newPool, newType, true);
  };

  const handleSelectCategory = (catId: string) => {
    onSelectCategory(catId);
    const newPool = getEligiblePool(vocabList, catId, quizType);
    generateNextQuestion(newPool, quizType, true);
  };

  // Focus typing input when on typing question
  useEffect(() => {
    if (quizType === 'typing' && !isAnswered && typingInputRef.current) {
      typingInputRef.current.focus();
    }
  }, [quizType, isAnswered, currentQuestionItem]);

  // Auto-pronounce 3 times when a new Japanese-prompt question appears
  useEffect(() => {
    if (!currentQuestionItem || !autoSpeak) return;
    if (quizType !== 'ja_to_vi' && quizType !== 'kanji_hanviet') return;

    const textToSpeak = currentQuestionItem.kana || currentQuestionItem.kanji || '';
    soundFx.speakJapaneseRepeated(textToSpeak, 3);

    return () => {
      soundFx.cancelSpeech();
    };
  }, [currentQuestionItem, quizType, autoSpeak]);

  const handleSelectOption = (option: QuizOption) => {
    if (isAnswered || !currentQuestionItem) return;

    setSelectedOptionId(option.id);
    setIsAnswered(true);
    const correct = option.isCorrect;
    setIsCorrect(correct);

    // Speak audio
    soundFx.speakJapanese(currentQuestionItem.kanji || currentQuestionItem.kana);

    if (correct) {
      soundFx.playCorrectSound();
      const newStreak = streak + 1;
      setStreak(newStreak);
      setBestStreak((prev) => Math.max(prev, newStreak));
      if (newStreak % 5 === 0) {
        soundFx.playStreakSound();
      }
      setScore((prev) => ({ correct: prev.correct + 1, total: prev.total + 1 }));

      // Auto advance on correct answer after 1.4s
      autoNextTimeout.current = window.setTimeout(() => {
        generateNextQuestion();
      }, 1400);
    } else {
      soundFx.playIncorrectSound();
      setStreak(0);
      setScore((prev) => ({ ...prev, total: prev.total + 1 }));
    }
  };

  const handleTypingSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isAnswered || !currentQuestionItem || !typingInput.trim()) return;

    setIsAnswered(true);
    const normalizeRomaji = (s: string) =>
      s
        .trim()
        .toLowerCase()
        .replace(/ā/g, 'a')
        .replace(/ī/g, 'i')
        .replace(/ū/g, 'u')
        .replace(/ē/g, 'e')
        .replace(/ō/g, 'o');

    const expandLongVowels = (s: string) =>
      s
        .trim()
        .toLowerCase()
        .replace(/ā/g, 'aa')
        .replace(/ī/g, 'ii')
        .replace(/ū/g, 'uu')
        .replace(/ē/g, 'ee')
        .replace(/ō/g, 'ou');

    const normalizedInput = typingInput.trim().toLowerCase();
    const correctKana = currentQuestionItem.kana.trim().toLowerCase();
    const correctRomaji = currentQuestionItem.romaji.trim().toLowerCase();

    const kanaAlternatives = correctKana.split('/').map((s) => s.trim());
    const romajiAlternatives = correctRomaji.split('/').flatMap((s) => [
      s.trim(),
      normalizeRomaji(s),
      expandLongVowels(s),
    ]);

    const matched =
      kanaAlternatives.includes(normalizedInput) ||
      romajiAlternatives.includes(normalizedInput) ||
      normalizedInput === correctKana ||
      normalizedInput === correctRomaji;

    setIsCorrect(matched);
    soundFx.speakJapanese(currentQuestionItem.kanji || currentQuestionItem.kana);

    if (matched) {
      soundFx.playCorrectSound();
      const newStreak = streak + 1;
      setStreak(newStreak);
      setBestStreak((prev) => Math.max(prev, newStreak));
      if (newStreak % 5 === 0) {
        soundFx.playStreakSound();
      }
      setScore((prev) => ({ correct: prev.correct + 1, total: prev.total + 1 }));

      autoNextTimeout.current = window.setTimeout(() => {
        generateNextQuestion();
      }, 1500);
    } else {
      soundFx.playIncorrectSound();
      setStreak(0);
      setScore((prev) => ({ ...prev, total: prev.total + 1 }));
    }
  };

  if (!currentQuestionItem || currentPool.length === 0) {
    return (
      <div className="vocab-empty-state">
        <p>Not enough vocabulary in this category for this quiz mode. Try another category or "All categories".</p>
        <button
          type="button"
          className="zen-btn-primary"
          onClick={() => handleSelectCategory('all')}
        >
          Show all categories
        </button>
      </div>
    );
  }

  return (
    <div className="vocab-quiz-container">
      {/* Quiz Top Controls */}
      <div className="quiz-header-toolbar">
        {/* Quiz Type Selector */}
        <div className="quiz-type-selector" role="group" aria-label="Select practice mode">
          <button
            type="button"
            className={`quiz-type-btn ${quizType === 'ja_to_vi' ? 'active' : ''}`}
            onClick={() => handleSelectQuizType('ja_to_vi')}
            title="See Japanese, choose meaning"
          >
            JA &rarr; VI
          </button>
          <button
            type="button"
            className={`quiz-type-btn ${quizType === 'vi_to_ja' ? 'active' : ''}`}
            onClick={() => handleSelectQuizType('vi_to_ja')}
            title="See meaning, choose Japanese"
          >
            VI &rarr; JA
          </button>
          <button
            type="button"
            className={`quiz-type-btn ${quizType === 'kanji_hanviet' ? 'active' : ''}`}
            onClick={() => handleSelectQuizType('kanji_hanviet')}
            title="Practice Kanji and Sino-Vietnamese (Hán-Việt)"
          >
            Kanji &harr; Hán-Việt
          </button>
          <button
            type="button"
            className={`quiz-type-btn ${quizType === 'typing' ? 'active' : ''}`}
            onClick={() => handleSelectQuizType('typing')}
            title="Type Kana or Romaji"
          >
            Typing
          </button>
        </div>

        {/* Category Filter & Auto-speak */}
        <div className="quiz-category-filter">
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
            title="Auto-pronounce 3 times on new word"
          >
            {autoSpeak ? '🔊 Auto-speak (3x)' : '🔈 Auto-speak: Off'}
          </button>
          <select
            className="filter-select"
            value={selectedCategory}
            onChange={(e) => handleSelectCategory(e.target.value)}
          >
            <option value="all">All categories ({vocabList.length} words)</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name_vi}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Stats bar */}
      <div className="quiz-stats-bar">
        <div className="quiz-stat-pill">
          <span className="flame-icon">🔥</span>
          <span>Streak: <strong>{streak}</strong></span>
          <span className="best-streak-sub">(Best: {bestStreak})</span>
        </div>
        <div className="quiz-stat-pill">
          <span>Score: <strong>{score.correct}/{score.total}</strong></span>
          {score.total > 0 && (
            <span className="accuracy-rate">
              ({Math.round((score.correct / score.total) * 100)}%)
            </span>
          )}
        </div>
      </div>

      {/* Progress bar */}
      {deck.length > 0 && (
        <div className="quiz-progress-wrapper">
          <div className="flashcard-progress-info">
            <span className="progress-counter">
              Word <strong>{Math.min(deckIndex + 1, deck.length)}</strong> / {deck.length}
            </span>
            <span className="progress-percentage">
              {Math.round((Math.min(deckIndex + 1, deck.length) / deck.length) * 100)}%
            </span>
          </div>
          <div className="flashcard-progress-track">
            <div
              className="flashcard-progress-fill"
              style={{ width: `${Math.round((Math.min(deckIndex + 1, deck.length) / deck.length) * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Main Question Card */}
      <div className="quiz-question-card">
        {/* Prompt content — click card to toggle flashcard info */}
        <div
          className={`question-display-target clickable-card-target ${showCardInfo ? 'showing-info' : ''}`}
          onClick={() => setShowCardInfo((prev) => !prev)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setShowCardInfo((prev) => !prev);
            }
          }}
          role="button"
          tabIndex={0}
          title={showCardInfo ? 'Click to hide word info' : 'Click to show word info'}
        >
          {showCardInfo ? (
            <div className="dojo-flashcard-reveal">
              <div className="reveal-jp-row">
                <span className="reveal-kana">{currentQuestionItem.kana}</span>
                {currentQuestionItem.kanji && (
                  <span className="reveal-kanji">({currentQuestionItem.kanji})</span>
                )}
              </div>

              <div className="reveal-meaning">{currentQuestionItem.vietnamese}</div>

              {currentQuestionItem.han_viet && (
                <div className="reveal-hanviet">
                  <span className="badge-title">Hán-Việt:</span>
                  <span className="badge-body">{currentQuestionItem.han_viet}</span>
                </div>
              )}

              {currentQuestionItem.notes && (
                <div className="reveal-notes">💡 {currentQuestionItem.notes}</div>
              )}

              <div className="reveal-meta-row">
                {currentQuestionItem.part_of_speech && (
                  <span className="meta-chip">{currentQuestionItem.part_of_speech}</span>
                )}
                {currentQuestionItem.politeness && (
                  <span className="meta-chip">{currentQuestionItem.politeness}</span>
                )}
              </div>
            </div>
          ) : (
            <>
              {quizType === 'ja_to_vi' && (
                <div className="target-japanese">
                  {currentQuestionItem.kanji ? (
                    <>
                      <div className="target-furigana">{currentQuestionItem.kana}</div>
                      <div className="target-kanji-big">{currentQuestionItem.kanji}</div>
                    </>
                  ) : (
                    <div className="target-kana-big">{currentQuestionItem.kana}</div>
                  )}
                </div>
              )}

              {quizType === 'vi_to_ja' && (
                <div className="target-vietnamese-big">
                  {currentQuestionItem.vietnamese}
                  {currentQuestionItem.notes && (
                    <div className="target-hint-note">({currentQuestionItem.notes})</div>
                  )}
                </div>
              )}

              {quizType === 'kanji_hanviet' && (
                <div className="target-kanji-hanviet-view">
                  <div className="target-kanji-big">{currentQuestionItem.kanji}</div>
                  <div className="target-furigana">{currentQuestionItem.kana}</div>
                  <div className="target-vi-hint">{currentQuestionItem.vietnamese}</div>
                </div>
              )}

              {quizType === 'typing' && (
                <div className="target-vietnamese-big">
                  {currentQuestionItem.vietnamese}
                  {currentQuestionItem.han_viet && (
                    <div className="target-hanviet-sub">Hán-Việt: {currentQuestionItem.han_viet}</div>
                  )}
                </div>
              )}
            </>
          )}

          <button
            type="button"
            className="quiz-speak-prompt-btn"
            onClick={(e) => {
              e.stopPropagation();
              soundFx.speakJapaneseRepeated(currentQuestionItem.kana || currentQuestionItem.kanji || '', 3);
            }}
            title="Pronounce 3 times"
          >
            🔊
          </button>
        </div>

        {/* Answer Section: Options or Typing Input */}
        {quizType !== 'typing' ? (
          <div className="quiz-options-grid">
            {options.map((opt) => {
              let optionClass = 'quiz-option-btn';
              if (isAnswered) {
                if (opt.isCorrect) {
                  optionClass += ' correct';
                } else if (opt.id === selectedOptionId) {
                  optionClass += ' incorrect';
                } else {
                  optionClass += ' disabled';
                }
              }

              return (
                <button
                  key={opt.id}
                  type="button"
                  className={optionClass}
                  onClick={() => handleSelectOption(opt)}
                  disabled={isAnswered}
                >
                  <span className="option-primary-text">{opt.text}</span>
                  {opt.subtext && (
                    <span className="option-subtext">{opt.subtext}</span>
                  )}
                </button>
              );
            })}
          </div>
        ) : (
          <form className="quiz-typing-form" onSubmit={handleTypingSubmit}>
            <div className="typing-input-wrapper">
              <input
                ref={typingInputRef}
                type="text"
                className={`quiz-text-input ${isAnswered ? (isCorrect ? 'correct' : 'incorrect') : ''}`}
                placeholder="Gõ kana (ví dụ: わたし) hoặc romaji (watashi)..."
                value={typingInput}
                onChange={(e) => setTypingInput(e.target.value)}
                disabled={isAnswered}
                autoComplete="off"
                spellCheck="false"
              />
              {!isAnswered ? (
                <button
                  type="submit"
                  className="typing-submit-btn"
                  disabled={!typingInput.trim()}
                >
                  Kiểm tra &rarr;
                </button>
              ) : null}
            </div>
          </form>
        )}

        {/* Feedback details and Next button when answered */}
        {isAnswered && (
          <div className={`quiz-feedback-box ${isCorrect ? 'feedback-correct' : 'feedback-incorrect'}`}>
            <div className="feedback-result-row">
              <span className="feedback-badge">
                {isCorrect ? '✓ Chính xác!' : '✕ Chưa đúng'}
              </span>
              <div className="feedback-solution">
                <span className="sol-jp">
                  {currentQuestionItem.kanji || currentQuestionItem.kana}
                </span>
                {currentQuestionItem.kanji && (
                  <span className="sol-kana"> ({currentQuestionItem.kana})</span>
                )}
                <span className="sol-vi"> = {currentQuestionItem.vietnamese}</span>
                {currentQuestionItem.han_viet && (
                  <span className="sol-hv"> [{currentQuestionItem.han_viet}]</span>
                )}
              </div>
            </div>

            {currentQuestionItem.notes && (
              <div className="feedback-notes">
                💡 {currentQuestionItem.notes}
              </div>
            )}

            <div className="feedback-actions">
              <button
                type="button"
                className="zen-btn-primary next-question-btn"
                onClick={() => generateNextQuestion()}
              >
                Next question &rarr;
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
