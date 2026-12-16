import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  Trash2,
  CheckCircle2,
  XCircle,
  MinusCircle,
  Clock,
  Bookmark,
  FileText,
  TrendingUp,
  RotateCcw,
} from 'lucide-react';
import {
  CbtAttempt,
  CbtMistakeTag,
  CbtSubject,
  CbtTest,
  CbtTheme,
} from '../../types/cbtVault';
import {
  formatDurationClock,
  generateAttemptAuditMarkdown,
} from '../../utils/cbtParser';
import { getCbtThemeTokens } from './themeStyles';
import { MathText } from './MathText';

interface PostTestAnalyticsProps {
  attempts: CbtAttempt[];
  tests: CbtTest[];
  selectedAttemptId: string | null;
  filterTestId: string | null;
  theme: CbtTheme;
  onSelectAttempt: (attemptId: string) => void;
  onClearTestFilter: () => void;
  onUpdateResponseMeta: (
    attemptId: string,
    questionId: string,
    updates: { mistakeTag?: CbtMistakeTag; personalNote?: string }
  ) => void;
  onDeleteAttempt: (attemptId: string) => void;
  onRetakeTest: (test: CbtTest) => void;
}

const MISTAKE_TAGS: CbtMistakeTag[] = [
  'Conceptual Gap',
  'Calculation / Sign Slip',
  'Time Trap',
  'Question Selection Error',
];

type ReviewFilter = 'all' | 'incorrect' | 'unattempted' | 'marked' | 'slow';

