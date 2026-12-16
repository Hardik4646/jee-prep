import {
  CbtAttempt,
  CbtChapterBreakdown,
  CbtMarkingScheme,
  CbtMistakeTag,
  CbtParseError,
  CbtParseResult,
  CbtQuestion,
  CbtQuestionAttemptRecord,
  CbtQuestionType,
  CbtSubject,
  CbtSubjectBreakdown,
  CbtSubjectPreview,
  CbtSyllabusEntry,
  CbtTest,
} from '../types/cbtVault';
import { generateSafeId, sanitizeMultilineText, sanitizeText, clampNumber } from './security';

export const CBT_SUBJECT_ORDER: CbtSubject[] = ['Physics', 'Chemistry', 'Mathematics'];

export const STANDARD_CBT_TEMPLATE = `=== TEST ===
Title: JEE Main PCM Part Test 01
TestType: Part Test
Subjects: Physics, Chemistry, Mathematics
# Supported Subjects: Any 1, 2, or all 3 of Physics, Chemistry, Mathematics (comma-separated)
Syllabus:
- Physics: Kinematics, Laws of Motion, Work Power Energy
- Chemistry: Thermodynamics, Chemical Equilibrium, Ionic Equilibrium
- Mathematics: Quadratic Equations, Sequence and Series, Straight Lines
Duration: 180
MarkingMCQ: +4/-1
MarkingNumerical: +4/-1
Instructions: All questions are compulsory. Round numerical answers to the nearest integer unless specified.

--- Q ---
Subject: Physics
Chapter: Kinematics
Type: MCQ
Prompt: A particle is projected vertically upward with velocity $u$. Find the ratio of distances covered in the 1st and last second of ascent.
Options:
(1) $1 : 1$
(2) $2 : 1$
(3) $3 : 1$
(4) Depends on $u$
Answer: 4
Trap: Assuming $u$ cancels out without checking total time of flight $T = u/g$.
Approach: Distance in 1st second $= u - \\frac{g}{2}$; distance in last second $= \\frac{g}{2}$. Ratio $= \\frac{2u - g}{g}$, which depends on $u$.

--- Q ---
Subject: Chemistry
Chapter: Ionic Equilibrium
Type: NUMERICAL
Prompt: $50\\text{ mL}$ of $0.2\\text{ M}$ acetic acid ($\\text{p}K_a = 4.74$) is mixed with $50\\text{ mL}$ of $0.1\\text{ M NaOH}$ at $298\\text{ K}$. If the $\\text{pH}$ is $x \\times 10^{-2}$, find the integer value of $x$.
Answer: 474
Tolerance: 0
Trap: Forgetting the $10^{-2}$ scaling factor and entering $4.74$.
Approach: Half-neutralization forms an equimolar buffer, so $\\text{pH} = \\text{p}K_a = 4.74 = 474 \\times 10^{-2} \\implies x = 474$.

--- Q ---
Subject: Mathematics
Chapter: Sequence and Series
Type: MCQ
Prompt: If the sum of the first $n$ terms of an AP is $S_n = 3n^2 + 5n$, then its $m$-th term $T_m$ is:
Options:
(1) $6m + 2$
(2) $6m - 2$
(3) $3m + 5$
(4) $6m + 8$
Answer: 1
Trap: Taking $d = 3$ instead of $d = 2A = 6$.
Approach: Use shortcut $T_m = 2Am + (B - A) = 6m + (5 - 3) = 6m + 2$.
`;

export const AI_GENERATION_PROMPT = `Generate a JEE practice test using ONLY the exact plain-text template format below so it imports directly into my Custom CBT Practice Test Vault.

STRICT RULES:
1. Start with === TEST === and include Title, TestType, Subjects (any 1, 2, or all 3 of: Physics, Chemistry, Mathematics), Syllabus (bulleted by subject), Duration (in minutes), MarkingMCQ (+4/-1), MarkingNumerical (+4/-1), and Instructions.
2. Do NOT include any difficulty tags (never write Easy, Medium, Moderate, Hard, or Tough anywhere).
3. Separate every question with --- Q ---.
4. For each question include: Subject, Chapter, Type (MCQ or NUMERICAL), Prompt, Answer, Trap (common mistake), and Approach (concise solution).
5. For Type: MCQ, include an Options: block with exactly four lines prefixed (1), (2), (3), (4), and set Answer to 1, 2, 3, or 4.
6. For Type: NUMERICAL, omit Options:, set Answer to a plain number, and include Tolerance: 0 (or decimal tolerance like 0.05 if non-integer).
7. Use standard LaTeX math delimiters ($...$ for inline, $$...$$ for display). Do not wrap the whole test in markdown code fences if avoidable, or keep the === TEST === syntax exact.

EXACT SYNTAX REFERENCE:
=== TEST ===
Title: <Test Title>
TestType: Part Test
Subjects: Physics, Chemistry, Mathematics
Syllabus:
- Physics: <Topics>
- Chemistry: <Topics>
- Mathematics: <Topics>
Duration: 180
MarkingMCQ: +4/-1
MarkingNumerical: +4/-1
Instructions: All questions are compulsory. Round numerical answers to the nearest integer unless specified.

--- Q ---
Subject: Physics
Chapter: <Chapter Name>
Type: MCQ
Prompt: <Question text with $LaTeX$>
Options:
(1) <Option 1>
(2) <Option 2>
(3) <Option 3>
(4) <Option 4>
Answer: 1
Trap: <Common misconception>
Approach: <Concise derivation>

--- Q ---
Subject: Chemistry
Chapter: <Chapter Name>
Type: NUMERICAL
Prompt: <Question text with $LaTeX$>
Answer: 42
Tolerance: 0
Trap: <Common misconception>
Approach: <Concise derivation>`;

