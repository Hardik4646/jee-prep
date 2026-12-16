import { useMemo, useRef, useState } from 'react';
import {
  Download,
  Copy,
  Check,
  Upload,
  Play,
  Trash2,
  FilePlus2,
  AlertCircle,
  CheckCircle2,
  Clock,
  BookOpen,
  BarChart2,
  RotateCcw,
  FolderArchive,
  X,
  Sparkles,
} from 'lucide-react';
import {
  CbtAttempt,
  CbtDraftState,
  CbtSubject,
  CbtTest,
  CbtTheme,
} from '../../types/cbtVault';
import {
  AI_GENERATION_PROMPT,
  STANDARD_CBT_TEMPLATE,
  formatDurationClock,
  parseCbtTestText,
  sanitizeCbtAttemptJson,
  sanitizeCbtTestJson,
} from '../../utils/cbtParser';
import { getCbtThemeTokens } from './themeStyles';
import { MathText } from './MathText';

interface TestLibraryProps {
  tests: CbtTest[];
  attempts: CbtAttempt[];
  draft: CbtDraftState | null;
  theme: CbtTheme;
  onAddTests: (newTests: CbtTest[]) => void;
  onDeleteTest: (testId: string) => void;
  onStartTest: (test: CbtTest, untimed: boolean) => void;
  onResumeDraft: () => void;
  onDiscardDraft: () => void;
  onViewTestAnalytics: (testId: string) => void;
  onImportVaultData: (tests: CbtTest[], attempts: CbtAttempt[]) => void;
}

const SUBJECT_COLOR: Record<CbtSubject, string> = {
  Physics: '#38BDF8',
  Chemistry: '#F59E0B',
  Mathematics: '#10B981',
};