export function PostTestAnalytics({
  attempts,
  tests,
  selectedAttemptId,
  filterTestId,
  theme,
  onSelectAttempt,
  onClearTestFilter,
  onUpdateResponseMeta,
  onDeleteAttempt,
  onRetakeTest,
}: PostTestAnalyticsProps) {
  const t = getCbtThemeTokens(theme);

  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | CbtSubject>('ALL');

  const sortedAttempts = useMemo(() => {
    const base = filterTestId
      ? attempts.filter(a => a.testId === filterTestId)
      : attempts;
    return [...base].sort((a, b) => b.submittedAt - a.submittedAt);
  }, [attempts, filterTestId]);

  const activeAttempt = useMemo(() => {
    if (sortedAttempts.length === 0) return null;
    const found = sortedAttempts.find(a => a.id === selectedAttemptId);
    return found ?? sortedAttempts[0];
  }, [sortedAttempts, selectedAttemptId]);

  // Reset subject review filter when switching attempts
  useEffect(() => {
    setSubjectFilter('ALL');
  }, [activeAttempt?.id]);

  const activeTest = useMemo(() => {
    if (!activeAttempt) return undefined;
    return tests.find(item => item.id === activeAttempt.testId);
  }, [tests, activeAttempt]);

  // All attempts for the same test (for Retake Comparison)
  const sameTestAttempts = useMemo(() => {
    if (!activeAttempt) return [];
    return attempts
      .filter(a => a.testId === activeAttempt.testId)
      .sort((a, b) => a.submittedAt - b.submittedAt);
  }, [attempts, activeAttempt]);

  const filteredResponses = useMemo(() => {
    if (!activeAttempt) return [];
    return activeAttempt.responses.filter(r => {
      if (subjectFilter !== 'ALL' && r.subject !== subjectFilter) return false;
      if (reviewFilter === 'incorrect') return r.isAttempted && !r.isCorrect;
      if (reviewFilter === 'unattempted') return !r.isAttempted;
      if (reviewFilter === 'marked') return r.isMarked;
      if (reviewFilter === 'slow') return r.timeSpentSeconds > 120;
      return true;
    });
  }, [activeAttempt, reviewFilter, subjectFilter]);

  const handleExportMarkdown = () => {
    if (!activeAttempt) return;
    const md = generateAttemptAuditMarkdown(activeAttempt, activeTest);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const safeName = activeAttempt.testTitle.replace(/[^a-z0-9]+/gi, '_').toLowerCase();
    a.download = `${safeName}_mistake_audit.md`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  if (attempts.length === 0) {
    return (
      <div
        className="rounded-xl p-10 text-center space-y-2"
        style={{ background: t.surfaceBg, border: `1px solid ${t.border}` }}
      >
        <p className="text-sm font-semibold" style={{ color: t.textPrimary }}>
          No Custom CBT Attempts Logged Yet
        </p>
        <p className="text-xs" style={{ color: t.textMuted }}>
          Complete a practice test from the Test Library to inspect isolated scorecards, chapter
          breakdowns, and question-by-question mistake audits.
        </p>
      </div>
    );
  }

  if (!activeAttempt) {
    return (
      <div
        className="rounded-xl p-8 text-center space-y-3"
        style={{ background: t.surfaceBg, border: `1px solid ${t.border}` }}
      >
        <p className="text-xs" style={{ color: t.textMuted }}>
          No attempts found for the selected test filter.
        </p>
        <button
          type="button"
          onClick={onClearTestFilter}
          className="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
          style={{ background: t.accentBlue, color: '#FFFFFF' }}
        >
          Show All Vault Attempts
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Attempt Selector & History Strip */}
      <div
        className="rounded-xl p-4 space-y-3"
        style={{ background: t.surfaceBg, border: `1px solid ${t.border}` }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold" style={{ color: t.textPrimary }}>
              Saved Vault Attempts ({sortedAttempts.length})
            </h3>
            <p className="text-xs" style={{ color: t.textMuted }}>
              100% isolated from main mock test KPIs. Select any attempt to review or compare retakes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {filterTestId && (
              <button
                type="button"
                onClick={onClearTestFilter}
                className="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                style={{
                  background: t.secondaryBg,
                  border: `1px solid ${t.border}`,
                  color: t.textPrimary,
                }}
              >
                Show All Tests
              </button>
            )}
            {activeTest && (
              <button
                type="button"
                onClick={() => onRetakeTest(activeTest)}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer flex items-center gap-1.5"
                style={{ background: t.accentBlue, color: '#FFFFFF' }}
              >
                <RotateCcw size={12} />
                Retake Test
              </button>
            )}
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5"
              style={{
                background: t.secondaryBg,
                border: `1px solid ${t.border}`,
                color: t.textPrimary,
              }}
            >
              <Download size={13} />
              Export Audit (.md)
            </button>
          </div>
        </div>

        {/* Horizontal Attempt History Selector */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {sortedAttempts.map(att => {
            const isActive = att.id === activeAttempt.id;
            return (
              <button
                key={att.id}
                type="button"
                onClick={() => onSelectAttempt(att.id)}
                className="text-left px-3 py-2 rounded-lg shrink-0 cursor-pointer transition-colors min-w-[200px]"
                style={{
                  background: isActive
                    ? t.isLight
                      ? '#EFF6FF'
                      : 'rgba(37, 99, 235, 0.16)'
                    : t.secondaryBg,
                  border: `1px solid ${isActive ? t.accentBlue : t.border}`,
                }}
              >
                <p className="text-xs font-semibold truncate" style={{ color: t.textPrimary }}>
                  {att.testTitle}
                </p>
                <div
                  className="flex items-center justify-between gap-3 mt-1 font-mono text-[11px]"
                  style={{ color: t.textSecondary }}
                >
                  <span>
                    {att.totalScore}/{att.maxScore} ({att.accuracy.toFixed(0)}%)
                  </span>
                  <span style={{ color: t.textMuted }}>
                    {new Date(att.submittedAt).toLocaleDateString()}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Scorecard Overview */}
      <div
        className="rounded-xl p-5 space-y-4"
        style={{ background: t.surfaceBg, border: `1px solid ${t.border}` }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold" style={{ color: t.textPrimary }}>
              {activeAttempt.testTitle}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: t.textMuted }}>
              {activeAttempt.testType} · {activeAttempt.subjects.join(', ')} · Submitted{' '}
              {new Date(activeAttempt.submittedAt).toLocaleString()} ·{' '}
              {activeAttempt.untimed
                ? 'Untimed Mode'
                : `${activeAttempt.durationMinutes}m Timed`}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onDeleteAttempt(activeAttempt.id)}
            className="px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1"
            style={{
              background: t.secondaryBg,
              border: `1px solid ${t.border}`,
              color: t.isLight ? '#DC2626' : '#F87171',
            }}
            title="Delete this attempt from Custom Vault"
          >
            <Trash2 size={12} />
            Delete Attempt
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div
            className="p-3.5 rounded-lg"
            style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
          >
            <p className="text-[11px]" style={{ color: t.textMuted }}>
              Total Score
            </p>
            <p className="text-xl font-mono font-bold mt-1" style={{ color: t.textPrimary }}>
              {activeAttempt.totalScore}
              <span className="text-xs font-normal" style={{ color: t.textMuted }}>
                {' '}
                / {activeAttempt.maxScore}
              </span>
            </p>
          </div>

          <div
            className="p-3.5 rounded-lg"
            style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
          >
            <p className="text-[11px]" style={{ color: t.textMuted }}>
              Accuracy
            </p>
            <p className="text-xl font-mono font-bold mt-1" style={{ color: t.accentBlue }}>
              {activeAttempt.accuracy.toFixed(1)}%
            </p>
          </div>

          <div
            className="p-3.5 rounded-lg"
            style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
          >
            <p className="text-[11px]" style={{ color: t.textMuted }}>
              Attempted
            </p>
            <p className="text-xl font-mono font-bold mt-1" style={{ color: t.textPrimary }}>
              {activeAttempt.attemptedCount}
              <span className="text-xs font-normal" style={{ color: t.textMuted }}>
                {' '}
                / {activeAttempt.totalQuestions}
              </span>
            </p>
          </div>

          <div
            className="p-3.5 rounded-lg"
            style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
          >
            <p className="text-[11px]" style={{ color: t.textMuted }}>
              Correct
            </p>
            <p className="text-xl font-mono font-bold mt-1" style={{ color: '#16A34A' }}>
              {activeAttempt.correctCount}
            </p>
          </div>

          <div
            className="p-3.5 rounded-lg"
            style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
          >
            <p className="text-[11px]" style={{ color: t.textMuted }}>
              Incorrect / Unattempted
            </p>
            <p className="text-xl font-mono font-bold mt-1" style={{ color: '#DC2626' }}>
              {activeAttempt.incorrectCount}
              <span className="text-xs font-normal" style={{ color: t.textMuted }}>
                {' '}
                / {activeAttempt.unattemptedCount}
              </span>
            </p>
          </div>

          <div
            className="p-3.5 rounded-lg"
            style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
          >
            <p className="text-[11px]" style={{ color: t.textMuted }}>
              Total Time Taken
            </p>
            <p className="text-xl font-mono font-bold mt-1" style={{ color: t.textPrimary }}>
              {formatDurationClock(activeAttempt.totalTimeSeconds)}
            </p>
          </div>
        </div>
      </div>

      {/* Retake Comparison Table (when >= 2 attempts exist for the same test) */}
      {sameTestAttempts.length >= 2 && (
        <div
          className="rounded-xl overflow-hidden"
          style={{ background: t.surfaceBg, border: `1px solid ${t.border}` }}
        >
          <div
            className="px-4 py-3 flex items-center gap-2"
            style={{ background: t.secondaryBg, borderBottom: `1px solid ${t.border}` }}
          >
            <TrendingUp size={15} style={{ color: t.accentBlue }} />
            <h3 className="text-sm font-semibold" style={{ color: t.textPrimary }}>
              Retake Comparison ({sameTestAttempts.length} Attempts of {activeAttempt.testTitle})
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr
                  style={{
                    background: t.tableHeaderBg,
                    color: t.textSecondary,
                    borderBottom: `1px solid ${t.border}`,
                  }}
                >
                  <th className="text-left px-4 py-2.5 font-semibold">Attempt</th>
                  <th className="text-left px-4 py-2.5 font-semibold">Date</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Score</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Accuracy</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Correct / Wrong</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Time Taken</th>
                </tr>
              </thead>
              <tbody>
                {sameTestAttempts.map((att, idx) => {
                  const prev = idx > 0 ? sameTestAttempts[idx - 1] : null;
                  const delta = prev ? att.totalScore - prev.totalScore : 0;
                  const isCurrent = att.id === activeAttempt.id;
                  return (
                    <tr
                      key={att.id}
                      onClick={() => onSelectAttempt(att.id)}
                      className="cursor-pointer transition-colors"
                      style={{
                        borderBottom: `1px solid ${t.border}`,
                        background: isCurrent
                          ? t.isLight
                            ? '#EFF6FF'
                            : 'rgba(37, 99, 235, 0.12)'
                          : 'transparent',
                      }}
                    >
                      <td className="px-4 py-2.5 font-mono font-semibold" style={{ color: t.textPrimary }}>
                        Attempt #{idx + 1} {isCurrent ? '(Viewing)' : ''}
                      </td>
                      <td className="px-4 py-2.5 font-mono" style={{ color: t.textSecondary }}>
                        {new Date(att.submittedAt).toLocaleString()}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono font-bold" style={{ color: t.textPrimary }}>
                        {att.totalScore}/{att.maxScore}
                        {prev && delta !== 0 && (
                          <span
                            className="ml-1.5 text-[11px]"
                            style={{ color: delta > 0 ? '#16A34A' : '#DC2626' }}
                          >
                            ({delta > 0 ? `+${delta}` : delta})
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono" style={{ color: t.textSecondary }}>
                        {att.accuracy.toFixed(1)}%
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono" style={{ color: t.textSecondary }}>
                        {att.correctCount}C / {att.incorrectCount}W
                      </td>
                      <td className="px-4 py-2.5 text-right font-mono" style={{ color: t.textSecondary }}>
                        {formatDurationClock(att.totalTimeSeconds)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Subject-Wise Breakdown Table (Shown for 2- and 3-subject tests) */}
      {activeAttempt.subjectBreakdown.length >= 2 && (
        <div
          className="rounded-xl overflow-hidden"
          style={{ background: t.surfaceBg, border: `1px solid ${t.border}` }}
        >
          <div
            className="px-4 py-3"
            style={{ background: t.secondaryBg, borderBottom: `1px solid ${t.border}` }}
          >
            <h3 className="text-sm font-semibold" style={{ color: t.textPrimary }}>
              Subject-Wise Breakdown
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr
                  style={{
                    background: t.tableHeaderBg,
                    color: t.textSecondary,
                    borderBottom: `1px solid ${t.border}`,
                  }}
                >
                  <th className="text-left px-4 py-2.5 font-semibold">Subject</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Score</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Accuracy</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Correct</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Incorrect</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Skipped</th>
                  <th className="text-right px-4 py-2.5 font-semibold">Time Spent</th>
                </tr>
              </thead>
              <tbody>
                {activeAttempt.subjectBreakdown.map(sb => (
                  <tr key={sb.subject} style={{ borderBottom: `1px solid ${t.border}` }}>
                    <td className="px-4 py-2.5 font-semibold" style={{ color: t.textPrimary }}>
                      {sb.subject}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-bold" style={{ color: t.textPrimary }}>
                      {sb.score} / {sb.maxScore}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono" style={{ color: t.accentBlue }}>
                      {sb.accuracy.toFixed(1)}%
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono" style={{ color: '#16A34A' }}>
                      {sb.correct}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono" style={{ color: '#DC2626' }}>
                      {sb.incorrect}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono" style={{ color: t.textMuted }}>
                      {sb.unattempted}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono" style={{ color: t.textSecondary }}>
                      {formatDurationClock(sb.timeSpentSeconds)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Chapter-Wise Breakdown Table */}
      <div
        className="rounded-xl overflow-hidden"
        style={{ background: t.surfaceBg, border: `1px solid ${t.border}` }}
      >
        <div
          className="px-4 py-3"
          style={{ background: t.secondaryBg, borderBottom: `1px solid ${t.border}` }}
        >
          <h3 className="text-sm font-semibold" style={{ color: t.textPrimary }}>
            Chapter-Wise Breakdown
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr
                style={{
                  background: t.tableHeaderBg,
                  color: t.textSecondary,
                  borderBottom: `1px solid ${t.border}`,
                }}
              >
                <th className="text-left px-4 py-2.5 font-semibold">Chapter</th>
                <th className="text-left px-4 py-2.5 font-semibold">Subject</th>
                <th className="text-right px-4 py-2.5 font-semibold">Questions</th>
                <th className="text-right px-4 py-2.5 font-semibold">Correct</th>
                <th className="text-right px-4 py-2.5 font-semibold">Incorrect</th>
                <th className="text-right px-4 py-2.5 font-semibold">Accuracy</th>
                <th className="text-right px-4 py-2.5 font-semibold">Avg Time / Q</th>
              </tr>
            </thead>
            <tbody>
              {activeAttempt.chapterBreakdown.map(cb => (
                <tr
                  key={`${cb.subject}-${cb.chapter}`}
                  style={{ borderBottom: `1px solid ${t.border}` }}
                >
                  <td className="px-4 py-2.5 font-medium" style={{ color: t.textPrimary }}>
                    {cb.chapter}
                  </td>
                  <td className="px-4 py-2.5" style={{ color: t.textSecondary }}>
                    {cb.subject}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono" style={{ color: t.textPrimary }}>
                    {cb.totalQuestions}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono" style={{ color: '#16A34A' }}>
                    {cb.correct}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono" style={{ color: '#DC2626' }}>
                    {cb.incorrect}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono" style={{ color: t.textSecondary }}>
                    {cb.attempted > 0 ? `${cb.accuracy.toFixed(1)}%` : '—'}
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono" style={{ color: t.textSecondary }}>
                    {cb.avgTimeSeconds}s
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Question-by-Question Review & Error Tagging */}
      <div className="space-y-3">
        <div
          className="rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
          style={{ background: t.surfaceBg, border: `1px solid ${t.border}` }}
        >
          <div>
            <h3 className="text-sm font-semibold" style={{ color: t.textPrimary }}>
              Question-by-Question Review &amp; Mistake Audit ({filteredResponses.length})
            </h3>
            <p className="text-xs" style={{ color: t.textMuted }}>
              Inspect Trap &amp; Approach notes, tag root-cause errors, and add personal notes saved to this attempt.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Status Filter */}
            <div
              className="inline-flex flex-wrap p-0.5 rounded-lg"
              style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
            >
              {([
                { id: 'all', label: 'All' },
                { id: 'incorrect', label: 'Incorrect' },
                { id: 'unattempted', label: 'Unattempted' },
                { id: 'marked', label: 'Marked' },
                { id: 'slow', label: 'Slow (>120s)' },
              ] as const).map(f => {
                const active = reviewFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setReviewFilter(f.id)}
                    className="px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer"
                    style={{
                      background: active ? t.surfaceBg : 'transparent',
                      color: active ? t.textPrimary : t.textMuted,
                    }}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>

            {/* Subject Filter */}
            {activeAttempt.subjects.length > 1 && (
              <select
                value={subjectFilter}
                onChange={e => setSubjectFilter(e.target.value as 'ALL' | CbtSubject)}
                className="px-2.5 py-1.5 rounded-lg text-xs font-medium focus:outline-none"
                style={{
                  background: t.secondaryBg,
                  border: `1px solid ${t.border}`,
                  color: t.textPrimary,
                }}
              >
                <option value="ALL">All Subjects</option>
                {activeAttempt.subjects.map(s => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        {filteredResponses.length === 0 ? (
          <div
            className="rounded-xl p-8 text-center text-xs"
            style={{ background: t.surfaceBg, border: `1px solid ${t.border}`, color: t.textMuted }}
          >
            No questions match this filter.
          </div>
        ) : (
          <div className="space-y-3">
            {filteredResponses.map(rec => {
              const q = activeTest?.questions.find(
                item => item.id === rec.questionId || item.index === rec.questionIndex
              );
              return (
                <div
                  key={rec.questionId}
                  className="rounded-xl p-4 md:p-5 space-y-3.5"
                  style={{ background: t.surfaceBg, border: `1px solid ${t.border}` }}
                >
                  {/* Question Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-sm" style={{ color: t.textPrimary }}>
                        Q{rec.questionIndex}
                      </span>
                      <span style={{ color: t.textMuted }}>·</span>
                      <span className="font-semibold" style={{ color: t.textSecondary }}>
                        {rec.subject}
                      </span>
                      <span style={{ color: t.textMuted }}>·</span>
                      <span style={{ color: t.textSecondary }}>{rec.chapter}</span>
                      <span style={{ color: t.textMuted }}>·</span>
                      <span className="font-mono" style={{ color: t.textMuted }}>
                        {rec.type}
                      </span>
                      {rec.isMarked && (
                        <span
                          className="inline-flex items-center gap-1 font-medium"
                          style={{ color: '#7C3AED' }}
                        >
                          <Bookmark size={12} />
                          Marked
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3 text-xs font-mono">
                      <span
                        className="inline-flex items-center gap-1"
                        style={{
                          color: rec.timeSpentSeconds > 120 ? '#F59E0B' : t.textSecondary,
                        }}
                      >
                        <Clock size={12} />
                        {rec.timeSpentSeconds}s
                      </span>
                      <span
                        className="inline-flex items-center gap-1 font-bold"
                        style={{
                          color: !rec.isAttempted
                            ? t.textMuted
                            : rec.isCorrect
                            ? '#16A34A'
                            : '#DC2626',
                        }}
                      >
                        {!rec.isAttempted ? (
                          <MinusCircle size={13} />
                        ) : rec.isCorrect ? (
                          <CheckCircle2 size={13} />
                        ) : (
                          <XCircle size={13} />
                        )}
                        {rec.marksAwarded > 0 ? `+${rec.marksAwarded}` : rec.marksAwarded} /{' '}
                        {rec.maxMarks}
                      </span>
                    </div>
                  </div>

                  {/* Prompt & Options (if test definition still exists in vault) */}
                  {q ? (
                    <div className="space-y-2.5">
                      <div className="text-sm" style={{ color: t.textPrimary }}>
                        <MathText text={q.prompt} theme={theme} />
                      </div>
                      {q.type === 'MCQ' && q.options && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {q.options.map((optText, i) => {
                            const val = String(i + 1);
                            const isCorrectOpt = val === rec.correctAnswer;
                            const isUserOpt = val === rec.userAnswer;
                            let borderCol = t.border;
                            let bgCol = t.secondaryBg;
                            if (isCorrectOpt) {
                              borderCol = '#16A34A';
                              bgCol = t.isLight ? '#DCFCE7' : 'rgba(22, 163, 74, 0.14)';
                            } else if (isUserOpt && !rec.isCorrect) {
                              borderCol = '#DC2626';
                              bgCol = t.isLight ? '#FEE2E2' : 'rgba(220, 38, 38, 0.14)';
                            }
                            return (
                              <div
                                key={val}
                                className="px-3 py-2 rounded-lg text-xs flex items-start gap-2"
                                style={{ background: bgCol, border: `1px solid ${borderCol}` }}
                              >
                                <span className="font-mono font-bold shrink-0">({val})</span>
                                <div className="min-w-0 flex-1" style={{ color: t.textPrimary }}>
                                  <MathText text={optText} theme={theme} />
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs italic" style={{ color: t.textMuted }}>
                      Original test definition was deleted; showing saved response telemetry.
                    </p>
                  )}

                  {/* User Answer vs Correct Answer */}
                  <div
                    className="flex flex-wrap items-center gap-4 px-3.5 py-2.5 rounded-lg text-xs font-mono"
                    style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
                  >
                    <span>
                      <span style={{ color: t.textMuted }}>Your Response: </span>
                      <strong
                        style={{
                          color: !rec.isAttempted
                            ? t.textMuted
                            : rec.isCorrect
                            ? '#16A34A'
                            : '#DC2626',
                        }}
                      >
                        {rec.userAnswer || 'Unattempted'}
                      </strong>
                    </span>
                    <span>
                      <span style={{ color: t.textMuted }}>Correct Answer: </span>
                      <strong style={{ color: '#16A34A' }}>{rec.correctAnswer}</strong>
                    </span>
                  </div>

                  {/* Trap & Approach */}
                  {(q?.trap || q?.approach) && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {q.trap && (
                        <div
                          className="p-3 rounded-lg space-y-1"
                          style={{
                            background: t.isLight ? '#FFFBEB' : 'rgba(245, 158, 11, 0.08)',
                            border: `1px solid ${
                              t.isLight ? '#FDE68A' : 'rgba(245, 158, 11, 0.25)'
                            }`,
                          }}
                        >
                          <p
                            className="font-semibold uppercase tracking-wide text-[10px]"
                            style={{ color: t.isLight ? '#B45309' : '#FBBF24' }}
                          >
                            Trap
                          </p>
                          <div style={{ color: t.textPrimary }}>
                            <MathText text={q.trap} theme={theme} />
                          </div>
                        </div>
                      )}
                      {q.approach && (
                        <div
                          className="p-3 rounded-lg space-y-1"
                          style={{
                            background: t.isLight ? '#F0FDF4' : 'rgba(16, 185, 129, 0.08)',
                            border: `1px solid ${
                              t.isLight ? '#BBF7D0' : 'rgba(16, 185, 129, 0.25)'
                            }`,
                          }}
                        >
                          <p
                            className="font-semibold uppercase tracking-wide text-[10px]"
                            style={{ color: t.isLight ? '#15803D' : '#34D399' }}
                          >
                            Approach
                          </p>
                          <div style={{ color: t.textPrimary }}>
                            <MathText text={q.approach} theme={theme} />
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Interactive Mistake Tags & Personal Notes */}
                  <div
                    className="pt-3 space-y-2.5"
                    style={{ borderTop: `1px solid ${t.border}` }}
                  >
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] font-semibold mr-1" style={{ color: t.textMuted }}>
                        Error Tag:
                      </span>
                      {MISTAKE_TAGS.map(tag => {
                        const active = rec.mistakeTag === tag;
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() =>
                              onUpdateResponseMeta(activeAttempt.id, rec.questionId, {
                                mistakeTag: active ? undefined : tag,
                              })
                            }
                            className="px-2.5 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors"
                            style={{
                              background: active ? t.accentBlue : t.secondaryBg,
                              color: active ? '#FFFFFF' : t.textSecondary,
                              border: `1px solid ${active ? t.accentBlue : t.border}`,
                            }}
                          >
                            {tag}
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-start gap-2">
                      <FileText size={13} className="mt-2 shrink-0" style={{ color: t.textMuted }} />
                      <textarea
                        rows={2}
                        value={rec.personalNote ?? ''}
                        onChange={e =>
                          onUpdateResponseMeta(activeAttempt.id, rec.questionId, {
                            personalNote: e.target.value,
                          })
                        }
                        placeholder="Add personal takeaway or revision note for this question (saved directly to this attempt)..."
                        className="w-full px-3 py-1.5 rounded-lg text-xs resize-y focus:outline-none"
                        style={{
                          background: t.inputBg,
                          border: `1px solid ${t.inputBorder}`,
                          color: t.textPrimary,
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
