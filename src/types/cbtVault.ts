// Isolated types for Custom CBT Practice Test & Vault module.
// Strictly separated from main mock test types and contains zero difficulty tags.

export type CbtSubject = 'Physics' | 'Chemistry' | 'Mathematics';

export type CbtQuestionType = 'MCQ' | 'NUMERICAL';

export type CbtTheme = 'nta-light' | 'dark';

export interface CbtMarkingScheme {
  correct: number;
  incorrect: number; // positive deduction magnitude, e.g. 1 means -1 on wrong
}

export interface CbtSyllabusEntry {
  subject?: CbtSubject;
  raw: string;
  topics: string[];
}

export interface CbtQuestion {
  id: string;
  index: number; // 1-based global index in test
  subject: CbtSubject;
  chapter: string;
  type: CbtQuestionType;
  prompt: string;
  options?: [string, string, string, string]; // 4 options for MCQ
  answer: string; // '1' | '2' | '3' | '4' for MCQ, numeric string for NUMERICAL
  tolerance: number; // default 0 for NUMERICAL
  trap?: string;
  approach?: string;
}

export interface CbtTest {
  id: string;
  title: string;
  testType: string;
  subjects: CbtSubject[];
  syllabus: CbtSyllabusEntry[];
  syllabusRaw: string;
  durationMinutes: number;
  markingMCQ: CbtMarkingScheme;
  markingNumerical: CbtMarkingScheme;
  instructions: string;
  questions: CbtQuestion[];
  createdAt: number;
}

export type CbtPaletteStatus =
  | 'not-visited'
  | 'not-answered'
  | 'answered'
  | 'marked'
  | 'answered-marked';

export type CbtMistakeTag =
  | 'Conceptual Gap'
  | 'Calculation / Sign Slip'
  | 'Time Trap'
  | 'Question Selection Error';

export interface CbtQuestionAttemptRecord {
  questionId: string;
  questionIndex: number;
  subject: CbtSubject;
  chapter: string;
  type: CbtQuestionType;
  userAnswer: string;
  correctAnswer: string;
  isAttempted: boolean;
  isCorrect: boolean;
  isMarked: boolean;
  marksAwarded: number;
  maxMarks: number;
  timeSpentSeconds: number;
  mistakeTag?: CbtMistakeTag;
  personalNote?: string;
}

export interface CbtSubjectBreakdown {
  subject: CbtSubject;
  totalQuestions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  unattempted: number;
  score: number;
  maxScore: number;
  accuracy: number;
  timeSpentSeconds: number;
}

export interface CbtChapterBreakdown {
  subject: CbtSubject;
  chapter: string;
  totalQuestions: number;
  attempted: number;
  correct: number;
  incorrect: number;
  accuracy: number;
  avgTimeSeconds: number;
  totalTimeSeconds: number;
}

export interface CbtAttempt {
  id: string;
  testId: string;
  testTitle: string;
  testType: string;
  subjects: CbtSubject[];
  untimed: boolean;
  startedAt: number;
  submittedAt: number;
  totalTimeSeconds: number;
  durationMinutes: number;
  totalScore: number;
  maxScore: number;
  accuracy: number;
  totalQuestions: number;
  attemptedCount: number;
  correctCount: number;
  incorrectCount: number;
  unattemptedCount: number;
  subjectBreakdown: CbtSubjectBreakdown[];
  chapterBreakdown: CbtChapterBreakdown[];
  responses: CbtQuestionAttemptRecord[];
}

export interface CbtDraftState {
  testId: string;
  testTitle: string;
  untimed: boolean;
  startedAt: number;
  lastSavedAt: number;
  remainingSeconds: number; // used when untimed === false
  elapsedSeconds: number; // total active time
  currentQuestionIndex: number; // 0-based index into test.questions
  responses: Record<string, string>; // questionId -> user answer
  visited: Record<string, boolean>;
  marked: Record<string, boolean>;
  questionTimes: Record<string, number>; // questionId -> seconds spent
}

export interface CbtParseError {
  line: number;
  message: string;
}

export interface CbtSubjectPreview {
  subject: CbtSubject;
  total: number;
  mcq: number;
  numerical: number;
}

export interface CbtParseResult {
  test: CbtTest | null;
  errors: CbtParseError[];
  warnings: string[];
  subjectBreakdown: CbtSubjectPreview[];
  detectedChapters: string[];
}
