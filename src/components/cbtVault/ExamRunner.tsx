import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Clock,
  Info,
  Sun,
  Moon,
  ChevronLeft,
  ChevronRight,
  Bookmark,
  Eraser,
  Send,
  LayoutGrid,
  X,
  Delete,
  CheckCircle2,
  PauseCircle,
} from 'lucide-react';
import {
  CbtAttempt,
  CbtDraftState,
  CbtPaletteStatus,
  CbtQuestion,
  CbtSubject,
  CbtTest,
  CbtTheme,
} from '../../types/cbtVault';
import { buildCbtAttempt, formatDurationClock } from '../../utils/cbtParser';
import { getCbtThemeTokens } from './themeStyles';
import { MathText } from './MathText';

interface ExamRunnerProps {
  test: CbtTest;
  initialDraft?: CbtDraftState | null;
  untimed: boolean;
  theme: CbtTheme;
  onToggleTheme: () => void;
  onSaveDraft: (draft: CbtDraftState) => void;
  onCompleteAttempt: (attempt: CbtAttempt) => void;
  onExitWithoutSubmit: () => void;
}

function sanitizeNumericalValue(raw: string): string {
  let out = '';
  let hasDot = false;
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    if (ch >= '0' && ch <= '9') {
      out += ch;
    } else if (ch === '-' && out.length === 0) {
      out += '-';
    } else if (ch === '.' && !hasDot) {
      hasDot = true;
      out += '.';
    }
  }
  return out;
}

function getPaletteStatus(
  q: CbtQuestion,
  responses: Record<string, string>,
  visited: Record<string, boolean>,
  marked: Record<string, boolean>
): CbtPaletteStatus {
  const hasResp = (responses[q.id] ?? '').trim().length > 0;
  const isMarked = Boolean(marked[q.id]);
  const isVisited = Boolean(visited[q.id]);

  if (!isVisited && !hasResp && !isMarked) return 'not-visited';
  if (isMarked && hasResp) return 'answered-marked';
  if (isMarked) return 'marked';
  if (hasResp) return 'answered';
  return 'not-answered';
}

