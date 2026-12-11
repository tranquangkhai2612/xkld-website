import React, { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { DongDuVocabItem } from '../../types/vocabulary';
import { DONGDU_LESSONS } from '../../data/dongduData';
import { soundFx } from '../../utils/audio';
import {
  DEFAULT_STANDALONE_CONFIG,
  finishCardAndSchedule,
  getStandaloneConfig,
  onConfigUpdated,
  onPopupTriggered,
  openConfigPage,
  saveStandaloneConfig,
  type StandaloneConfig,
  type StandaloneQuizMode,
} from '../../utils/standaloneBridge';
import './standalone.css';

interface QuizOption {
  id: string;
  text: string;
  subtext?: string;
  isCorrect: boolean;
}

function shuffleItems(items: DongDuVocabItem[]): DongDuVocabItem[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function getVocabByLessons(lessonNums: number[]): DongDuVocabItem[] {
  const set = new Set(lessonNums.length > 0 ? lessonNums : [1]);
  return DONGDU_LESSONS.filter((l) => set.has(l.metadata.lesson)).flatMap(
    (l) => l.vocabulary
  );
}

function getEligiblePool(vocab: DongDuVocabItem[], mode: StandaloneQuizMode): DongDuVocabItem[] {
  if (mode === 'kanji_hanviet') {
    const filtered = vocab.filter((v) => Boolean(v.kanji && v.han_viet));
    return filtered.length >= 4 ? filtered : vocab.filter((v) => Boolean(v.han_viet));
  }
  return vocab;
}

function buildOptions(
  target: DongDuVocabItem | null,
  pool: DongDuVocabItem[],
  mode: StandaloneQuizMode
): QuizOption[] {
  if (!target || pool.length === 0) return [];
  const distractors = shuffleItems(pool.filter((v) => v.id !== target.id)).slice(0, 3);
  const candidates = shuffleItems([target, ...distractors]);

  return candidates.map((item) => {
    const isCorrect = item.id === target.id;
    if (mode === 'ja_to_vi') {
      return {
        id: item.id,
        text: item.vietnamese,
        subtext: item.english || (item.han_viet ? `[${item.han_viet}]` : undefined),
        isCorrect,
      };
    }
    if (mode === 'vi_to_ja') {
      return {
        id: item.id,
        text: item.kana,
        subtext: item.kanji || undefined,
        isCorrect,
      };
    }
    return {
      id: item.id,
      text: item.han_viet || item.vietnamese,
      subtext: item.vietnamese,
      isCorrect,
    };
  });
}

function formatIntervalLabel(secs: number): string {
  if (secs < 60) return `${secs}s`;
  return `${Math.round(secs / 60)}m`;
}

export const StandalonePopupView: React.FC = () => {
  const [config, setConfig] = useState<StandaloneConfig>(DEFAULT_STANDALONE_CONFIG);
  const [configLoaded, setConfigLoaded] = useState(false);

  const rawVocab = useMemo(() => getVocabByLessons(config.lessons), [config.lessons]);
  const pool = useMemo(
    () => getEligiblePool(rawVocab, config.quiz_mode),
    [rawVocab, config.quiz_mode]
  );

  const [queue, setQueue] = useState<DongDuVocabItem[]>(() => shuffleItems(pool));
  const [queueIndex, setQueueIndex] = useState(0);
  const [options, setOptions] = useState<QuizOption[]>(() =>
    buildOptions(queue[0] || null, pool, config.quiz_mode)
  );
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [showCardInfo, setShowCardInfo] = useState(false);
  const [streak, setStreak] = useState(0);
  const [popupTriggerCount, setPopupTriggerCount] = useState(0);

  const autoHideTimerRef = useRef<number | null>(null);

  const currentItem = queue[queueIndex] || queue[0] || null;

  // Load config.toml from Rust on mount
  useEffect(() => {
    void getStandaloneConfig().then((resp) => {
      setConfig(resp.config);
      setConfigLoaded(true);
    });
  }, []);

  // Apply theme and sound settings whenever config updates
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', config.theme);
    soundFx.setSoundEnabled(config.sound_effects);
  }, [config.theme, config.sound_effects]);

  // Rebuild queue when lesson selection or quiz mode changes
  useEffect(() => {
    const fresh = shuffleItems(pool);
    setQueue(fresh);
    setQueueIndex(0);
    setOptions(buildOptions(fresh[0] || null, pool, config.quiz_mode));
    setIsAnswered(false);
    setSelectedOptionId(null);
    setIsCorrect(false);
    setShowCardInfo(false);
  }, [pool, config.quiz_mode]);

  const advanceCard = useCallback(() => {
    if (autoHideTimerRef.current !== null) {
      window.clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
    setIsAnswered(false);
    setSelectedOptionId(null);
    setIsCorrect(false);
    setShowCardInfo(false);

    if (queue.length === 0 || queueIndex + 1 >= queue.length) {
      const fresh = shuffleItems(pool);
      setQueue(fresh);
      setQueueIndex(0);
      setOptions(buildOptions(fresh[0] || null, pool, config.quiz_mode));
    } else {
      const nextIdx = queueIndex + 1;
      setQueueIndex(nextIdx);
      setOptions(buildOptions(queue[nextIdx] || null, pool, config.quiz_mode));
    }
  }, [pool, queue, queueIndex, config.quiz_mode]);

  const advanceCardRef = useRef(advanceCard);
  advanceCardRef.current = advanceCard;

  // Listen to Rust Tauri events using stable refs
  useEffect(() => {
    let unlistenPopup: (() => void) | undefined;
    let unlistenConfig: (() => void) | undefined;
    let disposed = false;

    void onPopupTriggered(() => {
      setPopupTriggerCount((c) => c + 1);
      advanceCardRef.current();
    }).then((fn) => {
      if (disposed) fn();
      else unlistenPopup = fn;
    });

    void onConfigUpdated((resp) => {
      setConfig(resp.config);
    }).then((fn) => {
      if (disposed) fn();
      else unlistenConfig = fn;
    });

    return () => {
      disposed = true;
      unlistenPopup?.();
      unlistenConfig?.();
    };
  }, []);

  // Auto-speak 3x on new Japanese prompt card
  useEffect(() => {
    if (!configLoaded || !currentItem || !config.auto_speak) return;
    if (config.quiz_mode !== 'ja_to_vi' && config.quiz_mode !== 'kanji_hanviet') return;

    const text = currentItem.kana || currentItem.kanji || '';
    soundFx.speakJapaneseRepeated(text, 3);

    return () => {
      soundFx.cancelSpeech();
    };
  }, [configLoaded, currentItem, popupTriggerCount, config.auto_speak, config.quiz_mode]);

  const finishAndHide = useCallback(() => {
    if (autoHideTimerRef.current !== null) {
      window.clearTimeout(autoHideTimerRef.current);
      autoHideTimerRef.current = null;
    }
    soundFx.cancelSpeech();
    void finishCardAndSchedule(config.interval_secs);
  }, [config.interval_secs]);

  const handleSelectOption = useCallback(
    (opt: QuizOption) => {
      if (isAnswered || !currentItem) return;

      setSelectedOptionId(opt.id);
      setIsAnswered(true);
      setIsCorrect(opt.isCorrect);

      if (opt.isCorrect) {
        soundFx.playCorrectSound();
        const nextStreak = streak + 1;
        setStreak(nextStreak);
        if (nextStreak % 5 === 0) {
          soundFx.playStreakSound();
        }
        autoHideTimerRef.current = window.setTimeout(() => {
          finishAndHide();
        }, 1200);
      } else {
        soundFx.playIncorrectSound();
        setStreak(0);
        setQueue((prev) => {
          const insertIdx = Math.min(prev.length, queueIndex + 4);
          const next = [...prev];
          next.splice(insertIdx, 0, currentItem);
          return next;
        });
      }
    },
    [isAnswered, currentItem, streak, finishAndHide, queueIndex]
  );

  const handleToggleAutoSpeak = () => {
    const nextConfig: StandaloneConfig = { ...config, auto_speak: !config.auto_speak };
    if (!nextConfig.auto_speak) soundFx.cancelSpeech();
    setConfig(nextConfig);
    void saveStandaloneConfig(nextConfig);
  };

  // Keyboard shortcuts: 1-4 options, Space peek, R audio 3x, Esc hide
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key >= '1' && e.key <= '4' && !isAnswered) {
        const idx = Number(e.key) - 1;
        if (options[idx]) {
          e.preventDefault();
          handleSelectOption(options[idx]);
        }
      } else if (e.code === 'Space' && currentItem) {
        e.preventDefault();
        setShowCardInfo((p) => !p);
      } else if ((e.key === 'r' || e.key === 'R') && currentItem) {
        e.preventDefault();
        soundFx.speakJapaneseRepeated(currentItem.kana || currentItem.kanji || '', 3);
      } else if (e.key === 'Escape') {
        e.preventDefault();
        finishAndHide();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isAnswered, options, currentItem, handleSelectOption, finishAndHide]);

  const progressPct =
    queue.length > 0 ? Math.round((Math.min(queueIndex + 1, queue.length) / queue.length) * 100) : 0;

  return (
    <div className="pc-shell">
      <header className="pc-topbar">
        <div className="pc-topbar-group">
          <button
            type="button"
            className="pc-chip-btn"
            onClick={() => void openConfigPage()}
            title="Open Flashcard Config (/?mode=config)"
          >
            ⚙ {config.lessons.length === DONGDU_LESSONS.length ? 'All Lessons' : `L${config.lessons.join(',')}`}
          </button>

          <button
            type="button"
            className={`pc-chip-btn ${config.auto_speak ? 'active' : ''}`}
            onClick={handleToggleAutoSpeak}
            title="Toggle auto-speak 3x"
          >
            {config.auto_speak ? '🔊 3x' : '🔈 Off'}
          </button>
        </div>

        <div className="pc-topbar-group">
          <div className="pc-status-pill">
            <span>
              <strong>{Math.min(queueIndex + 1, queue.length)}</strong>/{queue.length}
            </span>
            <span>🔥 {streak}</span>
          </div>

          <button
            type="button"
            className="pc-hide-btn"
            onClick={finishAndHide}
            title={`Hide and show again in ${formatIntervalLabel(config.interval_secs)}`}
          >
            Hide ({formatIntervalLabel(config.interval_secs)})
          </button>
        </div>
      </header>

      <div className="pc-progress-track">
        <div className="pc-progress-fill" style={{ width: `${progressPct}%` }} />
      </div>

      <main className="pc-main">
        {currentItem ? (
          <div className="pc-card">
            <div
              className={`pc-word-target ${showCardInfo ? 'showing-info' : ''}`}
              onClick={() => setShowCardInfo((p) => !p)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  setShowCardInfo((p) => !p);
                }
              }}
              role="button"
              tabIndex={0}
              aria-label="Toggle word details"
            >
              {showCardInfo ? (
                <div className="pc-reveal">
                  <div className="pc-reveal-jp">
                    <span className="pc-reveal-kana">{currentItem.kana}</span>
                    {currentItem.kanji && (
                      <span className="pc-reveal-kanji">({currentItem.kanji})</span>
                    )}
                  </div>
                  <div className="pc-reveal-vi">{currentItem.vietnamese}</div>
                  {currentItem.english && (
                    <div className="pc-reveal-en">{currentItem.english}</div>
                  )}
                  {currentItem.han_viet && (
                    <div className="pc-reveal-hanviet">Hán-Việt: {currentItem.han_viet}</div>
                  )}
                  {currentItem.notes && (
                    <div className="pc-reveal-notes">💡 {currentItem.notes}</div>
                  )}
                </div>
              ) : (
                <>
                  {config.quiz_mode === 'ja_to_vi' && (
                    <>
                      <div className="pc-hiragana">{currentItem.kana}</div>
                      {currentItem.kanji && (
                        <div className="pc-kanji">{currentItem.kanji}</div>
                      )}
                    </>
                  )}

                  {config.quiz_mode === 'vi_to_ja' && (
                    <>
                      <div className="pc-meaning-prompt">{currentItem.vietnamese}</div>
                      {currentItem.english && (
                        <div className="pc-sub-hint">{currentItem.english}</div>
                      )}
                    </>
                  )}

                  {config.quiz_mode === 'kanji_hanviet' && (
                    <>
                      <div className="pc-hiragana">{currentItem.kana}</div>
                      {currentItem.kanji && (
                        <div className="pc-kanji">{currentItem.kanji}</div>
                      )}
                      <div className="pc-sub-hint">{currentItem.vietnamese}</div>
                    </>
                  )}
                </>
              )}

              <button
                type="button"
                className="pc-speak-btn"
                onClick={(e) => {
                  e.stopPropagation();
                  soundFx.speakJapaneseRepeated(currentItem.kana || currentItem.kanji || '', 3);
                }}
                title="Pronounce 3 times (R)"
                aria-label="Pronounce word"
              >
                🔊
              </button>
            </div>

            <div className="pc-options-grid">
              {options.map((opt, idx) => {
                let cls = 'pc-option-btn';
                if (isAnswered) {
                  if (opt.isCorrect) cls += ' correct';
                  else if (opt.id === selectedOptionId) cls += ' incorrect';
                  else cls += ' dimmed';
                }

                return (
                  <button
                    key={opt.id}
                    type="button"
                    className={cls}
                    onClick={() => handleSelectOption(opt)}
                    disabled={isAnswered}
                  >
                    <span className="pc-option-key">{idx + 1}</span>
                    <span className="pc-option-main">{opt.text}</span>
                    {opt.subtext && <span className="pc-option-sub">{opt.subtext}</span>}
                  </button>
                );
              })}
            </div>

            {isAnswered && (
              <div className={`pc-feedback ${isCorrect ? 'correct' : 'incorrect'}`}>
                <span className="pc-feedback-title">
                  {isCorrect
                    ? `✓ Correct! Next card in ${formatIntervalLabel(config.interval_secs)}`
                    : '✕ Not quite — this word will return soon'}
                </span>
                <div className="pc-feedback-answer">
                  <span className="jp">{currentItem.kana}</span>
                  {currentItem.kanji && <span> ({currentItem.kanji})</span>}
                  <span> — {currentItem.vietnamese}</span>
                  {currentItem.english && <span> • {currentItem.english}</span>}
                </div>
                {currentItem.notes && (
                  <div className="pc-feedback-notes">💡 {currentItem.notes}</div>
                )}
                <div className="pc-feedback-actions">
                  <button
                    type="button"
                    className="pc-btn-secondary"
                    onClick={advanceCard}
                  >
                    Do 1 More
                  </button>
                  <button
                    type="button"
                    className="pc-btn-primary"
                    onClick={finishAndHide}
                  >
                    Done (Hide {formatIntervalLabel(config.interval_secs)})
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : (
          <div className="pc-card">
            <p>No vocabulary matched the selected lessons.</p>
          </div>
        )}
      </main>
    </div>
  );
};
