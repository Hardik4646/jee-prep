import { useCallback, useMemo, useState } from 'react';
import { Sun, Moon, BookOpen, BarChart3, ShieldAlert } from 'lucide-react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import {
  CbtAttempt,
  CbtDraftState,
  CbtMistakeTag,
  CbtTest,
  CbtTheme,
} from '../types/cbtVault';
import { getCbtThemeTokens } from './cbtVault/themeStyles';
import { TestLibrary } from './cbtVault/TestLibrary';
import { ExamRunner } from './cbtVault/ExamRunner';
import { PostTestAnalytics } from './cbtVault/PostTestAnalytics';

type VaultTab = 'library' | 'analytics';

interface ActiveSession {
  test: CbtTest;
  untimed: boolean;
  resumeDraft: CbtDraftState | null;
}

export function CustomCbtVault() {
  // Strictly isolated localStorage keys — zero overlap with main mock test analytics
  const [tests, setTests] = useLocalStorage<CbtTest[]>('custom_cbt_vault_tests_v1', []);
  const [attempts, setAttempts] = useLocalStorage<CbtAttempt[]>(
    'custom_cbt_vault_attempts_v1',
    []
  );
  const [draft, setDraft, clearDraft] = useLocalStorage<CbtDraftState | null>(
    'custom_cbt_vault_draft_v1',
    null
  );
  const [theme, setTheme] = useLocalStorage<CbtTheme>(
    'custom_cbt_vault_theme_v1',
    'nta-light'
  );

  const [activeTab, setActiveTab] = useState<VaultTab>('library');
  const [activeSession, setActiveSession] = useState<ActiveSession | null>(null);
  const [selectedAttemptId, setSelectedAttemptId] = useState<string | null>(null);
  const [filterTestId, setFilterTestId] = useState<string | null>(null);

  const safeTests = useMemo(() => (Array.isArray(tests) ? tests : []), [tests]);
  const safeAttempts = useMemo(
    () => (Array.isArray(attempts) ? attempts : []),
    [attempts]
  );
  const safeTheme: CbtTheme = theme === 'dark' ? 'dark' : 'nta-light';
  const t = getCbtThemeTokens(safeTheme);

  const toggleTheme = useCallback(() => {
    setTheme(prev => (prev === 'nta-light' ? 'dark' : 'nta-light'));
  }, [setTheme]);

  const handleAddTests = useCallback(
    (newTests: CbtTest[]) => {
      setTests(prev => {
        const list = Array.isArray(prev) ? prev : [];
        const existingIds = new Set(list.map(item => item.id));
        const deduped = newTests.filter(item => !existingIds.has(item.id));
        return [...deduped, ...list];
      });
    },
    [setTests]
  );

  const handleDeleteTest = useCallback(
    (testId: string) => {
      setTests(prev => (Array.isArray(prev) ? prev.filter(item => item.id !== testId) : []));
      if (draft && draft.testId === testId) {
        clearDraft();
      }
    },
    [setTests, draft, clearDraft]
  );

  const handleStartTest = useCallback(
    (test: CbtTest, untimed: boolean) => {
      clearDraft();
      setActiveSession({
        test,
        untimed,
        resumeDraft: null,
      });
    },
    [clearDraft]
  );

  const handleResumeDraft = useCallback(() => {
    if (!draft) return;
    const foundTest = safeTests.find(item => item.id === draft.testId);
    if (!foundTest) {
      clearDraft();
      return;
    }
    setActiveSession({
      test: foundTest,
      untimed: draft.untimed,
      resumeDraft: draft,
    });
  }, [draft, safeTests, clearDraft]);

  const handleSaveDraft = useCallback(
    (nextDraft: CbtDraftState) => {
      setDraft(nextDraft);
    },
    [setDraft]
  );

  const handleCompleteAttempt = useCallback(
    (attempt: CbtAttempt) => {
      clearDraft();
      setAttempts(prev => {
        const list = Array.isArray(prev) ? prev : [];
        return [attempt, ...list];
      });
      setActiveSession(null);
      setFilterTestId(null);
      setSelectedAttemptId(attempt.id);
      setActiveTab('analytics');
    },
    [clearDraft, setAttempts]
  );

  const handleUpdateResponseMeta = useCallback(
    (
      attemptId: string,
      questionId: string,
      updates: { mistakeTag?: CbtMistakeTag; personalNote?: string }
    ) => {
      setAttempts(prev => {
        const list = Array.isArray(prev) ? prev : [];
        return list.map(att => {
          if (att.id !== attemptId) return att;
          return {
            ...att,
            responses: att.responses.map(r => {
              if (r.questionId !== questionId) return r;
              return {
                ...r,
                ...updates,
              };
            }),
          };
        });
      });
    },
    [setAttempts]
  );

  const handleDeleteAttempt = useCallback(
    (attemptId: string) => {
      setAttempts(prev =>
        Array.isArray(prev) ? prev.filter(att => att.id !== attemptId) : []
      );
      if (selectedAttemptId === attemptId) {
        setSelectedAttemptId(null);
      }
    },
    [setAttempts, selectedAttemptId]
  );

  const handleImportVaultData = useCallback(
    (importedTests: CbtTest[], importedAttempts: CbtAttempt[]) => {
      if (importedTests.length > 0) {
        setTests(prev => {
          const list = Array.isArray(prev) ? prev : [];
          const existingIds = new Set(list.map(x => x.id));
          const merged = [...list];
          for (const item of importedTests) {
            if (!existingIds.has(item.id)) {
              existingIds.add(item.id);
              merged.push(item);
            }
          }
          return merged;
        });
      }
      if (importedAttempts.length > 0) {
        setAttempts(prev => {
          const list = Array.isArray(prev) ? prev : [];
          const existingIds = new Set(list.map(x => x.id));
          const merged = [...list];
          for (const item of importedAttempts) {
            if (!existingIds.has(item.id)) {
              existingIds.add(item.id);
              merged.push(item);
            }
          }
          return merged;
        });
      }
    },
    [setTests, setAttempts]
  );

  if (activeSession) {
    return (
      <ExamRunner
        test={activeSession.test}
        initialDraft={activeSession.resumeDraft}
        untimed={activeSession.untimed}
        theme={safeTheme}
        onToggleTheme={toggleTheme}
        onSaveDraft={handleSaveDraft}
        onCompleteAttempt={handleCompleteAttempt}
        onExitWithoutSubmit={() => setActiveSession(null)}
      />
    );
  }

  return (
    <div
      className="rounded-2xl p-4 md:p-6 space-y-5 transition-colors"
      style={{
        background: t.pageBg,
        border: `1px solid ${t.border}`,
        color: t.textPrimary,
      }}
    >
      {/* Module Header & Dual Theme Switcher */}
      <div
        className="rounded-xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3"
        style={{
          background: t.headerBg,
          color: t.headerText,
        }}
      >
        <div>
          <h1 className="text-lg font-bold tracking-tight">
            Custom CBT Practice Test &amp; Vault
          </h1>
          <p className="text-xs opacity-80 flex items-center gap-1.5 mt-0.5">
            <ShieldAlert size={12} />
            Isolated practice sandbox · Zero impact on main mock test KPIs or ledger
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Dual Theme Switcher */}
          <div
            className="inline-flex items-center p-0.5 rounded-lg"
            style={{ background: 'rgba(255, 255, 255, 0.12)' }}
          >
            <button
              type="button"
              onClick={() => setTheme('nta-light')}
              className="px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer flex items-center gap-1.5 transition-colors"
              style={{
                background: safeTheme === 'nta-light' ? '#FFFFFF' : 'transparent',
                color: safeTheme === 'nta-light' ? '#1E3A8A' : '#E2E8F0',
              }}
            >
              <Sun size={12} />
              NTA Light
            </button>
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className="px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer flex items-center gap-1.5 transition-colors"
              style={{
                background: safeTheme === 'dark' ? '#1E293B' : 'transparent',
                color: safeTheme === 'dark' ? '#F8FAFC' : '#E2E8F0',
              }}
            >
              <Moon size={12} />
              Dark
            </button>
          </div>
        </div>
      </div>

      {/* Sub-Navigation Tabs */}
      <div
        className="flex items-center gap-6 px-1"
        style={{ borderBottom: `1px solid ${t.border}` }}
      >
        <button
          type="button"
          onClick={() => setActiveTab('library')}
          className="pb-2.5 text-xs md:text-sm font-semibold cursor-pointer flex items-center gap-2 border-b-2 transition-colors"
          style={{
            borderColor: activeTab === 'library' ? t.accentBlue : 'transparent',
            color: activeTab === 'library' ? t.textPrimary : t.textMuted,
          }}
        >
          <BookOpen size={14} />
          Test Library &amp; Import ({safeTests.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('analytics')}
          className="pb-2.5 text-xs md:text-sm font-semibold cursor-pointer flex items-center gap-2 border-b-2 transition-colors"
          style={{
            borderColor: activeTab === 'analytics' ? t.accentBlue : 'transparent',
            color: activeTab === 'analytics' ? t.textPrimary : t.textMuted,
          }}
        >
          <BarChart3 size={14} />
          Analytics &amp; Mistake Audit ({safeAttempts.length})
        </button>
      </div>

      {activeTab === 'library' ? (
        <TestLibrary
          tests={safeTests}
          attempts={safeAttempts}
          draft={draft}
          theme={safeTheme}
          onAddTests={handleAddTests}
          onDeleteTest={handleDeleteTest}
          onStartTest={handleStartTest}
          onResumeDraft={handleResumeDraft}
          onDiscardDraft={clearDraft}
          onViewTestAnalytics={testId => {
            setFilterTestId(testId);
            setSelectedAttemptId(null);
            setActiveTab('analytics');
          }}
          onImportVaultData={handleImportVaultData}
        />
      ) : (
        <PostTestAnalytics
          attempts={safeAttempts}
          tests={safeTests}
          selectedAttemptId={selectedAttemptId}
          filterTestId={filterTestId}
          theme={safeTheme}
          onSelectAttempt={id => setSelectedAttemptId(id)}
          onClearTestFilter={() => setFilterTestId(null)}
          onUpdateResponseMeta={handleUpdateResponseMeta}
          onDeleteAttempt={handleDeleteAttempt}
          onRetakeTest={test => handleStartTest(test, false)}
        />
      )}
    </div>
  );
}