export function ExamRunner({
  test,
  initialDraft,
  untimed,
  theme,
  onToggleTheme,
  onSaveDraft,
  onCompleteAttempt,
  onExitWithoutSubmit,
}: ExamRunnerProps) {
  const t = getCbtThemeTokens(theme);
  const questions = test.questions;
  const initialIndex =
    initialDraft &&
    initialDraft.currentQuestionIndex >= 0 &&
    initialDraft.currentQuestionIndex < questions.length
      ? initialDraft.currentQuestionIndex
      : 0;

  const [currentIdx, setCurrentIdx] = useState<number>(initialIndex);
  const [responses, setResponses] = useState<Record<string, string>>(
    () => initialDraft?.responses ?? {}
  );
  const [visited, setVisited] = useState<Record<string, boolean>>(() => {
    const base = { ...(initialDraft?.visited ?? {}) };
    if (questions[initialIndex]) base[questions[initialIndex].id] = true;
    return base;
  });
  const [marked, setMarked] = useState<Record<string, boolean>>(
    () => initialDraft?.marked ?? {}
  );
  const [questionTimes, setQuestionTimes] = useState<Record<string, number>>(
    () => initialDraft?.questionTimes ?? {}
  );

  const [remainingSeconds, setRemainingSeconds] = useState<number>(() =>
    initialDraft
      ? initialDraft.remainingSeconds
      : test.durationMinutes * 60
  );
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(() =>
    initialDraft ? initialDraft.elapsedSeconds : 0
  );
  const [startedAt] = useState<number>(() => initialDraft?.startedAt ?? Date.now());

  const [paletteScope, setPaletteScope] = useState<'subject' | 'all'>('subject');
  const [mobilePaletteOpen, setMobilePaletteOpen] = useState(false);
  const [showInfoModal, setShowInfoModal] = useState(false);
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [isTabHidden, setIsTabHidden] = useState(false);

  const currentQuestion = questions[currentIdx];
  const activeSubject: CbtSubject = currentQuestion?.subject ?? test.subjects[0];

  const submittedRef = useRef(false);
  const lastGlobalTickRef = useRef<number>(Date.now());
  const lastQuestionTickRef = useRef<number>(Date.now());

  // Latest state refs for clean interval auto-save and auto-submit without re-creating timers constantly
  const latestStateRef = useRef({
    currentIdx,
    responses,
    visited,
    marked,
    questionTimes,
    remainingSeconds,
    elapsedSeconds,
  });
  latestStateRef.current = {
    currentIdx,
    responses,
    visited,
    marked,
    questionTimes,
    remainingSeconds,
    elapsedSeconds,
  };

  // Mark current question as visited whenever index changes
  useEffect(() => {
    const q = questions[currentIdx];
    if (!q) return;
    setVisited(prev => (prev[q.id] ? prev : { ...prev, [q.id]: true }));
    lastQuestionTickRef.current = Date.now();
  }, [currentIdx, questions]);

  const performSubmit = useCallback(() => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    const st = latestStateRef.current;
    const attempt = buildCbtAttempt({
      test,
      untimed,
      startedAt,
      totalTimeSeconds: st.elapsedSeconds,
      responses: st.responses,
      marked: st.marked,
      questionTimes: st.questionTimes,
    });
    onCompleteAttempt(attempt);
  }, [test, untimed, startedAt, onCompleteAttempt]);

  // Global timer + per-question stopwatch using Date.now() deltas + visibilitychange pause
  useEffect(() => {
    lastGlobalTickRef.current = Date.now();
    lastQuestionTickRef.current = Date.now();

    const handleVisibility = () => {
      if (document.hidden) {
        // Flush accumulated delta before pausing per-question stopwatch
        const now = Date.now();
        const qDelta = Math.floor((now - lastQuestionTickRef.current) / 1000);
        const qId = questions[latestStateRef.current.currentIdx]?.id;
        if (qId && qDelta > 0) {
          setQuestionTimes(prev => ({
            ...prev,
            [qId]: (prev[qId] ?? 0) + qDelta,
          }));
        }
        setIsTabHidden(true);
      } else {
        lastQuestionTickRef.current = Date.now();
        lastGlobalTickRef.current = Date.now();
        setIsTabHidden(false);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);

    const interval = window.setInterval(() => {
      if (submittedRef.current) return;
      const now = Date.now();

      // Per-question stopwatch pauses when document is hidden
      if (!document.hidden) {
        const qDeltaMs = now - lastQuestionTickRef.current;
        if (qDeltaMs >= 1000) {
          const qDeltaSec = Math.floor(qDeltaMs / 1000);
          lastQuestionTickRef.current += qDeltaSec * 1000;
          const qId = questions[latestStateRef.current.currentIdx]?.id;
          if (qId) {
            setQuestionTimes(prev => ({
              ...prev,
              [qId]: (prev[qId] ?? 0) + qDeltaSec,
            }));
          }
        }
      } else {
        lastQuestionTickRef.current = now;
      }

      // Global exam clock using Date.now() delta
      const gDeltaMs = now - lastGlobalTickRef.current;
      if (gDeltaMs >= 1000) {
        const gDeltaSec = Math.floor(gDeltaMs / 1000);
        lastGlobalTickRef.current += gDeltaSec * 1000;

        setElapsedSeconds(prev => prev + gDeltaSec);

        if (!untimed) {
          setRemainingSeconds(prev => {
            const next = Math.max(0, prev - gDeltaSec);
            if (next === 0) {
              // Auto-submit cleanly on timeout
              window.setTimeout(() => performSubmit(), 0);
            }
            return next;
          });
        }
      }
    }, 500);

    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [questions, untimed, performSubmit]);

  // Crash-proof auto-save every 5 seconds to custom_cbt_vault_draft_v1
  const buildDraftPayload = useCallback((): CbtDraftState => {
    const st = latestStateRef.current;
    return {
      testId: test.id,
      testTitle: test.title,
      untimed,
      startedAt,
      lastSavedAt: Date.now(),
      remainingSeconds: st.remainingSeconds,
      elapsedSeconds: st.elapsedSeconds,
      currentQuestionIndex: st.currentIdx,
      responses: st.responses,
      visited: st.visited,
      marked: st.marked,
      questionTimes: st.questionTimes,
    };
  }, [test.id, test.title, untimed, startedAt]);

  useEffect(() => {
    // Save initial snapshot immediately on mount
    onSaveDraft(buildDraftPayload());

    const saveInterval = window.setInterval(() => {
      if (!submittedRef.current) {
        onSaveDraft(buildDraftPayload());
      }
    }, 5000);

    const handleBeforeUnload = () => {
      if (!submittedRef.current) {
        onSaveDraft(buildDraftPayload());
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.clearInterval(saveInterval);
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
  }, [buildDraftPayload, onSaveDraft]);

  const goToQuestion = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= questions.length) return;
      setCurrentIdx(idx);
      setMobilePaletteOpen(false);
    },
    [questions.length]
  );

  const switchSubjectTab = (subj: CbtSubject) => {
    const firstIdx = questions.findIndex(q => q.subject === subj);
    if (firstIdx !== -1) {
      goToQuestion(firstIdx);
    }
  };

  const setAnswer = useCallback((qId: string, val: string) => {
    setResponses(prev => ({ ...prev, [qId]: val }));
  }, []);

  const handleClearResponse = useCallback(() => {
    if (!currentQuestion) return;
    setResponses(prev => {
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
    setMarked(prev => {
      if (!prev[currentQuestion.id]) return prev;
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
  }, [currentQuestion]);

  const handleSaveAndNext = useCallback(() => {
    if (!currentQuestion) return;
    setMarked(prev => {
      if (!prev[currentQuestion.id]) return prev;
      const next = { ...prev };
      delete next[currentQuestion.id];
      return next;
    });
    const nextIdx = currentIdx + 1 < questions.length ? currentIdx + 1 : 0;
    goToQuestion(nextIdx);
  }, [currentQuestion, currentIdx, questions.length, goToQuestion]);

  const handleMarkAndNext = useCallback(() => {
    if (!currentQuestion) return;
    setMarked(prev => ({ ...prev, [currentQuestion.id]: true }));
    const nextIdx = currentIdx + 1 < questions.length ? currentIdx + 1 : 0;
    goToQuestion(nextIdx);
  }, [currentQuestion, currentIdx, questions.length, goToQuestion]);

  const handlePrevious = useCallback(() => {
    if (currentIdx > 0) {
      goToQuestion(currentIdx - 1);
    }
  }, [currentIdx, goToQuestion]);

  // Keyboard shortcuts (auto-disabled when focused on numerical input, textarea, select, or modal open)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (showInfoModal || showSubmitModal) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      const isInputFocused =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isInputFocused) return;
      if (!currentQuestion) return;

      const key = e.key.toLowerCase();
      if (currentQuestion.type === 'MCQ' && (key === '1' || key === '2' || key === '3' || key === '4')) {
        e.preventDefault();
        setAnswer(currentQuestion.id, key);
        return;
      }
      if (key === 'n') {
        e.preventDefault();
        handleSaveAndNext();
      } else if (key === 'p') {
        e.preventDefault();
        handlePrevious();
      } else if (key === 'm') {
        e.preventDefault();
        handleMarkAndNext();
      } else if (key === 'c') {
        e.preventDefault();
        handleClearResponse();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    currentQuestion,
    showInfoModal,
    showSubmitModal,
    setAnswer,
    handleSaveAndNext,
    handlePrevious,
    handleMarkAndNext,
    handleClearResponse,
  ]);

  // Keypad handlers for Section B NUMERICAL
  const handleKeypadPress = (token: string) => {
    if (!currentQuestion || currentQuestion.type !== 'NUMERICAL') return;
    const cur = responses[currentQuestion.id] ?? '';
    if (token === 'CLEAR') {
      setAnswer(currentQuestion.id, '');
      return;
    }
    if (token === 'BACK') {
      setAnswer(currentQuestion.id, cur.slice(0, -1));
      return;
    }
    if (token === '-') {
      if (cur.length === 0) setAnswer(currentQuestion.id, '-');
      return;
    }
    if (token === '.') {
      if (!cur.includes('.')) {
        setAnswer(currentQuestion.id, cur === '' || cur === '-' ? `${cur}0.` : `${cur}.`);
      }
      return;
    }
    // Digit 0-9
    setAnswer(currentQuestion.id, sanitizeNumericalValue(cur + token));
  };

  // Palette Summary Counts
  const summary = useMemo(() => {
    const counts: Record<CbtPaletteStatus, number> = {
      'not-visited': 0,
      'not-answered': 0,
      answered: 0,
      marked: 0,
      'answered-marked': 0,
    };
    questions.forEach(q => {
      counts[getPaletteStatus(q, responses, visited, marked)]++;
    });
    return counts;
  }, [questions, responses, visited, marked]);

  // Filtered questions for Palette (respecting Subject vs All toggle)
  const paletteSections = useMemo(() => {
    const scoped =
      paletteScope === 'all' || test.subjects.length <= 1
        ? questions
        : questions.filter(q => q.subject === activeSubject);

    const mcq = scoped.filter(q => q.type === 'MCQ');
    const num = scoped.filter(q => q.type === 'NUMERICAL');
    return { mcq, num };
  }, [questions, paletteScope, test.subjects.length, activeSubject]);

  const currentResp = currentQuestion ? responses[currentQuestion.id] ?? '' : '';
  const currentQTime = currentQuestion ? questionTimes[currentQuestion.id] ?? 0 : 0;

  const renderPaletteButton = (q: CbtQuestion) => {
    const globalIdx = questions.findIndex(item => item.id === q.id);
    const status = getPaletteStatus(q, responses, visited, marked);
    const isCurrent = globalIdx === currentIdx;

    let bg = t.isLight ? '#E2E8F0' : '#1E293B';
    let color = t.isLight ? '#334155' : '#CBD5E1';
    let border = t.isLight ? '#CBD5E1' : '#334155';
    let borderRadius = '6px';

    if (status === 'not-answered') {
      bg = '#DC2626';
      color = '#FFFFFF';
      border = '#B91C1C';
      borderRadius = '6px 6px 12px 12px';
    } else if (status === 'answered') {
      bg = '#16A34A';
      color = '#FFFFFF';
      border = '#15803D';
      borderRadius = '12px 12px 6px 6px';
    } else if (status === 'marked' || status === 'answered-marked') {
      bg = '#7C3AED';
      color = '#FFFFFF';
      border = '#6D28D9';
      borderRadius = '9999px';
    }

    return (
      <button
        key={q.id}
        type="button"
        onClick={() => goToQuestion(globalIdx)}
        className="relative w-9 h-9 text-xs font-mono font-bold flex items-center justify-center cursor-pointer transition-transform active:scale-95"
        style={{
          background: bg,
          color,
          border: `1.5px solid ${isCurrent ? (t.isLight ? '#0F172A' : '#F8FAFC') : border}`,
          borderRadius,
          boxShadow: isCurrent
            ? t.isLight
              ? '0 0 0 2px rgba(37, 99, 235, 0.45)'
              : '0 0 0 2px rgba(96, 165, 250, 0.65)'
            : 'none',
        }}
        title={`Q${q.index} (${q.subject} · ${q.type})`}
      >
        {q.index}
        {status === 'answered-marked' && (
          <span
            className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2"
            style={{
              background: '#22C55E',
              borderColor: t.surfaceBg,
            }}
            title="Answered & Marked for Review (counted toward evaluation)"
          />
        )}
      </button>
    );
  };

  const paletteContent = (
    <div className="flex flex-col h-full">
      {/* Legend */}
      <div
        className="p-3 grid grid-cols-2 gap-x-2 gap-y-2 text-[11px]"
        style={{
          background: t.secondaryBg,
          borderBottom: `1px solid ${t.border}`,
          color: t.textSecondary,
        }}
      >
        <div className="flex items-center gap-2">
          <span
            className="w-5 h-5 rounded-t-lg rounded-b flex items-center justify-center font-mono text-[10px] font-bold text-white shrink-0"
            style={{ background: '#16A34A' }}
          >
            {summary.answered}
          </span>
          <span className="truncate">Answered</span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="w-5 h-5 rounded-t rounded-b-lg flex items-center justify-center font-mono text-[10px] font-bold text-white shrink-0"
            style={{ background: '#DC2626' }}
          >
            {summary['not-answered']}
          </span>
          <span className="truncate">Not Answered</span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="w-5 h-5 rounded flex items-center justify-center font-mono text-[10px] font-bold shrink-0"
            style={{
              background: t.isLight ? '#E2E8F0' : '#1E293B',
              color: t.isLight ? '#334155' : '#CBD5E1',
              border: `1px solid ${t.borderStrong}`,
            }}
          >
            {summary['not-visited']}
          </span>
          <span className="truncate">Not Visited</span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="w-5 h-5 rounded-full flex items-center justify-center font-mono text-[10px] font-bold text-white shrink-0"
            style={{ background: '#7C3AED' }}
          >
            {summary.marked}
          </span>
          <span className="truncate">Marked</span>
        </div>
        <div className="col-span-2 flex items-center gap-2">
          <span
            className="relative w-5 h-5 rounded-full flex items-center justify-center font-mono text-[10px] font-bold text-white shrink-0"
            style={{ background: '#7C3AED' }}
          >
            {summary['answered-marked']}
            <span
              className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full"
              style={{ background: '#22C55E' }}
            />
          </span>
          <span>Answered & Marked (Evaluated)</span>
        </div>
      </div>

      {/* Palette Scope Toggle (Subject vs All) */}
      {test.subjects.length > 1 && (
        <div
          className="px-3 py-2 flex items-center justify-between gap-2"
          style={{ borderBottom: `1px solid ${t.border}` }}
        >
          <span className="text-[11px] font-semibold" style={{ color: t.textMuted }}>
            Palette View
          </span>
          <div
            className="inline-flex p-0.5 rounded-md"
            style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
          >
            <button
              type="button"
              onClick={() => setPaletteScope('subject')}
              className="px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer"
              style={{
                background: paletteScope === 'subject' ? t.surfaceBg : 'transparent',
                color: paletteScope === 'subject' ? t.textPrimary : t.textMuted,
              }}
            >
              {activeSubject}
            </button>
            <button
              type="button"
              onClick={() => setPaletteScope('all')}
              className="px-2 py-0.5 rounded text-[11px] font-medium cursor-pointer"
              style={{
                background: paletteScope === 'all' ? t.surfaceBg : 'transparent',
                color: paletteScope === 'all' ? t.textPrimary : t.textMuted,
              }}
            >
              All ({questions.length})
            </button>
          </div>
        </div>
      )}

      {/* Question Grid grouped by Section A (MCQ) and Section B (Numerical) */}
      <div className="flex-1 overflow-y-auto p-3 space-y-4">
        {paletteSections.mcq.length > 0 && (
          <div className="space-y-2">
            <p
              className="text-[11px] font-semibold uppercase tracking-wide"
              style={{ color: t.textMuted }}
            >
              Section A · MCQ ({paletteSections.mcq.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {paletteSections.mcq.map(renderPaletteButton)}
            </div>
          </div>
        )}

        {paletteSections.num.length > 0 && (
          <div className="space-y-2">
            <p
              className="text-[11px] font-semibold uppercase tracking-wide"
              style={{ color: t.textMuted }}
            >
              Section B · Numerical ({paletteSections.num.length})
            </p>
            <div className="flex flex-wrap gap-2">
              {paletteSections.num.map(renderPaletteButton)}
            </div>
          </div>
        )}
      </div>

      {/* Submit Action */}
      <div
        className="p-3"
        style={{
          borderTop: `1px solid ${t.border}`,
          background: t.secondaryBg,
        }}
      >
        <button
          type="button"
          onClick={() => setShowSubmitModal(true)}
          className="w-full py-2.5 px-4 rounded-lg text-xs font-bold text-white cursor-pointer flex items-center justify-center gap-2 transition-opacity hover:opacity-95"
          style={{ background: '#16A34A' }}
        >
          <Send size={13} />
          Submit Exam
        </button>
      </div>
    </div>
  );

  if (!currentQuestion) {
    return null;
  }

  const currentMarking =
    currentQuestion.type === 'MCQ' ? test.markingMCQ : test.markingNumerical;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-hidden"
      style={{ background: t.pageBg, color: t.textPrimary }}
    >
      {/* Classic NTA Top Header */}
      <header
        className="px-3 md:px-5 py-2.5 flex items-center justify-between gap-3 shrink-0"
        style={{ background: t.headerBg, color: t.headerText }}
      >
        <div className="min-w-0 flex items-center gap-3">
          <button
            type="button"
            onClick={() => {
              onSaveDraft(buildDraftPayload());
              onExitWithoutSubmit();
            }}
            className="px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1 cursor-pointer shrink-0"
            title="Save progress & return to Vault"
          >
            <ChevronLeft size={14} />
            <span className="hidden sm:inline">Save & Exit</span>
          </button>
          <div className="min-w-0">
            <h1 className="text-sm md:text-base font-bold truncate">{test.title}</h1>
            <p className="text-[11px] opacity-80 truncate">
              {test.testType} · {test.subjects.join(' / ')}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isTabHidden && (
            <span className="hidden md:inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-500/20 text-amber-200 text-[11px]">
              <PauseCircle size={12} />
              Paused
            </span>
          )}

          {/* Global Timer */}
          <div
            className="px-3 py-1.5 rounded-md font-mono text-xs md:text-sm font-bold flex items-center gap-1.5"
            style={{
              background:
                !untimed && remainingSeconds <= 300
                  ? 'rgba(220, 38, 38, 0.85)'
                  : 'rgba(255, 255, 255, 0.14)',
            }}
          >
            <Clock size={14} />
            <span>
              {untimed
                ? `${formatDurationClock(elapsedSeconds)} (Untimed)`
                : formatDurationClock(remainingSeconds)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowInfoModal(true)}
            className="px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            title="View Test Info & Syllabus"
          >
            <Info size={14} />
            <span className="hidden md:inline">View Test Info / Syllabus</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            className="px-2.5 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
            title="Switch Standard NTA Light / Dark Theme"
          >
            {theme === 'nta-light' ? <Moon size={14} /> : <Sun size={14} />}
            <span className="hidden sm:inline">
              {theme === 'nta-light' ? 'Dark' : 'NTA Light'}
            </span>
          </button>

          {/* Mobile Drawer Trigger (< 1024px) */}
          <button
            type="button"
            onClick={() => setMobilePaletteOpen(true)}
            className="lg:hidden px-2.5 py-1.5 rounded bg-white/15 hover:bg-white/25 text-xs font-semibold flex items-center gap-1 cursor-pointer"
          >
            <LayoutGrid size={14} />
            <span>Palette</span>
          </button>
        </div>
      </header>

      {/* Dynamic Subject Navigation Tabs (when 2 or 3 subjects) */}
      {test.subjects.length > 1 && (
        <div
          className="px-3 md:px-5 py-2 flex items-center gap-2 overflow-x-auto shrink-0"
          style={{
            background: t.secondaryBg,
            borderBottom: `1px solid ${t.border}`,
          }}
        >
          <span className="text-[11px] font-semibold uppercase tracking-wide shrink-0 mr-1" style={{ color: t.textMuted }}>
            Subjects:
          </span>
          {test.subjects.map(subj => {
            const isActive = activeSubject === subj;
            const subjQs = questions.filter(q => q.subject === subj);
            const subjAnswered = subjQs.filter(
              q => (responses[q.id] ?? '').trim().length > 0
            ).length;
            return (
              <button
                key={subj}
                type="button"
                onClick={() => switchSubjectTab(subj)}
                className="px-3.5 py-1.5 rounded-md text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors flex items-center gap-2"
                style={{
                  background: isActive ? t.accentBlue : t.surfaceBg,
                  color: isActive ? '#FFFFFF' : t.textSecondary,
                  border: `1px solid ${isActive ? t.accentBlue : t.border}`,
                }}
              >
                <span>{subj}</span>
                <span
                  className="font-mono text-[11px]"
                  style={{ opacity: isActive ? 0.9 : 0.7 }}
                >
                  {subjAnswered}/{subjQs.length}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Main Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left: Question Canvas */}
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          {/* Question Sub-Header */}
          <div
            className="px-4 md:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 shrink-0"
            style={{
              background: t.surfaceBg,
              borderBottom: `1px solid ${t.border}`,
            }}
          >
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono text-sm font-bold" style={{ color: t.textPrimary }}>
                Question {currentQuestion.index} of {questions.length}
              </span>
              <span style={{ color: t.textMuted }}>·</span>
              <span className="font-semibold" style={{ color: t.accentBlue }}>
                {currentQuestion.type === 'MCQ'
                  ? 'Section A (MCQ)'
                  : 'Section B (Numerical)'}
              </span>
              <span style={{ color: t.textMuted }}>·</span>
              <span style={{ color: t.textSecondary }}>
                {currentQuestion.subject} — {currentQuestion.chapter}
              </span>
            </div>

            <div className="flex items-center gap-3 text-xs font-mono">
              <span style={{ color: t.isLight ? '#15803D' : '#4ADE80' }}>
                +{currentMarking.correct} / -{currentMarking.incorrect}
              </span>
              <span style={{ color: t.textMuted }}>|</span>
              <span style={{ color: t.textSecondary }}>
                Q Time: {formatDurationClock(currentQTime)}
              </span>
            </div>
          </div>

          {/* Scrollable Question Stem + Options / Numerical Keypad */}
          <div
            className="flex-1 overflow-y-auto p-4 md:p-7"
            style={{ background: t.surfaceBg }}
          >
            <div className="max-w-3xl space-y-6">
              {/* Question Prompt */}
              <div
                className="text-sm md:text-[15.5px] leading-relaxed"
                style={{ color: t.textPrimary }}
              >
                <MathText text={currentQuestion.prompt} theme={theme} />
              </div>

              {/* Section A: MCQ Options */}
              {currentQuestion.type === 'MCQ' && currentQuestion.options && (
                <div className="space-y-2.5">
                  {currentQuestion.options.map((optText, idx) => {
                    const optVal = String(idx + 1);
                    const selected = currentResp === optVal;
                    return (
                      <button
                        key={optVal}
                        type="button"
                        onClick={() => setAnswer(currentQuestion.id, optVal)}
                        className="w-full text-left p-3.5 rounded-lg flex items-start gap-3 cursor-pointer transition-colors"
                        style={{
                          background: selected
                            ? t.isLight
                              ? '#EFF6FF'
                              : 'rgba(37, 99, 235, 0.16)'
                            : t.elevatedBg,
                          border: `1.5px solid ${
                            selected ? t.accentBlue : t.border
                          }`,
                        }}
                      >
                        <span
                          className="w-6 h-6 rounded-full flex items-center justify-center font-mono text-xs font-bold shrink-0 mt-0.5"
                          style={{
                            background: selected ? t.accentBlue : t.surfaceBg,
                            color: selected ? '#FFFFFF' : t.textSecondary,
                            border: `1px solid ${selected ? t.accentBlue : t.borderStrong}`,
                          }}
                        >
                          {optVal}
                        </span>
                        <div className="flex-1 min-w-0 text-sm" style={{ color: t.textPrimary }}>
                          <MathText text={optText} theme={theme} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Section B: Numerical Input + Virtual Keypad */}
              {currentQuestion.type === 'NUMERICAL' && (
                <div
                  className="max-w-sm p-4 rounded-xl space-y-3"
                  style={{
                    background: t.secondaryBg,
                    border: `1px solid ${t.border}`,
                  }}
                >
                  <div className="space-y-1.5">
                    <label
                      htmlFor="cbt-numerical-input"
                      className="block text-xs font-semibold"
                      style={{ color: t.textSecondary }}
                    >
                      Enter Numerical Answer
                    </label>
                    <input
                      id="cbt-numerical-input"
                      type="text"
                      inputMode="decimal"
                      value={currentResp}
                      onChange={e =>
                        setAnswer(
                          currentQuestion.id,
                          sanitizeNumericalValue(e.target.value)
                        )
                      }
                      placeholder="Type or use keypad below..."
                      className="w-full px-3.5 py-2.5 rounded-lg font-mono text-base font-bold focus:outline-none"
                      style={{
                        background: t.inputBg,
                        border: `1.5px solid ${t.accentBlue}`,
                        color: t.textPrimary,
                      }}
                    />
                  </div>

                  {/* Virtual Keypad */}
                  <div className="grid grid-cols-3 gap-2">
                    {['7', '8', '9', '4', '5', '6', '1', '2', '3', '-', '0', '.'].map(
                      keyVal => (
                        <button
                          key={keyVal}
                          type="button"
                          onClick={() => handleKeypadPress(keyVal)}
                          className="py-2.5 rounded-lg font-mono text-sm font-bold cursor-pointer active:scale-95 transition-transform"
                          style={{
                            background: t.surfaceBg,
                            border: `1px solid ${t.border}`,
                            color: t.textPrimary,
                          }}
                        >
                          {keyVal}
                        </button>
                      )
                    )}
                    <button
                      type="button"
                      onClick={() => handleKeypadPress('BACK')}
                      className="col-span-2 py-2.5 rounded-lg text-xs font-semibold cursor-pointer flex items-center justify-center gap-1.5"
                      style={{
                        background: t.surfaceBg,
                        border: `1px solid ${t.border}`,
                        color: t.textSecondary,
                      }}
                    >
                      <Delete size={14} />
                      Backspace
                    </button>
                    <button
                      type="button"
                      onClick={() => handleKeypadPress('CLEAR')}
                      className="py-2.5 rounded-lg text-xs font-semibold cursor-pointer"
                      style={{
                        background: t.surfaceBg,
                        border: `1px solid ${t.border}`,
                        color: t.isLight ? '#DC2626' : '#F87171',
                      }}
                    >
                      Clear
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Bottom Action Bar */}
          <div
            className="px-3 md:px-6 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0"
            style={{
              background: t.secondaryBg,
              borderTop: `1px solid ${t.border}`,
            }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleSaveAndNext}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer flex items-center gap-1.5"
                style={{ background: '#16A34A' }}
              >
                <CheckCircle2 size={13} />
                Save & Next <span className="hidden sm:inline opacity-75 font-mono">(N)</span>
              </button>

              <button
                type="button"
                onClick={handleMarkAndNext}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer flex items-center gap-1.5"
                style={{ background: '#7C3AED' }}
              >
                <Bookmark size={13} />
                Mark & Next <span className="hidden sm:inline opacity-75 font-mono">(M)</span>
              </button>

              <button
                type="button"
                onClick={handleClearResponse}
                className="px-3 py-2 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5"
                style={{
                  background: t.surfaceBg,
                  border: `1px solid ${t.border}`,
                  color: t.textSecondary,
                }}
              >
                <Eraser size={13} />
                Clear <span className="hidden sm:inline opacity-75 font-mono">(C)</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePrevious}
                disabled={currentIdx === 0}
                className="px-3 py-2 rounded-lg text-xs font-medium cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-1"
                style={{
                  background: t.surfaceBg,
                  border: `1px solid ${t.border}`,
                  color: t.textPrimary,
                }}
              >
                <ChevronLeft size={13} />
                Previous <span className="hidden sm:inline opacity-75 font-mono">(P)</span>
              </button>

              <button
                type="button"
                onClick={() => goToQuestion(currentIdx + 1 < questions.length ? currentIdx + 1 : 0)}
                className="px-3 py-2 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1"
                style={{
                  background: t.surfaceBg,
                  border: `1px solid ${t.border}`,
                  color: t.textPrimary,
                }}
              >
                Next
                <ChevronRight size={13} />
              </button>
            </div>
          </div>
        </div>

        {/* Desktop Right-Hand Question Palette (>= 1024px) */}
        <aside
          className="hidden lg:flex w-80 shrink-0 flex-col"
          style={{
            background: t.surfaceBg,
            borderLeft: `1px solid ${t.border}`,
          }}
        >
          {paletteContent}
        </aside>
      </div>

      {/* Mobile / Narrow Viewport Slide-Over Question Palette (< 1024px) */}
      {mobilePaletteOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex justify-end"
          style={{ background: 'rgba(0, 0, 0, 0.55)' }}
          onClick={() => setMobilePaletteOpen(false)}
        >
          <div
            className="w-80 max-w-[88vw] h-full flex flex-col"
            style={{ background: t.surfaceBg, borderLeft: `1px solid ${t.border}` }}
            onClick={e => e.stopPropagation()}
          >
            <div
              className="px-4 py-3 flex items-center justify-between"
              style={{ background: t.headerBg, color: t.headerText }}
            >
              <span className="text-xs font-bold uppercase tracking-wide">
                Question Palette
              </span>
              <button
                type="button"
                onClick={() => setMobilePaletteOpen(false)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                aria-label="Close palette"
              >
                <X size={16} />
              </button>
            </div>
            <div className="flex-1 min-h-0">{paletteContent}</div>
          </div>
        </div>
      )}

      {/* Test Info / Syllabus Modal */}
      {showInfoModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0, 0, 0, 0.65)', backdropFilter: 'blur(4px)' }}
          onClick={() => setShowInfoModal(false)}
        >
          <div
            className="w-full max-w-lg rounded-xl overflow-hidden"
            style={{ background: t.surfaceBg, border: `1px solid ${t.border}` }}
            onClick={e => e.stopPropagation()}
          >
            <div
              className="px-5 py-3.5 flex items-center justify-between"
              style={{ background: t.headerBg, color: t.headerText }}
            >
              <h3 className="text-sm font-bold">Test Info &amp; Syllabus</h3>
              <button
                type="button"
                onClick={() => setShowInfoModal(false)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs max-h-[75vh] overflow-y-auto">
              <div>
                <p className="font-bold text-sm" style={{ color: t.textPrimary }}>
                  {test.title}
                </p>
                <p className="mt-1 font-mono" style={{ color: t.textMuted }}>
                  {test.testType} · {test.subjects.join(', ')} · {test.durationMinutes} min
                </p>
                <p className="mt-1 font-mono" style={{ color: t.textSecondary }}>
                  MCQ: +{test.markingMCQ.correct}/-{test.markingMCQ.incorrect} · Numerical: +
                  {test.markingNumerical.correct}/-{test.markingNumerical.incorrect}
                </p>
              </div>

              {test.syllabusRaw && (
                <div
                  className="p-3 rounded-lg space-y-1"
                  style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
                >
                  <p className="font-semibold" style={{ color: t.textPrimary }}>
                    Syllabus
                  </p>
                  <p className="whitespace-pre-line leading-relaxed" style={{ color: t.textSecondary }}>
                    {test.syllabusRaw}
                  </p>
                </div>
              )}

              <div
                className="p-3 rounded-lg space-y-1"
                style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
              >
                <p className="font-semibold" style={{ color: t.textPrimary }}>
                  Instructions &amp; Shortcuts
                </p>
                <MathText text={test.instructions} theme={theme} />
                <p className="pt-2 font-mono text-[11px]" style={{ color: t.textMuted }}>
                  Shortcuts: 1–4 Select Option · N Save &amp; Next · P Previous · M Mark &amp; Next · C Clear
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Submit Confirmation Modal */}
      {showSubmitModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0, 0, 0, 0.65)', backdropFilter: 'blur(4px)' }}
          onClick={() => setShowSubmitModal(false)}
        >
          <div
            className="w-full max-w-md rounded-xl overflow-hidden"
            style={{ background: t.surfaceBg, border: `1px solid ${t.border}` }}
            onClick={e => e.stopPropagation()}
          >
            <div
              className="px-5 py-3.5 flex items-center justify-between"
              style={{ background: t.headerBg, color: t.headerText }}
            >
              <h3 className="text-sm font-bold">Confirm Test Submission</h3>
              <button
                type="button"
                onClick={() => setShowSubmitModal(false)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X size={16} />
              </button>
            </div>
            <div className="p-5 space-y-4 text-xs">
              <p style={{ color: t.textSecondary }}>
                Review your response summary before final evaluation. Questions marked{' '}
                <strong>Answered &amp; Marked for Review</strong> are counted toward evaluation.
              </p>

              <div className="grid grid-cols-2 gap-2.5 font-mono">
                <div
                  className="p-3 rounded-lg"
                  style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
                >
                  <p style={{ color: t.textMuted }}>Evaluated (Ans + Ans/M)</p>
                  <p className="text-base font-bold mt-0.5" style={{ color: '#16A34A' }}>
                    {summary.answered + summary['answered-marked']} / {questions.length}
                  </p>
                </div>
                <div
                  className="p-3 rounded-lg"
                  style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
                >
                  <p style={{ color: t.textMuted }}>Not Answered</p>
                  <p className="text-base font-bold mt-0.5" style={{ color: '#DC2626' }}>
                    {summary['not-answered']}
                  </p>
                </div>
                <div
                  className="p-3 rounded-lg"
                  style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
                >
                  <p style={{ color: t.textMuted }}>Marked Only</p>
                  <p className="text-base font-bold mt-0.5" style={{ color: '#7C3AED' }}>
                    {summary.marked}
                  </p>
                </div>
                <div
                  className="p-3 rounded-lg"
                  style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
                >
                  <p style={{ color: t.textMuted }}>Not Visited</p>
                  <p className="text-base font-bold mt-0.5" style={{ color: t.textPrimary }}>
                    {summary['not-visited']}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowSubmitModal(false)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer"
                  style={{
                    background: t.secondaryBg,
                    border: `1px solid ${t.border}`,
                    color: t.textSecondary,
                  }}
                >
                  Return to Exam
                </button>
                <button
                  type="button"
                  onClick={performSubmit}
                  className="px-4 py-2 rounded-lg text-xs font-bold text-white cursor-pointer flex items-center gap-1.5"
                  style={{ background: '#16A34A' }}
                >
                  <Send size={13} />
                  Confirm &amp; Submit
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
