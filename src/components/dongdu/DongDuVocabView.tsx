import React, { useState } from 'react';
import type { VocabStudyMode } from '../../types/vocabulary';
import { DONGDU_LESSONS, getLesson } from '../../data/dongduData';
import { VocabQuiz } from './VocabQuiz';
import { VocabList } from './VocabList';
import { VocabNumbersDrill } from './VocabNumbersDrill';
import './dongdu.css';

export const DongDuVocabView: React.FC = () => {
  const [selectedLessonNum, setSelectedLessonNum] = useState<number>(1);
  const [activeStudyMode, setActiveStudyMode] = useState<VocabStudyMode>('quiz');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const currentLesson = getLesson(selectedLessonNum);
  const categoryIds = new Set(currentLesson.categories.map((c) => c.id));
  const hasBasicNumbers = categoryIds.has('numbers') || categoryIds.has('age_counters');
  const hasLargeNumbers = categoryIds.has('numbers_large') || categoryIds.has('floor_counters');
  const hasNumbersDrill = hasBasicNumbers || hasLargeNumbers;

  const handleSelectLesson = (lessonNum: number) => {
    const nextLesson = getLesson(lessonNum);
    const nextCats = new Set(nextLesson.categories.map((c) => c.id));
    const nextHasDrill =
      nextCats.has('numbers') ||
      nextCats.has('age_counters') ||
      nextCats.has('numbers_large') ||
      nextCats.has('floor_counters');

    setSelectedLessonNum(lessonNum);
    setSelectedCategory('all');
    if (!nextHasDrill && activeStudyMode === 'numbers') {
      setActiveStudyMode('quiz');
    }
  };

  return (
    <div className="dongdu-vocab-view">
      <div className="dongdu-vocab-layout">
        {/* Left Sidebar: List of Lesson Cards */}
        <aside className="dongdu-lessons-sidebar" aria-label="Lesson list">
          <div className="lesson-cards-list" role="tablist" aria-label="Select lesson">
            {DONGDU_LESSONS.map((lesson) => {
              const isSelected = lesson.metadata.lesson === selectedLessonNum;
              return (
                <button
                  key={lesson.metadata.lesson}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  className={`lesson-nav-card ${isSelected ? 'active' : ''}`}
                  onClick={() => handleSelectLesson(lesson.metadata.lesson)}
                >
                  <div className="lesson-card-top-row">
                    <div className="lesson-badge-cluster">
                      <span className="lesson-tag-pill">Lesson {lesson.metadata.lesson}</span>
                      <span className="lesson-jp-badge">第{lesson.metadata.lesson}課</span>
                    </div>
                    <span className="lesson-word-counter">{lesson.vocabulary.length} words</span>
                  </div>

                  <h4 className="lesson-card-heading">
                    {lesson.metadata.title
                      .replace(/^Từ vựng Tiếng Nhật\s*/i, '')
                      .replace(/\s*\(Nhật ngữ Đông Du\)$/i, '')}
                  </h4>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Right Main Panel */}
        <section className="dongdu-main-panel" aria-label="Lesson content">
          {/* Sub Navigation Modes */}
          <div className="vocab-subnav" role="tablist">
            <button
              type="button"
              className={`vocab-subnav-btn ${activeStudyMode === 'quiz' ? 'active' : ''}`}
              onClick={() => setActiveStudyMode('quiz')}
            >
              <span className="subnav-icon">⚔️</span>
              <span className="subnav-text">Practice Dojo</span>
            </button>

            <button
              type="button"
              className={`vocab-subnav-btn ${activeStudyMode === 'list' ? 'active' : ''}`}
              onClick={() => setActiveStudyMode('list')}
            >
              <span className="subnav-icon">📖</span>
              <span className="subnav-text">Vocabulary List</span>
            </button>

            {hasNumbersDrill && (
              <button
                type="button"
                className={`vocab-subnav-btn ${activeStudyMode === 'numbers' ? 'active' : ''}`}
                onClick={() => setActiveStudyMode('numbers')}
              >
                <span className="subnav-icon">🔢</span>
                <span className="subnav-text">
                  {hasLargeNumbers ? 'Large Numbers & Floors' : 'Numbers & Counters'}
                </span>
              </button>
            )}
          </div>

          {/* Active Sub-Mode View */}
          <div className="vocab-mode-body">
            {activeStudyMode === 'quiz' && (
              <VocabQuiz
                key={currentLesson.metadata.lesson}
                vocabList={currentLesson.vocabulary}
                categories={currentLesson.categories}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
              />
            )}

            {activeStudyMode === 'list' && (
              <VocabList
                key={currentLesson.metadata.lesson}
                vocabList={currentLesson.vocabulary}
                categories={currentLesson.categories}
                selectedCategory={selectedCategory}
                onSelectCategory={setSelectedCategory}
              />
            )}

            {activeStudyMode === 'numbers' && hasNumbersDrill && (
              <VocabNumbersDrill
                key={currentLesson.metadata.lesson}
                vocabList={currentLesson.vocabulary}
              />
            )}
          </div>
        </section>
      </div>
    </div>
  );
};