export function TestLibrary({
  tests,
  attempts,
  draft,
  theme,
  onAddTests,
  onDeleteTest,
  onStartTest,
  onResumeDraft,
  onDiscardDraft,
  onViewTestAnalytics,
  onImportVaultData,
}: TestLibraryProps) {
  const t = getCbtThemeTokens(theme);

  const [showImporter, setShowImporter] = useState(tests.length === 0);
  const [rawInput, setRawInput] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [vaultBanner, setVaultBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [launchModalTest, setLaunchModalTest] = useState<CbtTest | null>(null);
  const [launchUntimed, setLaunchUntimed] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState<'ALL' | CbtSubject>('ALL');

  const testFileInputRef = useRef<HTMLInputElement | null>(null);
  const vaultFileInputRef = useRef<HTMLInputElement | null>(null);

  // Detect whether pasted input is JSON vs === TEST === format
  const trimmedInput = rawInput.trim();
  const isJsonInput = trimmedInput.startsWith('{') || trimmedInput.startsWith('[');

  const jsonPreview = useMemo(() => {
    if (!isJsonInput || !trimmedInput) return null;
    try {
      const parsed = JSON.parse(trimmedInput);
      const list = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed?.tests)
        ? parsed.tests
        : [parsed];
      const validTests = list
        .map(sanitizeCbtTestJson)
        .filter((item): item is CbtTest => item !== null);
      if (validTests.length === 0) {
        return {
          tests: [] as CbtTest[],
          error: 'JSON parsed, but no valid Custom CBT tests were found in the payload.',
        };
      }
      return { tests: validTests, error: null as string | null };
    } catch (err) {
      return {
        tests: [] as CbtTest[],
        error: `Malformed JSON: ${err instanceof Error ? err.message : 'Syntax error'}`,
      };
    }
  }, [isJsonInput, trimmedInput]);

  const textParseResult = useMemo(() => {
    if (isJsonInput || !trimmedInput) return null;
    return parseCbtTestText(rawInput);
  }, [isJsonInput, trimmedInput, rawInput]);

  const handleDownloadTemplate = () => {
    const blob = new Blob([STANDARD_CBT_TEMPLATE], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'jee_custom_cbt_template.txt';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(AI_GENERATION_PROMPT);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2500);
    } catch {
      setVaultBanner({ type: 'err', text: 'Clipboard write failed — please allow clipboard permission.' });
    }
  };

  const handleTestFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setRawInput(reader.result);
        setShowImporter(true);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleSaveParsedTest = () => {
    if (isJsonInput && jsonPreview && jsonPreview.tests.length > 0 && !jsonPreview.error) {
      onAddTests(jsonPreview.tests);
      setRawInput('');
      setShowImporter(false);
      setVaultBanner({
        type: 'ok',
        text: `Imported ${jsonPreview.tests.length} test(s) into Custom CBT Vault.`,
      });
      return;
    }

    if (textParseResult?.test && textParseResult.errors.length === 0) {
      onAddTests([textParseResult.test]);
      setRawInput('');
      setShowImporter(false);
      setVaultBanner({
        type: 'ok',
        text: `Saved "${textParseResult.test.title}" (${textParseResult.test.questions.length} questions) to Vault.`,
      });
    }
  };

  const handleLoadSampleDemo = () => {
    const parsed = parseCbtTestText(STANDARD_CBT_TEMPLATE);
    if (parsed.test) {
      onAddTests([parsed.test]);
      setVaultBanner({
        type: 'ok',
        text: `Loaded sample test "${parsed.test.title}" into your Custom CBT Vault.`,
      });
    }
  };

  const handleExportVaultJson = () => {
    const payload = {
      version: 'custom-cbt-vault-v1',
      exportedAt: new Date().toISOString(),
      tests,
      attempts,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `custom_cbt_vault_backup_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setVaultBanner({ type: 'ok', text: 'Exported complete Custom CBT Vault JSON backup.' });
  };

  const handleImportVaultJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        if (typeof reader.result !== 'string') throw new Error('Unreadable file');
        const raw = JSON.parse(reader.result);
        const rawTests = Array.isArray(raw)
          ? raw
          : Array.isArray(raw?.tests)
          ? raw.tests
          : [];
        const rawAttempts = Array.isArray(raw?.attempts) ? raw.attempts : [];

        const validTests = rawTests
          .map(sanitizeCbtTestJson)
          .filter((item: CbtTest | null): item is CbtTest => item !== null);
        const validAttempts = rawAttempts
          .map(sanitizeCbtAttemptJson)
          .filter((item: CbtAttempt | null): item is CbtAttempt => item !== null);

        if (validTests.length === 0 && validAttempts.length === 0) {
          setVaultBanner({
            type: 'err',
            text: 'Import rejected: No valid Custom CBT Vault tests or attempts found in JSON.',
          });
          return;
        }

        onImportVaultData(validTests, validAttempts);
        setVaultBanner({
          type: 'ok',
          text: `Merged ${validTests.length} test(s) and ${validAttempts.length} attempt(s) into Custom CBT Vault.`,
        });
      } catch (err) {
        setVaultBanner({
          type: 'err',
          text: `Import rejected safely: ${err instanceof Error ? err.message : 'Invalid JSON file'}.`,
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const filteredTests = useMemo(() => {
    return tests.filter(test => {
      if (subjectFilter !== 'ALL' && !test.subjects.includes(subjectFilter)) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const inTitle = test.title.toLowerCase().includes(q);
        const inSyllabus = test.syllabusRaw.toLowerCase().includes(q);
        const inChapters = test.questions.some(qs => qs.chapter.toLowerCase().includes(q));
        return inTitle || inSyllabus || inChapters;
      }
      return true;
    });
  }, [tests, subjectFilter, searchQuery]);

  const draftTestExists = draft ? tests.some(item => item.id === draft.testId) : false;

  return (
    <div className="space-y-5">
      {/* Status Banner */}
      {vaultBanner && (
        <div
          className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg text-xs font-medium"
          style={{
            background:
              vaultBanner.type === 'ok'
                ? t.isLight
                  ? '#DCFCE7'
                  : 'rgba(22, 163, 74, 0.14)'
                : t.isLight
                ? '#FEE2E2'
                : 'rgba(220, 38, 38, 0.14)',
            border: `1px solid ${
              vaultBanner.type === 'ok'
                ? t.isLight
                  ? '#86EFAC'
                  : 'rgba(34, 197, 94, 0.35)'
                : t.isLight
                ? '#FCA5A5'
                : 'rgba(239, 68, 68, 0.35)'
            }`,
            color:
              vaultBanner.type === 'ok'
                ? t.isLight
                  ? '#166534'
                  : '#4ADE80'
                : t.isLight
                ? '#991B1B'
                : '#F87171',
          }}
        >
          <span className="flex items-center gap-2">
            {vaultBanner.type === 'ok' ? <CheckCircle2 size={14} /> : <AlertCircle size={14} />}
            {vaultBanner.text}
          </span>
          <button
            type="button"
            onClick={() => setVaultBanner(null)}
            className="opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Dismiss message"
          >
            <X size={14} />
          </button>
        </div>
      )}

      {/* Active Draft Resume Prompt */}
      {draft && draftTestExists && (
        <div
          className="rounded-xl p-4 flex flex-wrap items-center justify-between gap-4"
          style={{
            background: t.isLight ? '#EFF6FF' : 'rgba(37, 99, 235, 0.12)',
            border: `1px solid ${t.isLight ? '#93C5FD' : 'rgba(59, 130, 246, 0.35)'}`,
          }}
        >
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-500" />
              <span
                className="text-xs font-semibold uppercase tracking-wide"
                style={{ color: t.isLight ? '#1D4ED8' : '#60A5FA' }}
              >
                Saved Active Exam Draft Found
              </span>
            </div>
            <p className="text-sm font-semibold" style={{ color: t.textPrimary }}>
              {draft.testTitle}
            </p>
            <p className="text-xs font-mono" style={{ color: t.textSecondary }}>
              {Object.values(draft.responses).filter(v => v.trim().length > 0).length} answered ·{' '}
              {draft.untimed
                ? `Elapsed ${formatDurationClock(draft.elapsedSeconds)} (Untimed)`
                : `Remaining ${formatDurationClock(draft.remainingSeconds)}`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onDiscardDraft}
              className="px-3 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors"
              style={{
                background: t.surfaceBg,
                border: `1px solid ${t.border}`,
                color: t.textSecondary,
              }}
            >
              Discard Draft
            </button>
            <button
              type="button"
              onClick={onResumeDraft}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer flex items-center gap-1.5 transition-colors"
              style={{ background: t.accentBlue }}
            >
              <RotateCcw size={13} />
              Resume Active Test
            </button>
          </div>
        </div>
      )}

      {/* Action Toolbar */}
      <div
        className="rounded-xl p-4 flex flex-wrap items-center justify-between gap-3"
        style={{
          background: t.surfaceBg,
          border: `1px solid ${t.border}`,
        }}
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowImporter(v => !v)}
            className="px-3.5 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer flex items-center gap-1.5 transition-colors"
            style={{ background: t.accentBlue }}
          >
            <FilePlus2 size={14} />
            {showImporter ? 'Close Test Importer' : 'Import / Paste Test'}
          </button>

          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="px-3 py-2 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5 transition-colors"
            style={{
              background: t.secondaryBg,
              border: `1px solid ${t.border}`,
              color: t.textPrimary,
            }}
          >
            <Download size={13} />
            Download Standard Template (.txt)
          </button>

          <button
            type="button"
            onClick={handleCopyPrompt}
            className="px-3 py-2 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5 transition-colors"
            style={{
              background: t.secondaryBg,
              border: `1px solid ${t.border}`,
              color: copiedPrompt ? (t.isLight ? '#15803D' : '#4ADE80') : t.textPrimary,
            }}
          >
            {copiedPrompt ? <Check size={13} /> : <Copy size={13} />}
            {copiedPrompt ? 'AI Prompt Copied' : 'Copy AI Prompt'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={vaultFileInputRef}
            type="file"
            accept=".json"
            onChange={handleImportVaultJson}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => vaultFileInputRef.current?.click()}
            className="px-3 py-2 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5 transition-colors"
            style={{
              background: t.secondaryBg,
              border: `1px solid ${t.border}`,
              color: t.textSecondary,
            }}
            title="Import Vault JSON Backup"
          >
            <Upload size={13} />
            Import Vault JSON
          </button>
          <button
            type="button"
            onClick={handleExportVaultJson}
            className="px-3 py-2 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5 transition-colors"
            style={{
              background: t.secondaryBg,
              border: `1px solid ${t.border}`,
              color: t.textSecondary,
            }}
            title="Export Custom CBT Vault (Tests + Attempts) as JSON"
          >
            <FolderArchive size={13} />
            Export Vault JSON
          </button>
        </div>
      </div>

      {/* Importer + Live Validation Preview */}
      {showImporter && (
        <div
          className="rounded-xl overflow-hidden"
          style={{
            background: t.surfaceBg,
            border: `1px solid ${t.border}`,
          }}
        >
          <div
            className="px-4 py-3 flex flex-wrap items-center justify-between gap-2"
            style={{
              background: t.secondaryBg,
              borderBottom: `1px solid ${t.border}`,
            }}
          >
            <div>
              <h3 className="text-sm font-semibold" style={{ color: t.textPrimary }}>
                Import Custom Practice Test (.txt, .md, or .json)
              </h3>
              <p className="text-xs" style={{ color: t.textMuted }}>
                Paste the generated <span className="font-mono">=== TEST ===</span> block or upload a file to validate live before saving.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <input
                ref={testFileInputRef}
                type="file"
                accept=".txt,.md,.json"
                onChange={handleTestFileUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => setRawInput(STANDARD_CBT_TEMPLATE)}
                className="px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer"
                style={{
                  background: t.surfaceBg,
                  border: `1px solid ${t.border}`,
                  color: t.textSecondary,
                }}
              >
                Load Sample into Editor
              </button>
              <button
                type="button"
                onClick={() => testFileInputRef.current?.click()}
                className="px-2.5 py-1.5 rounded-md text-xs font-medium cursor-pointer flex items-center gap-1.5"
                style={{
                  background: t.surfaceBg,
                  border: `1px solid ${t.border}`,
                  color: t.textPrimary,
                }}
              >
                <Upload size={12} />
                Upload File
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* Editor Pane */}
            <div
              className="lg:col-span-7 p-4 flex flex-col gap-3"
              style={{ borderBottom: `1px solid ${t.border}` }}
            >
              <textarea
                value={rawInput}
                onChange={e => setRawInput(e.target.value)}
                rows={15}
                spellCheck={false}
                placeholder={`Paste === TEST === template content or JSON here...\n\nTip: Click "Copy AI Prompt" above, ask for any 1, 2, or 3-subject JEE syllabus test, and paste the response here.`}
                className="w-full rounded-lg p-3 font-mono text-xs leading-relaxed resize-y focus:outline-none"
                style={{
                  background: t.inputBg,
                  border: `1px solid ${t.inputBorder}`,
                  color: t.textPrimary,
                }}
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-mono" style={{ color: t.textMuted }}>
                  {rawInput ? `${rawInput.split('\n').length} lines` : 'Awaiting input'}
                </span>
                <div className="flex items-center gap-2">
                  {rawInput && (
                    <button
                      type="button"
                      onClick={() => setRawInput('')}
                      className="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                      style={{
                        background: t.secondaryBg,
                        border: `1px solid ${t.border}`,
                        color: t.textSecondary,
                      }}
                    >
                      Clear
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleSaveParsedTest}
                    disabled={
                      !trimmedInput ||
                      (isJsonInput
                        ? Boolean(jsonPreview?.error || !jsonPreview?.tests.length)
                        : Boolean(!textParseResult?.test || textParseResult.errors.length > 0))
                    }
                    className="px-4 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-opacity"
                    style={{ background: '#16A34A' }}
                  >
                    Save to Custom Vault
                  </button>
                </div>
              </div>
            </div>

            {/* Live Validation Preview Pane */}
            <div
              className="lg:col-span-5 p-4 space-y-3 lg:border-l"
              style={{
                background: t.secondaryBg,
                borderColor: t.border,
              }}
            >
              <div className="flex items-center justify-between">
                <span
                  className="text-xs font-semibold uppercase tracking-wide"
                  style={{ color: t.textSecondary }}
                >
                  Live Validation Preview
                </span>
                {trimmedInput && (
                  <span
                    className="text-xs font-mono font-semibold"
                    style={{
                      color:
                        (isJsonInput && jsonPreview && !jsonPreview.error && jsonPreview.tests.length > 0) ||
                        (!isJsonInput && textParseResult?.test && textParseResult.errors.length === 0)
                          ? t.isLight
                            ? '#15803D'
                            : '#4ADE80'
                          : t.isLight
                          ? '#B91C1C'
                          : '#F87171',
                    }}
                  >
                    {(isJsonInput && jsonPreview && !jsonPreview.error && jsonPreview.tests.length > 0) ||
                    (!isJsonInput && textParseResult?.test && textParseResult.errors.length === 0)
                      ? 'VALID · READY TO SAVE'
                      : 'VALIDATION ERRORS'}
                  </span>
                )}
              </div>

              {!trimmedInput && (
                <p className="text-xs leading-relaxed" style={{ color: t.textMuted }}>
                  Paste a test or upload a <span className="font-mono">.txt</span> /{' '}
                  <span className="font-mono">.md</span> / <span className="font-mono">.json</span>{' '}
                  file. The live parser checks structure, multi-line prompts, MCQ options, numerical
                  answers, and exact line numbers before saving.
                </p>
              )}

              {/* JSON Preview */}
              {isJsonInput && jsonPreview && (
                <div className="space-y-2.5 text-xs">
                  {jsonPreview.error ? (
                    <div
                      className="p-3 rounded-lg flex items-start gap-2"
                      style={{
                        background: t.isLight ? '#FEE2E2' : 'rgba(220, 38, 38, 0.14)',
                        color: t.isLight ? '#991B1B' : '#FCA5A5',
                      }}
                    >
                      <AlertCircle size={14} className="shrink-0 mt-0.5" />
                      <span>{jsonPreview.error}</span>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {jsonPreview.tests.map(item => (
                        <div
                          key={item.id}
                          className="p-3 rounded-lg"
                          style={{ background: t.surfaceBg, border: `1px solid ${t.border}` }}
                        >
                          <p className="font-semibold" style={{ color: t.textPrimary }}>
                            {item.title}
                          </p>
                          <p className="font-mono mt-1" style={{ color: t.textSecondary }}>
                            {item.subjects.join(' · ')} · {item.questions.length} Qs ·{' '}
                            {item.durationMinutes} min
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* === TEST === Text Preview */}
              {!isJsonInput && textParseResult && (
                <div className="space-y-3 text-xs">
                  {textParseResult.errors.length > 0 && (
                    <div
                      className="p-3 rounded-lg space-y-1.5 max-h-48 overflow-y-auto"
                      style={{
                        background: t.isLight ? '#FEE2E2' : 'rgba(220, 38, 38, 0.14)',
                        border: `1px solid ${t.isLight ? '#FCA5A5' : 'rgba(239, 68, 68, 0.35)'}`,
                        color: t.isLight ? '#991B1B' : '#FCA5A5',
                      }}
                    >
                      {textParseResult.errors.map((err, idx) => (
                        <div key={idx} className="flex items-start gap-2 font-mono text-[11px]">
                          <AlertCircle size={13} className="shrink-0 mt-0.5" />
                          <span>
                            Line {err.line}: {err.message}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {textParseResult.warnings.length > 0 && (
                    <div
                      className="p-2.5 rounded-lg space-y-1"
                      style={{
                        background: t.isLight ? '#FEF3C7' : 'rgba(245, 158, 11, 0.12)',
                        color: t.isLight ? '#92400E' : '#FCD34D',
                      }}
                    >
                      {textParseResult.warnings.map((w, i) => (
                        <p key={i} className="font-mono text-[11px]">
                          {w}
                        </p>
                      ))}
                    </div>
                  )}

                  {textParseResult.test && (
                    <div
                      className="p-3.5 rounded-lg space-y-2.5"
                      style={{
                        background: t.surfaceBg,
                        border: `1px solid ${t.border}`,
                      }}
                    >
                      <div>
                        <p className="text-sm font-semibold" style={{ color: t.textPrimary }}>
                          {textParseResult.test.title}
                        </p>
                        <p className="font-mono mt-0.5" style={{ color: t.textMuted }}>
                          {textParseResult.test.testType} · {textParseResult.test.durationMinutes}{' '}
                          min · MCQ +{textParseResult.test.markingMCQ.correct}/-
                          {textParseResult.test.markingMCQ.incorrect} · Num +
                          {textParseResult.test.markingNumerical.correct}/-
                          {textParseResult.test.markingNumerical.incorrect}
                        </p>
                      </div>

                      <div>
                        <p
                          className="font-semibold uppercase tracking-wide text-[10px] mb-1"
                          style={{ color: t.textMuted }}
                        >
                          Subject Breakdown ({textParseResult.test.questions.length} Questions)
                        </p>
                        <div className="space-y-1 font-mono">
                          {textParseResult.subjectBreakdown.map(sb => (
                            <div
                              key={sb.subject}
                              className="flex items-center justify-between"
                              style={{ color: t.textSecondary }}
                            >
                              <span className="flex items-center gap-1.5">
                                <span
                                  className="w-1.5 h-1.5 rounded-full"
                                  style={{ background: SUBJECT_COLOR[sb.subject] }}
                                />
                                {sb.subject}
                              </span>
                              <span>
                                {sb.total} ({sb.mcq} MCQ, {sb.numerical} Num)
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      {textParseResult.test.syllabusRaw && (
                        <div>
                          <p
                            className="font-semibold uppercase tracking-wide text-[10px] mb-1"
                            style={{ color: t.textMuted }}
                          >
                            Syllabus Preview
                          </p>
                          <p
                            className="whitespace-pre-line leading-relaxed"
                            style={{ color: t.textSecondary }}
                          >
                            {textParseResult.test.syllabusRaw}
                          </p>
                        </div>
                      )}

                      {textParseResult.detectedChapters.length > 0 && (
                        <div>
                          <p
                            className="font-semibold uppercase tracking-wide text-[10px] mb-1"
                            style={{ color: t.textMuted }}
                          >
                            Detected Chapters ({textParseResult.detectedChapters.length})
                          </p>
                          <p style={{ color: t.textSecondary }}>
                            {textParseResult.detectedChapters.join(' · ')}
                          </p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Search & Subject Filter */}
      {tests.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <input
            type="text"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            placeholder="Search saved tests, syllabus, or chapters..."
            className="px-3.5 py-2 rounded-lg text-xs flex-1 min-w-[220px] focus:outline-none"
            style={{
              background: t.surfaceBg,
              border: `1px solid ${t.border}`,
              color: t.textPrimary,
            }}
          />
          <div
            className="inline-flex items-center p-0.5 rounded-lg"
            style={{ background: t.surfaceBg, border: `1px solid ${t.border}` }}
          >
            {(['ALL', 'Physics', 'Chemistry', 'Mathematics'] as const).map(s => {
              const active = subjectFilter === s;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => setSubjectFilter(s)}
                  className="px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer transition-colors"
                  style={{
                    background: active ? t.elevatedBg : 'transparent',
                    color: active ? t.textPrimary : t.textMuted,
                  }}
                >
                  {s === 'ALL' ? 'All Subjects' : s}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Test Library Cards */}
      {tests.length === 0 ? (
        <div
          className="rounded-xl p-10 text-center space-y-4"
          style={{
            background: t.surfaceBg,
            border: `1px solid ${t.border}`,
          }}
        >
          <div
            className="w-11 h-11 rounded-xl mx-auto flex items-center justify-center"
            style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
          >
            <BookOpen size={20} style={{ color: t.accentBlue }} />
          </div>
          <div className="max-w-md mx-auto space-y-1.5">
            <h3 className="text-base font-semibold" style={{ color: t.textPrimary }}>
              Your Custom CBT Vault is Empty
            </h3>
            <p className="text-xs leading-relaxed" style={{ color: t.textMuted }}>
              Import a custom 1, 2, or 3-subject test using the{' '}
              <span className="font-mono">=== TEST ===</span> template, or load the sample PCM
              demo test to try the NTA CBT runner immediately.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={handleLoadSampleDemo}
              className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer flex items-center gap-1.5"
              style={{ background: t.accentBlue }}
            >
              <Sparkles size={14} />
              Load Sample 3-Question PCM Test
            </button>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5"
              style={{
                background: t.secondaryBg,
                border: `1px solid ${t.border}`,
                color: t.textPrimary,
              }}
            >
              <Download size={13} />
              Download Standard Template (.txt)
            </button>
          </div>
        </div>
      ) : filteredTests.length === 0 ? (
        <div
          className="rounded-xl p-8 text-center text-xs"
          style={{
            background: t.surfaceBg,
            border: `1px solid ${t.border}`,
            color: t.textMuted,
          }}
        >
          No custom tests match your filter.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredTests.map(test => {
            const testAttempts = attempts.filter(a => a.testId === test.id);
            const mcqCount = test.questions.filter(q => q.type === 'MCQ').length;
            const numCount = test.questions.filter(q => q.type === 'NUMERICAL').length;
            const maxMarks = test.questions.reduce(
              (sum, q) =>
                sum +
                (q.type === 'MCQ' ? test.markingMCQ.correct : test.markingNumerical.correct),
              0
            );
            const chapters = Array.from(new Set(test.questions.map(q => q.chapter)));
            const latestAttempt =
              testAttempts.length > 0
                ? [...testAttempts].sort((a, b) => b.submittedAt - a.submittedAt)[0]
                : null;

            return (
              <div
                key={test.id}
                className="rounded-xl p-5 flex flex-col justify-between gap-4"
                style={{
                  background: t.surfaceBg,
                  border: `1px solid ${t.border}`,
                }}
              >
                <div className="space-y-2.5">
                  <div>
                    <h3 className="text-base font-semibold leading-snug" style={{ color: t.textPrimary }}>
                      {test.title}
                    </h3>
                    <div
                      className="flex flex-wrap items-center gap-2 mt-1 text-xs"
                      style={{ color: t.textMuted }}
                    >
                      <span>{test.testType}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium" style={{ color: t.textSecondary }}>
                        {test.subjects.join(', ')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">
                        {test.durationMinutes} min
                      </span>
                    </div>
                  </div>

                  {/* Sections & Marking (No difficulty tags anywhere) */}
                  <div
                    className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono"
                    style={{ color: t.textSecondary }}
                  >
                    <span>
                      {test.questions.length} Qs ({mcqCount} MCQ · {numCount} NUMERICAL)
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Max {maxMarks} marks</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      MCQ +{test.markingMCQ.correct}/-{test.markingMCQ.incorrect}
                    </span>
                    {numCount > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          Num +{test.markingNumerical.correct}/-{test.markingNumerical.incorrect}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Syllabus */}
                  {test.syllabusRaw && (
                    <div
                      className="text-xs leading-relaxed whitespace-pre-line line-clamp-3 pt-1"
                      style={{
                        color: t.textSecondary,
                        borderTop: `1px solid ${t.border}`,
                      }}
                    >
                      {test.syllabusRaw}
                    </div>
                  )}

                  {/* Chapters */}
                  {chapters.length > 0 && (
                    <p className="text-[11px] truncate" style={{ color: t.textMuted }}>
                      Chapters: {chapters.join(' · ')}
                    </p>
                  )}
                </div>

                <div
                  className="flex flex-wrap items-center justify-between gap-2 pt-3"
                  style={{ borderTop: `1px solid ${t.border}` }}
                >
                  <div className="text-xs font-mono" style={{ color: t.textMuted }}>
                    {latestAttempt ? (
                      <span>
                        {testAttempts.length} attempt{testAttempts.length > 1 ? 's' : ''} · Last{' '}
                        <strong style={{ color: t.textPrimary }}>
                          {latestAttempt.totalScore}/{latestAttempt.maxScore}
                        </strong>
                      </span>
                    ) : (
                      <span>Not attempted yet</span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {testAttempts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => onViewTestAnalytics(test.id)}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1"
                        style={{
                          background: t.secondaryBg,
                          border: `1px solid ${t.border}`,
                          color: t.textSecondary,
                        }}
                      >
                        <BarChart2 size={13} />
                        Audit
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteTest(test.id)}
                      className="p-1.5 rounded-lg cursor-pointer transition-colors"
                      style={{
                        background: t.secondaryBg,
                        border: `1px solid ${t.border}`,
                        color: t.isLight ? '#DC2626' : '#F87171',
                      }}
                      title="Delete custom test"
                    >
                      <Trash2 size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLaunchUntimed(false);
                        setLaunchModalTest(test);
                      }}
                      className="px-3.5 py-1.5 rounded-lg text-xs font-semibold text-white cursor-pointer flex items-center gap-1.5"
                      style={{ background: t.accentBlue }}
                    >
                      <Play size={12} fill="currentColor" />
                      Launch CBT
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pre-Exam Briefing & Launch Modal */}
      {launchModalTest && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          style={{ background: 'rgba(0, 0, 0, 0.65)', backdropFilter: 'blur(4px)' }}
          onClick={() => setLaunchModalTest(null)}
        >
          <div
            className="w-full max-w-lg rounded-xl overflow-hidden"
            style={{
              background: t.surfaceBg,
              border: `1px solid ${t.border}`,
            }}
            onClick={e => e.stopPropagation()}
          >
            <div
              className="px-5 py-3.5 flex items-center justify-between"
              style={{ background: t.headerBg, color: t.headerText }}
            >
              <div>
                <p className="text-[11px] uppercase tracking-wider opacity-80">
                  Custom CBT Briefing
                </p>
                <h3 className="text-base font-semibold">{launchModalTest.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setLaunchModalTest(null)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
                aria-label="Close briefing"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="grid grid-cols-3 gap-2.5">
                <div
                  className="p-3 rounded-lg"
                  style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
                >
                  <p style={{ color: t.textMuted }}>Questions</p>
                  <p className="text-base font-mono font-bold mt-0.5" style={{ color: t.textPrimary }}>
                    {launchModalTest.questions.length}
                  </p>
                </div>
                <div
                  className="p-3 rounded-lg"
                  style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
                >
                  <p style={{ color: t.textMuted }}>Duration</p>
                  <p className="text-base font-mono font-bold mt-0.5" style={{ color: t.textPrimary }}>
                    {launchUntimed ? 'Untimed' : `${launchModalTest.durationMinutes}m`}
                  </p>
                </div>
                <div
                  className="p-3 rounded-lg"
                  style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
                >
                  <p style={{ color: t.textMuted }}>Marking</p>
                  <p className="text-base font-mono font-bold mt-0.5" style={{ color: t.textPrimary }}>
                    +{launchModalTest.markingMCQ.correct}/-{launchModalTest.markingMCQ.incorrect}
                  </p>
                </div>
              </div>

              {launchModalTest.syllabusRaw && (
                <div
                  className="p-3 rounded-lg space-y-1 max-h-36 overflow-y-auto"
                  style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
                >
                  <p className="font-semibold" style={{ color: t.textPrimary }}>
                    Syllabus
                  </p>
                  <p className="whitespace-pre-line leading-relaxed" style={{ color: t.textSecondary }}>
                    {launchModalTest.syllabusRaw}
                  </p>
                </div>
              )}

              <div
                className="p-3 rounded-lg space-y-1"
                style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
              >
                <p className="font-semibold" style={{ color: t.textPrimary }}>
                  Instructions
                </p>
                <MathText text={launchModalTest.instructions} theme={theme} className="text-xs" />
              </div>

              {/* Optional Untimed Mode Toggle */}
              <label
                className="flex items-center justify-between p-3 rounded-lg cursor-pointer"
                style={{ background: t.secondaryBg, border: `1px solid ${t.border}` }}
              >
                <div className="flex items-center gap-2.5">
                  <Clock size={15} style={{ color: t.accentBlue }} />
                  <div>
                    <p className="font-semibold" style={{ color: t.textPrimary }}>
                      Untimed Practice Mode
                    </p>
                    <p style={{ color: t.textMuted }}>
                      Track time per question without countdown auto-submit
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={launchUntimed}
                  onChange={e => setLaunchUntimed(e.target.checked)}
                  className="w-4 h-4 accent-blue-600 cursor-pointer"
                />
              </label>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setLaunchModalTest(null)}
                  className="px-3.5 py-2 rounded-lg text-xs font-medium cursor-pointer"
                  style={{
                    background: t.secondaryBg,
                    border: `1px solid ${t.border}`,
                    color: t.textSecondary,
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const chosen = launchModalTest;
                    setLaunchModalTest(null);
                    onStartTest(chosen, launchUntimed);
                  }}
                  className="px-4 py-2 rounded-lg text-xs font-semibold text-white cursor-pointer flex items-center gap-1.5"
                  style={{ background: '#16A34A' }}
                >
                  <Play size={13} fill="currentColor" />
                  Start CBT Exam
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