export function normalizeCbtSubject(raw: string): CbtSubject | null {
  const s = raw.trim().toLowerCase();
  if (s === 'physics' || s === 'phy') return 'Physics';
  if (s === 'chemistry' || s === 'chem') return 'Chemistry';
  if (s === 'mathematics' || s === 'math' || s === 'maths') return 'Mathematics';
  return null;
}

function parseMarkingScheme(raw: string): CbtMarkingScheme | null {
  const cleaned = raw.trim().replace(/\s+/g, '');
  const match = cleaned.match(/^\+?(\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  const correct = Number(match[1]);
  const negRaw = Number(match[2]);
  if (!Number.isFinite(correct) || !Number.isFinite(negRaw) || correct < 0) return null;
  // Store incorrect penalty as positive magnitude (e.g. -1 -> 1)
  const incorrect = Math.abs(negRaw);
  return { correct, incorrect };
}

function parseSyllabusEntries(lines: string[]): CbtSyllabusEntry[] {
  return lines
    .map(l => l.trim())
    .filter(Boolean)
    .map(line => {
      const stripped = line.replace(/^[-*•]\s*/, '').trim();
      const colonIdx = stripped.indexOf(':');
      if (colonIdx > 0) {
        const prefix = stripped.slice(0, colonIdx).trim();
        const subj = normalizeCbtSubject(prefix);
        const rest = stripped.slice(colonIdx + 1).trim();
        const topics = rest
          .split(',')
          .map(t => t.trim())
          .filter(Boolean);
        if (subj) {
          return { subject: subj, raw: stripped, topics };
        }
      }
      const topics = stripped
        .split(',')
        .map(t => t.trim())
        .filter(Boolean);
      return { raw: stripped, topics };
    });
}

interface IndexedLine {
  line: number;
  text: string;
}

/**
 * Parses and strictly validates a custom CBT test file in === TEST === format.
 * Handles CRLF/LF, strips # comment lines while preserving exact 1-based line numbers,
 * and performs full multi-line block parsing without any difficulty tags.
 */
export function parseCbtTestText(rawInput: string): CbtParseResult {
  const errors: CbtParseError[] = [];
  const warnings: string[] = [];

  if (!rawInput || !rawInput.trim()) {
    return {
      test: null,
      errors: [{ line: 1, message: 'Input is empty. Paste a test or load the standard template.' }],
      warnings,
      subjectBreakdown: [],
      detectedChapters: [],
    };
  }

  const normalized = rawInput.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = normalized.split('\n');

  // Preserve original 1-based line numbers while stripping # comment lines
  const lines: IndexedLine[] = [];
  for (let i = 0; i < rawLines.length; i++) {
    const text = rawLines[i];
    if (text.trimStart().startsWith('#')) {
      continue;
    }
    lines.push({ line: i + 1, text });
  }

  const testStartIdx = lines.findIndex(l => l.text.trim() === '=== TEST ===');
  if (testStartIdx === -1) {
    return {
      test: null,
      errors: [{ line: 1, message: 'Missing "=== TEST ===" header marker.' }],
      warnings,
      subjectBreakdown: [],
      detectedChapters: [],
    };
  }

  // Split into header lines and question blocks
  const firstQIdx = lines.findIndex((l, idx) => idx > testStartIdx && l.text.trim() === '--- Q ---');
  const headerSlice =
    firstQIdx === -1
      ? lines.slice(testStartIdx + 1)
      : lines.slice(testStartIdx + 1, firstQIdx);

  // Parse header fields
  let title = '';
  let testType = 'Part Test';
  let headerSubjectsRaw = '';
  const syllabusLines: string[] = [];
  let durationRaw = '180';
  let markingMcqRaw = '+4/-1';
  let markingNumRaw = '+4/-1';
  const instructionsLines: string[] = [];

  let activeHeaderField: 'syllabus' | 'instructions' | null = null;
  let durationLine = lines[testStartIdx].line;
  let markingMcqLine = lines[testStartIdx].line;
  let markingNumLine = lines[testStartIdx].line;
  let subjectsLine = lines[testStartIdx].line;

  const HEADER_KEY_RE = /^(Title|TestType|Subjects|Syllabus|Duration|MarkingMCQ|MarkingNumerical|Instructions|Difficulty)\s*:(.*)$/i;

  for (const item of headerSlice) {
    const trimmed = item.text.trim();
    const keyMatch = item.text.match(HEADER_KEY_RE);

    if (keyMatch) {
      const key = keyMatch[1].toLowerCase();
      const val = keyMatch[2].trim();
      activeHeaderField = null;

      if (key === 'title') {
        title = val;
      } else if (key === 'testtype') {
        if (val) testType = val;
      } else if (key === 'subjects') {
        headerSubjectsRaw = val;
        subjectsLine = item.line;
      } else if (key === 'syllabus') {
        activeHeaderField = 'syllabus';
        if (val) syllabusLines.push(val);
      } else if (key === 'duration') {
        durationRaw = val;
        durationLine = item.line;
      } else if (key === 'markingmcq') {
        markingMcqRaw = val;
        markingMcqLine = item.line;
      } else if (key === 'markingnumerical') {
        markingNumRaw = val;
        markingNumLine = item.line;
      } else if (key === 'instructions') {
        activeHeaderField = 'instructions';
        if (val) instructionsLines.push(val);
      } else if (key === 'difficulty') {
        // Explicitly ignored per no-difficulty-tags specification
      }
      continue;
    }

    if (activeHeaderField === 'syllabus' && trimmed) {
      syllabusLines.push(item.text);
    } else if (activeHeaderField === 'instructions' && trimmed) {
      instructionsLines.push(trimmed);
    }
  }

  if (!title.trim()) {
    errors.push({ line: lines[testStartIdx].line, message: 'Header is missing "Title:" value.' });
  }

  const durationMinutes = Number(durationRaw);
  if (!Number.isFinite(durationMinutes) || durationMinutes <= 0 || durationMinutes > 600) {
    errors.push({
      line: durationLine,
      message: `Invalid Duration "${durationRaw}". Must be a positive number of minutes (1–600).`,
    });
  }

  const markingMCQ = parseMarkingScheme(markingMcqRaw);
  if (!markingMCQ) {
    errors.push({
      line: markingMcqLine,
      message: `Invalid MarkingMCQ "${markingMcqRaw}". Expected format like +4/-1.`,
    });
  }

  const markingNumerical = parseMarkingScheme(markingNumRaw);
  if (!markingNumerical) {
    errors.push({
      line: markingNumLine,
      message: `Invalid MarkingNumerical "${markingNumRaw}". Expected format like +4/-1.`,
    });
  }

  // Parse header subjects if provided
  const headerSubjects: CbtSubject[] = [];
  if (headerSubjectsRaw.trim()) {
    const parts = headerSubjectsRaw.split(',').map(p => p.trim()).filter(Boolean);
    for (const part of parts) {
      const normalizedSubj = normalizeCbtSubject(part);
      if (!normalizedSubj) {
        errors.push({
          line: subjectsLine,
          message: `Unsupported subject "${part}". Supported subjects: Physics, Chemistry, Mathematics.`,
        });
      } else if (!headerSubjects.includes(normalizedSubj)) {
        headerSubjects.push(normalizedSubj);
      }
    }
  }

  // Collect question blocks
  const qBlocks: { startLine: number; items: IndexedLine[] }[] = [];
  if (firstQIdx !== -1) {
    let currentBlock: { startLine: number; items: IndexedLine[] } | null = null;
    for (let i = firstQIdx; i < lines.length; i++) {
      const item = lines[i];
      if (item.text.trim() === '--- Q ---') {
        if (currentBlock) qBlocks.push(currentBlock);
        currentBlock = { startLine: item.line, items: [] };
      } else if (currentBlock) {
        currentBlock.items.push(item);
      }
    }
    if (currentBlock) qBlocks.push(currentBlock);
  }

  if (qBlocks.length === 0) {
    errors.push({
      line: firstQIdx === -1 ? lines[lines.length - 1].line : lines[firstQIdx].line,
      message: 'No question blocks found. Add at least one "--- Q ---" block.',
    });
  }

  const Q_KEY_RE = /^(Subject|Chapter|Type|Prompt|Options|Answer|Tolerance|Trap|Approach|Difficulty)\s*:(.*)$/i;
  const OPTION_RE = /^\(([1-4])\)\s*(.*)$/;

  const parsedQuestions: CbtQuestion[] = [];
  const inferredSubjectsSet = new Set<CbtSubject>();
  const chaptersSet = new Set<string>();

  qBlocks.forEach((block, qIdx) => {
    const qNum = qIdx + 1;
    let subjRaw = '';
    let subjLine = block.startLine;
    let chapter = '';
    let typeRaw = '';
    let typeLine = block.startLine;
    const promptLines: string[] = [];
    const optionsRaw: Record<number, string[]> = {};
    let currentOptionNum: number | null = null;
    let answerRaw = '';
    let answerLine = block.startLine;
    let toleranceRaw = '0';
    let toleranceLine = block.startLine;
    const trapLines: string[] = [];
    const approachLines: string[] = [];

    let activeField: 'prompt' | 'options' | 'trap' | 'approach' | null = null;

    for (const item of block.items) {
      const keyMatch = item.text.match(Q_KEY_RE);
      if (keyMatch) {
        const key = keyMatch[1].toLowerCase();
        const val = keyMatch[2].trim();
        activeField = null;
        currentOptionNum = null;

        if (key === 'subject') {
          subjRaw = val;
          subjLine = item.line;
        } else if (key === 'chapter') {
          chapter = val;
        } else if (key === 'type') {
          typeRaw = val;
          typeLine = item.line;
        } else if (key === 'prompt') {
          activeField = 'prompt';
          if (val) promptLines.push(val);
        } else if (key === 'options') {
          activeField = 'options';
        } else if (key === 'answer') {
          answerRaw = val;
          answerLine = item.line;
        } else if (key === 'tolerance') {
          toleranceRaw = val;
          toleranceLine = item.line;
        } else if (key === 'trap') {
          activeField = 'trap';
          if (val) trapLines.push(val);
        } else if (key === 'approach') {
          activeField = 'approach';
          if (val) approachLines.push(val);
        } else if (key === 'difficulty') {
          // Intentionally ignored — no difficulty tags allowed
        }
        continue;
      }

      const trimmed = item.text.trim();
      if (activeField === 'prompt') {
        if (trimmed || promptLines.length > 0) {
          promptLines.push(item.text.trimEnd());
        }
      } else if (activeField === 'options') {
        const optMatch = trimmed.match(OPTION_RE);
        if (optMatch) {
          currentOptionNum = Number(optMatch[1]);
          optionsRaw[currentOptionNum] = [optMatch[2].trim()];
        } else if (currentOptionNum !== null && trimmed) {
          optionsRaw[currentOptionNum].push(trimmed);
        }
      } else if (activeField === 'trap') {
        if (trimmed || trapLines.length > 0) {
          trapLines.push(item.text.trimEnd());
        }
      } else if (activeField === 'approach') {
        if (trimmed || approachLines.length > 0) {
          approachLines.push(item.text.trimEnd());
        }
      }
    }

    // Resolve subject
    let resolvedSubject: CbtSubject | null = null;
    if (subjRaw.trim()) {
      resolvedSubject = normalizeCbtSubject(subjRaw);
      if (!resolvedSubject) {
        errors.push({
          line: subjLine,
          message: `Q${qNum}: Unsupported Subject "${subjRaw}". Must be Physics, Chemistry, or Mathematics.`,
        });
      }
    } else if (headerSubjects.length === 1) {
      // Single-subject test gracefully inherits header subject
      resolvedSubject = headerSubjects[0];
    } else {
      errors.push({
        line: block.startLine,
        message: `Q${qNum}: Missing "Subject:" (only optional when test header defines a single subject).`,
      });
    }

    if (resolvedSubject) {
      inferredSubjectsSet.add(resolvedSubject);
    }

    // Resolve type
    const upperType = typeRaw.trim().toUpperCase();
    let qType: CbtQuestionType | null = null;
    if (upperType === 'MCQ') qType = 'MCQ';
    else if (upperType === 'NUMERICAL' || upperType === 'NUM') qType = 'NUMERICAL';
    else {
      errors.push({
        line: typeLine,
        message: `Q${qNum}: Invalid or missing Type "${typeRaw}". Must be MCQ or NUMERICAL.`,
      });
    }

    // Validate Prompt
    const promptText = promptLines.join('\n').trim();
    if (!promptText) {
      errors.push({
        line: block.startLine,
        message: `Q${qNum}: Missing "Prompt:" text.`,
      });
    }

    // Validate Chapter
    const cleanChapter = sanitizeText(chapter || 'General', 160);
    if (!chapter.trim()) {
      warnings.push(`Q${qNum} (Line ${block.startLine}): Missing Chapter name, defaulted to "General".`);
    }
    if (cleanChapter) chaptersSet.add(cleanChapter);

    // Validate Options & Answer
    let finalOptions: [string, string, string, string] | undefined;
    const finalAnswer = answerRaw.trim();
    let finalTolerance = 0;

    if (qType === 'MCQ') {
      const optList = [1, 2, 3, 4].map(n => (optionsRaw[n] ? optionsRaw[n].join('\n').trim() : ''));
      const missingNums = [1, 2, 3, 4].filter((_, i) => !optList[i]);
      if (missingNums.length > 0) {
        errors.push({
          line: block.startLine,
          message: `Q${qNum} (MCQ): Missing or empty option(s) (${missingNums.join('), (')}). All 4 options (1)–(4) are required.`,
        });
      } else {
        finalOptions = [
          sanitizeMultilineText(optList[0], 1500),
          sanitizeMultilineText(optList[1], 1500),
          sanitizeMultilineText(optList[2], 1500),
          sanitizeMultilineText(optList[3], 1500),
        ];
      }

      if (!finalAnswer) {
        errors.push({
          line: answerLine,
          message: `Q${qNum} (MCQ): Missing "Answer:" (expected 1, 2, 3, or 4).`,
        });
      } else if (!['1', '2', '3', '4'].includes(finalAnswer)) {
        errors.push({
          line: answerLine,
          message: `Q${qNum} (MCQ): Invalid Answer "${finalAnswer}". Must be 1, 2, 3, or 4.`,
        });
      }
    } else if (qType === 'NUMERICAL') {
      if (!finalAnswer) {
        errors.push({
          line: answerLine,
          message: `Q${qNum} (NUMERICAL): Missing "Answer:".`,
        });
      } else {
        const numVal = Number(finalAnswer);
        if (!Number.isFinite(numVal)) {
          errors.push({
            line: answerLine,
            message: `Q${qNum} (NUMERICAL): Answer "${finalAnswer}" is not a valid number.`,
          });
        }
      }

      const tolVal = Number(toleranceRaw.trim() || '0');
      if (!Number.isFinite(tolVal) || tolVal < 0) {
        errors.push({
          line: toleranceLine,
          message: `Q${qNum} (NUMERICAL): Invalid Tolerance "${toleranceRaw}". Must be >= 0.`,
        });
      } else {
        finalTolerance = tolVal;
      }
    }

    if (resolvedSubject && qType && promptText && finalAnswer) {
      if (qType === 'MCQ' && !finalOptions) return;
      parsedQuestions.push({
        id: generateSafeId(`q${qNum}`),
        index: qNum,
        subject: resolvedSubject,
        chapter: cleanChapter || 'General',
        type: qType,
        prompt: sanitizeMultilineText(promptText, 4000),
        ...(finalOptions ? { options: finalOptions } : {}),
        answer: sanitizeText(finalAnswer, 64),
        tolerance: finalTolerance,
        ...(trapLines.join('\n').trim()
          ? { trap: sanitizeMultilineText(trapLines.join('\n').trim(), 2000) }
          : {}),
        ...(approachLines.join('\n').trim()
          ? { approach: sanitizeMultilineText(approachLines.join('\n').trim(), 3000) }
          : {}),
      });
    }
  });

  // Determine final subject list (respecting header order if provided, plus any inferred subjects)
  const finalSubjects: CbtSubject[] = [];
  for (const s of headerSubjects) {
    if (!finalSubjects.includes(s)) finalSubjects.push(s);
  }
  for (const s of CBT_SUBJECT_ORDER) {
    if (inferredSubjectsSet.has(s) && !finalSubjects.includes(s)) {
      finalSubjects.push(s);
    }
  }

  // Warn if header declared a subject with 0 questions
  for (const hs of headerSubjects) {
    if (!inferredSubjectsSet.has(hs) && parsedQuestions.length > 0) {
      warnings.push(`Header lists "${hs}", but 0 questions were found for ${hs}.`);
    }
  }

  const subjectBreakdown: CbtSubjectPreview[] = CBT_SUBJECT_ORDER.map(subj => {
    const qs = parsedQuestions.filter(q => q.subject === subj);
    return {
      subject: subj,
      total: qs.length,
      mcq: qs.filter(q => q.type === 'MCQ').length,
      numerical: qs.filter(q => q.type === 'NUMERICAL').length,
    };
  }).filter(b => b.total > 0);

  const detectedChapters = Array.from(chaptersSet);

  if (errors.length > 0 || parsedQuestions.length === 0 || !markingMCQ || !markingNumerical) {
    return {
      test: null,
      errors,
      warnings,
      subjectBreakdown,
      detectedChapters,
    };
  }

  const syllabusRaw = syllabusLines.map(l => l.trim()).filter(Boolean).join('\n');
  const test: CbtTest = {
    id: generateSafeId('cbttest'),
    title: sanitizeText(title, 180),
    testType: sanitizeText(testType || 'Part Test', 80),
    subjects: finalSubjects.length > 0 ? finalSubjects : ['Physics'],
    syllabus: parseSyllabusEntries(syllabusLines),
    syllabusRaw: sanitizeMultilineText(syllabusRaw, 4000),
    durationMinutes: Math.round(durationMinutes),
    markingMCQ,
    markingNumerical,
    instructions: sanitizeMultilineText(
      instructionsLines.join('\n').trim() ||
        'All questions are compulsory. Round numerical answers to the nearest integer unless specified.',
      2000
    ),
    questions: parsedQuestions,
    createdAt: Date.now(),
  };

  return {
    test,
    errors,
    warnings,
    subjectBreakdown,
    detectedChapters,
  };
}

/**
 * Evaluates a user's response for either MCQ or NUMERICAL question.
 */
export function evaluateCbtResponse(question: CbtQuestion, userAnswer: string): boolean {
  const trimmed = (userAnswer ?? '').trim();
  if (!trimmed) return false;

  if (question.type === 'MCQ') {
    return trimmed === question.answer.trim();
  }

  const userNum = Number(trimmed);
  const correctNum = Number(question.answer.trim());
  if (!Number.isFinite(userNum) || !Number.isFinite(correctNum)) return false;
  const tol = Number.isFinite(question.tolerance) && question.tolerance >= 0 ? question.tolerance : 0;
  return Math.abs(userNum - correctNum) <= tol + 1e-9;
}

/**
 * Builds a complete, isolated CbtAttempt record from an active test session.
 */
export function buildCbtAttempt(params: {
  test: CbtTest;
  untimed: boolean;
  startedAt: number;
  totalTimeSeconds: number;
  responses: Record<string, string>;
  marked: Record<string, boolean>;
  questionTimes: Record<string, number>;
}): CbtAttempt {
  const { test, untimed, startedAt, totalTimeSeconds, responses, marked, questionTimes } = params;

  const attemptRecords: CbtQuestionAttemptRecord[] = test.questions.map(q => {
    const rawResp = (responses[q.id] ?? '').trim();
    const isAttempted = rawResp.length > 0;
    const isMarked = Boolean(marked[q.id]);
    const scheme = q.type === 'MCQ' ? test.markingMCQ : test.markingNumerical;
    const isCorrect = isAttempted ? evaluateCbtResponse(q, rawResp) : false;

    // NTA rule: Answered & Marked for Review is counted toward evaluation.
    // Unattempted & Marked for Review is not attempted (0 marks).
    const marksAwarded = !isAttempted ? 0 : isCorrect ? scheme.correct : -scheme.incorrect;

    return {
      questionId: q.id,
      questionIndex: q.index,
      subject: q.subject,
      chapter: q.chapter,
      type: q.type,
      userAnswer: rawResp,
      correctAnswer: q.answer,
      isAttempted,
      isCorrect,
      isMarked,
      marksAwarded,
      maxMarks: scheme.correct,
      timeSpentSeconds: Math.max(0, Math.round(questionTimes[q.id] ?? 0)),
    };
  });

  const totalScore = attemptRecords.reduce((s, r) => s + r.marksAwarded, 0);
  const maxScore = attemptRecords.reduce((s, r) => s + r.maxMarks, 0);
  const attemptedCount = attemptRecords.filter(r => r.isAttempted).length;
  const correctCount = attemptRecords.filter(r => r.isCorrect).length;
  const incorrectCount = attemptRecords.filter(r => r.isAttempted && !r.isCorrect).length;
  const unattemptedCount = attemptRecords.length - attemptedCount;
  const accuracy = attemptedCount > 0 ? (correctCount / attemptedCount) * 100 : 0;

  const subjectBreakdown: CbtSubjectBreakdown[] = test.subjects.map(subj => {
    const recs = attemptRecords.filter(r => r.subject === subj);
    const att = recs.filter(r => r.isAttempted).length;
    const corr = recs.filter(r => r.isCorrect).length;
    const inc = recs.filter(r => r.isAttempted && !r.isCorrect).length;
    const unatt = recs.length - att;
    const sc = recs.reduce((s, r) => s + r.marksAwarded, 0);
    const mx = recs.reduce((s, r) => s + r.maxMarks, 0);
    const tSec = recs.reduce((s, r) => s + r.timeSpentSeconds, 0);
    return {
      subject: subj,
      totalQuestions: recs.length,
      attempted: att,
      correct: corr,
      incorrect: inc,
      unattempted: unatt,
      score: sc,
      maxScore: mx,
      accuracy: att > 0 ? (corr / att) * 100 : 0,
      timeSpentSeconds: tSec,
    };
  });

  // Chapter breakdown
  const chapterMap = new Map<string, CbtQuestionAttemptRecord[]>();
  for (const rec of attemptRecords) {
    const key = `${rec.subject}::${rec.chapter}`;
    const arr = chapterMap.get(key) ?? [];
    arr.push(rec);
    chapterMap.set(key, arr);
  }

  const chapterBreakdown: CbtChapterBreakdown[] = Array.from(chapterMap.values()).map(recs => {
    const first = recs[0];
    const att = recs.filter(r => r.isAttempted).length;
    const corr = recs.filter(r => r.isCorrect).length;
    const inc = recs.filter(r => r.isAttempted && !r.isCorrect).length;
    const totSec = recs.reduce((s, r) => s + r.timeSpentSeconds, 0);
    return {
      subject: first.subject,
      chapter: first.chapter,
      totalQuestions: recs.length,
      attempted: att,
      correct: corr,
      incorrect: inc,
      accuracy: att > 0 ? (corr / att) * 100 : 0,
      totalTimeSeconds: totSec,
      avgTimeSeconds: recs.length > 0 ? Math.round(totSec / recs.length) : 0,
    };
  });

  return {
    id: generateSafeId('cbtatt'),
    testId: test.id,
    testTitle: test.title,
    testType: test.testType,
    subjects: test.subjects,
    untimed,
    startedAt,
    submittedAt: Date.now(),
    totalTimeSeconds: Math.max(0, Math.round(totalTimeSeconds)),
    durationMinutes: test.durationMinutes,
    totalScore,
    maxScore,
    accuracy,
    totalQuestions: attemptRecords.length,
    attemptedCount,
    correctCount,
    incorrectCount,
    unattemptedCount,
    subjectBreakdown,
    chapterBreakdown,
    responses: attemptRecords,
  };
}

export function formatDurationClock(totalSeconds: number): string {
  const sec = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (h > 0) return `${pad(h)}:${pad(m)}:${pad(s)}`;
  return `${pad(m)}:${pad(s)}`;
}

export function generateAttemptAuditMarkdown(attempt: CbtAttempt, test?: CbtTest): string {
  const lines: string[] = [];
  lines.push(`# ${attempt.testTitle} — Mistake Audit`);
  lines.push(
    `- **Submitted:** ${new Date(attempt.submittedAt).toLocaleString()} | **Mode:** ${
      attempt.untimed ? 'Untimed' : `${attempt.durationMinutes}m Timed`
    }`
  );
  lines.push(
    `- **Score:** ${attempt.totalScore} / ${attempt.maxScore} | **Accuracy:** ${attempt.accuracy.toFixed(
      1
    )}% | **Time Taken:** ${formatDurationClock(attempt.totalTimeSeconds)}`
  );
  lines.push(
    `- **Breakdown:** ${attempt.correctCount} Correct · ${attempt.incorrectCount} Incorrect · ${attempt.unattemptedCount} Unattempted`
  );
  lines.push('');

  if (attempt.subjectBreakdown.length > 1) {
    lines.push('## Subject Breakdown');
    lines.push('| Subject | Score | Accuracy | Correct | Incorrect | Unattempted | Time |');
    lines.push('|---|---:|---:|---:|---:|---:|---:|');
    for (const s of attempt.subjectBreakdown) {
      lines.push(
        `| ${s.subject} | ${s.score}/${s.maxScore} | ${s.accuracy.toFixed(1)}% | ${s.correct} | ${s.incorrect} | ${s.unattempted} | ${formatDurationClock(s.timeSpentSeconds)} |`
      );
    }
    lines.push('');
  }

  lines.push('## Chapter Breakdown');
  lines.push('| Subject | Chapter | Qs | Correct | Incorrect | Accuracy | Avg Time |');
  lines.push('|---|---|---:|---:|---:|---:|---:|');
  for (const c of attempt.chapterBreakdown) {
    lines.push(
      `| ${c.subject} | ${c.chapter} | ${c.totalQuestions} | ${c.correct} | ${c.incorrect} | ${c.accuracy.toFixed(1)}% | ${c.avgTimeSeconds}s |`
    );
  }
  lines.push('');

  const reviewItems = attempt.responses.filter(
    r => !r.isCorrect || r.mistakeTag || r.personalNote || r.timeSpentSeconds > 120
  );
  lines.push(`## Audited Questions (${reviewItems.length})`);
  lines.push('');

  for (const r of reviewItems) {
    const q = test?.questions.find(item => item.id === r.questionId || item.index === r.questionIndex);
    const status = !r.isAttempted ? 'UNATTEMPTED' : r.isCorrect ? 'CORRECT' : 'INCORRECT';
    lines.push(`### Q${r.questionIndex} · ${r.subject} — ${r.chapter} [${r.type}] (${status})`);
    lines.push(
      `- **Your Answer:** ${r.userAnswer || '—'} | **Correct Answer:** ${r.correctAnswer} | **Marks:** ${
        r.marksAwarded > 0 ? `+${r.marksAwarded}` : r.marksAwarded
      } | **Time:** ${r.timeSpentSeconds}s`
    );
    if (r.mistakeTag) lines.push(`- **Error Tag:** ${r.mistakeTag}`);
    if (r.personalNote) lines.push(`- **Personal Note:** ${r.personalNote}`);
    if (q?.prompt) lines.push(`\n**Prompt:**\n${q.prompt}\n`);
    if (q?.trap) lines.push(`- **Trap:** ${q.trap}`);
    if (q?.approach) lines.push(`- **Approach:** ${q.approach}`);
    lines.push('');
  }

  return lines.join('\n');
}

// ─── JSON Sanitization for Isolated Vault Import / Export ─────────

const VALID_MISTAKE_TAGS: CbtMistakeTag[] = [
  'Conceptual Gap',
  'Calculation / Sign Slip',
  'Time Trap',
  'Question Selection Error',
];

export function sanitizeCbtTestJson(raw: unknown): CbtTest | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const title = sanitizeText(o.title, 180);
  if (!title || !Array.isArray(o.questions) || o.questions.length === 0) return null;

  const questions: CbtQuestion[] = [];
  for (let i = 0; i < o.questions.length; i++) {
    const qRaw = o.questions[i];
    if (!qRaw || typeof qRaw !== 'object') continue;
    const qr = qRaw as Record<string, unknown>;
    const subj = normalizeCbtSubject(String(qr.subject ?? ''));
    const qType = String(qr.type ?? '').toUpperCase() === 'NUMERICAL' ? 'NUMERICAL' : String(qr.type ?? '').toUpperCase() === 'MCQ' ? 'MCQ' : null;
    const prompt = sanitizeMultilineText(qr.prompt, 4000);
    const answer = sanitizeText(qr.answer, 64);
    if (!subj || !qType || !prompt || !answer) continue;

    let options: [string, string, string, string] | undefined;
    if (qType === 'MCQ') {
      if (!Array.isArray(qr.options) || qr.options.length !== 4) continue;
      const mapped = qr.options.map(opt => sanitizeMultilineText(opt, 1500));
      if (mapped.some(m => !m)) continue;
      options = [mapped[0], mapped[1], mapped[2], mapped[3]];
      if (!['1', '2', '3', '4'].includes(answer)) continue;
    }

    questions.push({
      id: sanitizeText(qr.id, 64) || generateSafeId(`q${i + 1}`),
      index: i + 1,
      subject: subj,
      chapter: sanitizeText(qr.chapter, 160) || 'General',
      type: qType,
      prompt,
      ...(options ? { options } : {}),
      answer,
      tolerance: clampNumber(qr.tolerance, 0, 1000, 0),
      ...(typeof qr.trap === 'string' && qr.trap.trim()
        ? { trap: sanitizeMultilineText(qr.trap, 2000) }
        : {}),
      ...(typeof qr.approach === 'string' && qr.approach.trim()
        ? { approach: sanitizeMultilineText(qr.approach, 3000) }
        : {}),
    });
  }

  if (questions.length === 0) return null;

  const subjects = Array.from(
    new Set(
      (Array.isArray(o.subjects) ? o.subjects : [])
        .map(s => normalizeCbtSubject(String(s)))
        .filter((s): s is CbtSubject => s !== null)
    )
  );
  for (const q of questions) {
    if (!subjects.includes(q.subject)) subjects.push(q.subject);
  }

  const parseScheme = (val: unknown): CbtMarkingScheme => {
    if (val && typeof val === 'object') {
      const rec = val as Record<string, unknown>;
      return {
        correct: clampNumber(rec.correct, 0, 100, 4),
        incorrect: Math.abs(clampNumber(rec.incorrect, -100, 100, 1)),
      };
    }
    return { correct: 4, incorrect: 1 };
  };

  const syllabusRaw = sanitizeMultilineText(o.syllabusRaw, 4000);
  const syllabus = syllabusRaw ? parseSyllabusEntries(syllabusRaw.split('\n')) : [];

  return {
    id: sanitizeText(o.id, 64) || generateSafeId('cbttest'),
    title,
    testType: sanitizeText(o.testType, 80) || 'Part Test',
    subjects,
    syllabus,
    syllabusRaw,
    durationMinutes: clampNumber(o.durationMinutes, 1, 600, 180),
    markingMCQ: parseScheme(o.markingMCQ),
    markingNumerical: parseScheme(o.markingNumerical),
    instructions:
      sanitizeMultilineText(o.instructions, 2000) ||
      'All questions are compulsory. Round numerical answers to the nearest integer unless specified.',
    questions,
    createdAt: clampNumber(o.createdAt, 0, Date.now() + 86400000 * 365, Date.now()),
  };
}

export function sanitizeCbtAttemptJson(raw: unknown): CbtAttempt | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const id = sanitizeText(o.id, 64);
  const testId = sanitizeText(o.testId, 64);
  const testTitle = sanitizeText(o.testTitle, 180);
  if (!id || !testId || !testTitle || !Array.isArray(o.responses)) return null;

  const responses: CbtQuestionAttemptRecord[] = [];
  for (const rRaw of o.responses) {
    if (!rRaw || typeof rRaw !== 'object') continue;
    const rr = rRaw as Record<string, unknown>;
    const subj = normalizeCbtSubject(String(rr.subject ?? ''));
    const qType: CbtQuestionType =
      String(rr.type ?? '').toUpperCase() === 'NUMERICAL' ? 'NUMERICAL' : 'MCQ';
    if (!subj) continue;
    const mistakeTag = VALID_MISTAKE_TAGS.includes(rr.mistakeTag as CbtMistakeTag)
      ? (rr.mistakeTag as CbtMistakeTag)
      : undefined;

    responses.push({
      questionId: sanitizeText(rr.questionId, 64) || generateSafeId('q'),
      questionIndex: clampNumber(rr.questionIndex, 1, 1000, responses.length + 1),
      subject: subj,
      chapter: sanitizeText(rr.chapter, 160) || 'General',
      type: qType,
      userAnswer: sanitizeText(rr.userAnswer, 64),
      correctAnswer: sanitizeText(rr.correctAnswer, 64),
      isAttempted: Boolean(rr.isAttempted),
      isCorrect: Boolean(rr.isCorrect),
      isMarked: Boolean(rr.isMarked),
      marksAwarded: clampNumber(rr.marksAwarded, -100, 100, 0),
      maxMarks: clampNumber(rr.maxMarks, 0, 100, 4),
      timeSpentSeconds: clampNumber(rr.timeSpentSeconds, 0, 86400, 0),
      ...(mistakeTag ? { mistakeTag } : {}),
      ...(typeof rr.personalNote === 'string' && rr.personalNote.trim()
        ? { personalNote: sanitizeMultilineText(rr.personalNote, 2000) }
        : {}),
    });
  }

  if (responses.length === 0) return null;

  const subjects = Array.from(
    new Set(
      (Array.isArray(o.subjects) ? o.subjects : responses.map(r => r.subject))
        .map(s => normalizeCbtSubject(String(s)))
        .filter((s): s is CbtSubject => s !== null)
    )
  );

  const subjectBreakdown: CbtSubjectBreakdown[] = Array.isArray(o.subjectBreakdown)
    ? (o.subjectBreakdown as Record<string, unknown>[])
        .map(sb => {
          const subj = normalizeCbtSubject(String(sb?.subject ?? ''));
          if (!subj) return null;
          return {
            subject: subj,
            totalQuestions: clampNumber(sb.totalQuestions, 0, 500, 0),
            attempted: clampNumber(sb.attempted, 0, 500, 0),
            correct: clampNumber(sb.correct, 0, 500, 0),
            incorrect: clampNumber(sb.incorrect, 0, 500, 0),
            unattempted: clampNumber(sb.unattempted, 0, 500, 0),
            score: clampNumber(sb.score, -2000, 5000, 0),
            maxScore: clampNumber(sb.maxScore, 0, 5000, 0),
            accuracy: clampNumber(sb.accuracy, 0, 100, 0),
            timeSpentSeconds: clampNumber(sb.timeSpentSeconds, 0, 86400, 0),
          };
        })
        .filter((x): x is CbtSubjectBreakdown => x !== null)
    : [];

  const chapterBreakdown: CbtChapterBreakdown[] = Array.isArray(o.chapterBreakdown)
    ? (o.chapterBreakdown as Record<string, unknown>[])
        .map(cb => {
          const subj = normalizeCbtSubject(String(cb?.subject ?? ''));
          if (!subj) return null;
          return {
            subject: subj,
            chapter: sanitizeText(cb.chapter, 160) || 'General',
            totalQuestions: clampNumber(cb.totalQuestions, 0, 500, 0),
            attempted: clampNumber(cb.attempted, 0, 500, 0),
            correct: clampNumber(cb.correct, 0, 500, 0),
            incorrect: clampNumber(cb.incorrect, 0, 500, 0),
            accuracy: clampNumber(cb.accuracy, 0, 100, 0),
            avgTimeSeconds: clampNumber(cb.avgTimeSeconds, 0, 86400, 0),
            totalTimeSeconds: clampNumber(cb.totalTimeSeconds, 0, 86400, 0),
          };
        })
        .filter((x): x is CbtChapterBreakdown => x !== null)
    : [];

  return {
    id,
    testId,
    testTitle,
    testType: sanitizeText(o.testType, 80) || 'Part Test',
    subjects,
    untimed: Boolean(o.untimed),
    startedAt: clampNumber(o.startedAt, 0, Date.now() + 86400000, Date.now()),
    submittedAt: clampNumber(o.submittedAt, 0, Date.now() + 86400000, Date.now()),
    totalTimeSeconds: clampNumber(o.totalTimeSeconds, 0, 86400, 0),
    durationMinutes: clampNumber(o.durationMinutes, 1, 600, 180),
    totalScore: clampNumber(o.totalScore, -2000, 5000, 0),
    maxScore: clampNumber(o.maxScore, 1, 5000, 300),
    accuracy: clampNumber(o.accuracy, 0, 100, 0),
    totalQuestions: clampNumber(o.totalQuestions, 1, 1000, responses.length),
    attemptedCount: clampNumber(o.attemptedCount, 0, 1000, 0),
    correctCount: clampNumber(o.correctCount, 0, 1000, 0),
    incorrectCount: clampNumber(o.incorrectCount, 0, 1000, 0),
    unattemptedCount: clampNumber(o.unattemptedCount, 0, 1000, 0),
    subjectBreakdown,
    chapterBreakdown,
    responses,
  };
}
