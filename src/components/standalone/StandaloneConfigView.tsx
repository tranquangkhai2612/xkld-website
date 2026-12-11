import React, { useState, useEffect } from 'react';
import { DONGDU_LESSONS } from '../../data/dongduData';
import {
  DEFAULT_STANDALONE_CONFIG,
  getStandaloneConfig,
  openPopupPage,
  saveStandaloneConfig,
  type StandaloneConfig,
  type StandaloneQuizMode,
} from '../../utils/standaloneBridge';
import './standalone.css';

const INTERVAL_PRESETS = [
  { label: '10s (Test)', secs: 10 },
  { label: '5 min', secs: 300 },
  { label: '10 min', secs: 600 },
  { label: '15 min', secs: 900 },
  { label: '30 min', secs: 1800 },
  { label: '60 min', secs: 3600 },
];

export const StandaloneConfigView: React.FC = () => {
  const [config, setConfig] = useState<StandaloneConfig>(DEFAULT_STANDALONE_CONFIG);
  const [configPath, setConfigPath] = useState<string>('Loading...');
  const [customMinutes, setCustomMinutes] = useState<string>('5');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    void getStandaloneConfig().then((resp) => {
      setConfig(resp.config);
      setConfigPath(resp.config_path);
      setCustomMinutes(String(Math.max(1, Math.round(resp.config.interval_secs / 60))));
    });
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', config.theme);
  }, [config.theme]);

  const toggleLesson = (num: number) => {
    setErrorMsg(null);
    setConfig((prev) => {
      const exists = prev.lessons.includes(num);
      if (exists && prev.lessons.length === 1) {
        return prev;
      }
      const next = exists
        ? prev.lessons.filter((n) => n !== num)
        : [...prev.lessons, num].sort((a, b) => a - b);
      return { ...prev, lessons: next };
    });
  };

  const selectAllLessons = () => {
    setErrorMsg(null);
    setConfig((prev) => ({
      ...prev,
      lessons: DONGDU_LESSONS.map((l) => l.metadata.lesson),
    }));
  };

  const handleSelectInterval = (secs: number) => {
    setConfig((prev) => ({ ...prev, interval_secs: secs }));
    if (secs >= 60) {
      setCustomMinutes(String(Math.round(secs / 60)));
    }
  };

  const handleCustomMinutesChange = (val: string) => {
    setCustomMinutes(val);
    const parsed = Number(val);
    if (Number.isFinite(parsed) && parsed >= 1) {
      setConfig((prev) => ({ ...prev, interval_secs: Math.round(parsed * 60) }));
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSaving(true);
    try {
      await saveStandaloneConfig(config);
      await openPopupPage();
    } catch (err) {
      setErrorMsg(typeof err === 'string' ? err : 'Failed to save config.toml');
    } finally {
      setSaving(false);
    }
  };

  const totalSelectedWords = DONGDU_LESSONS.filter((l) =>
    config.lessons.includes(l.metadata.lesson)
  ).reduce((sum, l) => sum + l.vocabulary.length, 0);

  return (
    <div className="pc-shell">
      <form className="pc-config-card" onSubmit={(e) => void handleSave(e)}>
        <div className="pc-config-header">
          <h1 className="pc-config-title">⚙ Flashcard Config</h1>
          <button
            type="button"
            className="pc-btn-secondary"
            onClick={() => void openPopupPage()}
          >
            Back
          </button>
        </div>

        {/* Lessons Selection */}
        <div className="pc-config-section">
          <div className="pc-config-label-row">
            <span className="pc-config-label">
              Lessons ({totalSelectedWords} words selected)
            </span>
            <button type="button" className="pc-link-btn" onClick={selectAllLessons}>
              Select All
            </button>
          </div>
          <div className="pc-pill-group">
            {DONGDU_LESSONS.map((lesson) => {
              const num = lesson.metadata.lesson;
              const active = config.lessons.includes(num);
              return (
                <button
                  key={num}
                  type="button"
                  className={`pc-select-pill ${active ? 'active' : ''}`}
                  onClick={() => toggleLesson(num)}
                >
                  L{num} ({lesson.vocabulary.length})
                </button>
              );
            })}
          </div>
        </div>

        {/* Popup Frequency */}
        <div className="pc-config-section">
          <span className="pc-config-label">Frequency (Countdown After Finish)</span>
          <div className="pc-pill-group">
            {INTERVAL_PRESETS.map((preset) => (
              <button
                key={preset.secs}
                type="button"
                className={`pc-select-pill ${config.interval_secs === preset.secs ? 'active' : ''}`}
                onClick={() => handleSelectInterval(preset.secs)}
              >
                {preset.label}
              </button>
            ))}
          </div>
          <div className="pc-input-inline">
            <label htmlFor="custom-mins" className="pc-config-label">
              Custom (minutes):
            </label>
            <input
              id="custom-mins"
              type="number"
              min={1}
              max={180}
              className="pc-input pc-input-small"
              value={customMinutes}
              onChange={(e) => handleCustomMinutesChange(e.target.value)}
            />
          </div>
        </div>

        {/* Practice Mode */}
        <div className="pc-config-section">
          <span className="pc-config-label">Practice Mode</span>
          <div className="pc-pill-group">
            {(
              [
                { id: 'ja_to_vi', label: 'JA → Meaning' },
                { id: 'vi_to_ja', label: 'Meaning → JA' },
                { id: 'kanji_hanviet', label: 'Kanji ↔ Hán-Việt' },
              ] as { id: StandaloneQuizMode; label: string }[]
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                className={`pc-select-pill ${config.quiz_mode === m.id ? 'active' : ''}`}
                onClick={() => setConfig((p) => ({ ...p, quiz_mode: m.id }))}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>

        {/* Audio & Theme */}
        <div className="pc-config-section">
          <span className="pc-config-label">Audio & Appearance</span>
          <div className="pc-pill-group">
            <button
              type="button"
              className={`pc-select-pill ${config.auto_speak ? 'active' : ''}`}
              onClick={() => setConfig((p) => ({ ...p, auto_speak: !p.auto_speak }))}
            >
              {config.auto_speak ? '🔊 Auto-speak 3x: On' : '🔈 Auto-speak: Off'}
            </button>
            <button
              type="button"
              className={`pc-select-pill ${config.sound_effects ? 'active' : ''}`}
              onClick={() => setConfig((p) => ({ ...p, sound_effects: !p.sound_effects }))}
            >
              {config.sound_effects ? '🔔 SFX: On' : '🔕 SFX: Off'}
            </button>
            <button
              type="button"
              className={`pc-select-pill ${config.theme === 'zen-dark' ? 'active' : ''}`}
              onClick={() =>
                setConfig((p) => ({
                  ...p,
                  theme: p.theme === 'zen-light' ? 'zen-dark' : 'zen-light',
                }))
              }
            >
              {config.theme === 'zen-dark' ? '🌙 Dark' : '☀️ Light'}
            </button>
          </div>
        </div>

        {/* Website URL */}
        <div className="pc-config-section">
          <label htmlFor="site-url-input" className="pc-config-label">
            Website URL
          </label>
          <input
            id="site-url-input"
            type="url"
            className="pc-input"
            value={config.site_url}
            onChange={(e) => setConfig((p) => ({ ...p, site_url: e.target.value }))}
          />
        </div>

        {/* config.toml path */}
        <div className="pc-toml-path" title="Saved TOML config file path">
          <strong>config.toml:</strong> {configPath}
        </div>

        {errorMsg && <div className="pc-config-error">{errorMsg}</div>}

        <div className="pc-config-footer">
          <button type="submit" className="pc-btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Save & Show Flashcard'}
          </button>
        </div>
      </form>
    </div>
  );
};
