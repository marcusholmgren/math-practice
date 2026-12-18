export interface Problem {
  question: string;
  options: string[];
  correctAnswer: string;
}

export type Difficulty = "easy" | "medium" | "hard";
export type Operation = "addition" | "subtraction" | "multiplication" | "division";

export const DIFFICULTIES: readonly Difficulty[] = ["easy", "medium", "hard"];
export const DEFAULT_DIFFICULTY: Difficulty = "medium";

/** Maps any input (e.g. an untrusted query string value) to a supported difficulty. */
export function normalizeDifficulty(value: string | null | undefined): Difficulty {
  const v = value?.toLowerCase();
  return DIFFICULTIES.includes(v as Difficulty) ? (v as Difficulty) : DEFAULT_DIFFICULTY;
}

type Range = readonly [min: number, max: number];

/**
 * Difficulty strategy per operation.
 *
 * - Easy:   number facts within 10 / small times tables, never trivial zeros.
 * - Medium: two-digit add/subtract with carrying and borrowing, full 2–12 times tables.
 * - Hard:   three-digit add/subtract, two-digit × one/two-digit multiplication and
 *           division with two-digit quotients (long division).
 */
export const DIFFICULTY_RANGES = {
  // Both addends
  addition: {
    easy: { a: [1, 10], b: [1, 10] },
    medium: { a: [10, 99], b: [10, 99] },
    hard: { a: [100, 999], b: [100, 999] },
  },
  // Minuend `a`; subtrahend `b` is drawn from [b.min, a] so the answer is never negative
  subtraction: {
    easy: { a: [2, 10], b: [1, 10] },
    medium: { a: [20, 99], b: [10, 99] },
    hard: { a: [200, 999], b: [100, 999] },
  },
  // The two factors (order is shuffled)
  multiplication: {
    easy: { a: [1, 10], b: [1, 5] },
    medium: { a: [2, 12], b: [2, 12] },
    hard: { a: [11, 50], b: [3, 12] },
  },
  // Divisor `a` and quotient `b`; the dividend is a * b so the answer is always whole
  division: {
    easy: { a: [1, 5], b: [1, 10] },
    medium: { a: [2, 12], b: [2, 12] },
    hard: { a: [3, 12], b: [11, 50] },
  },
} as const satisfies Record<Operation, Record<Difficulty, { a: Range; b: Range }>>;

const SYMBOLS: Record<Operation, string> = {
  addition: "+",
  subtraction: "-",
  multiplication: "*",
  division: "/",
};

function randomInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function fromRange([min, max]: Range): number {
  return randomInt(min, max);
}

function isOperation(value: string): value is Operation {
  return value in SYMBOLS;
}

function generateOperands(operation: Operation, difficulty: Difficulty) {
  const { a, b } = DIFFICULTY_RANGES[operation][difficulty];

  switch (operation) {
    case "addition": {
      const num1 = fromRange(a);
      const num2 = fromRange(b);
      return { num1, num2, answer: num1 + num2 };
    }
    case "subtraction": {
      const num1 = fromRange(a);
      const num2 = randomInt(b[0], Math.min(b[1], num1));
      return { num1, num2, answer: num1 - num2 };
    }
    case "multiplication": {
      let num1 = fromRange(a);
      let num2 = fromRange(b);
      if (Math.random() < 0.5) [num1, num2] = [num2, num1];
      return { num1, num2, answer: num1 * num2 };
    }
    case "division": {
      const divisor = fromRange(a);
      const quotient = fromRange(b);
      return { num1: divisor * quotient, num2: divisor, answer: quotient };
    }
  }
}

/**
 * Wrong answers modelled on typical mistakes, so they are not easy to rule out:
 * off-by-one/two counting slips, carry/borrow errors (±10, ±100), using the wrong
 * operation, and neighbouring times-table facts (answer ± one of the factors).
 */
function mistakeCandidates(
  operation: Operation,
  difficulty: Difficulty,
  num1: number,
  num2: number,
  answer: number
): number[] {
  const candidates = [answer + 1, answer - 1, answer + 2, answer - 2];

  switch (operation) {
    case "addition":
    case "subtraction":
      if (difficulty !== "easy") candidates.push(answer + 10, answer - 10);
      if (difficulty === "hard") candidates.push(answer + 100, answer - 100);
      // Used the other operation by mistake
      candidates.push(operation === "addition" ? Math.abs(num1 - num2) : num1 + num2);
      break;
    case "multiplication":
      candidates.push(answer + num1, answer - num1, answer + num2, answer - num2);
      if (difficulty !== "easy") candidates.push(answer + 10, answer - 10);
      break;
    case "division":
      if (difficulty === "hard") candidates.push(answer + 10, answer - 10);
      break;
  }
  return candidates;
}

function shuffle<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function generateOptions(
  operation: Operation,
  difficulty: Difficulty,
  num1: number,
  num2: number,
  answer: number
): string[] {
  const distractors = new Set<number>();
  const valid = (n: number) => n >= 0 && n !== answer;

  for (const n of shuffle(mistakeCandidates(operation, difficulty, num1, num2, answer))) {
    if (distractors.size === 3) break;
    if (valid(n)) distractors.add(n);
  }
  // Fallback for very small answers where few mistakes are non-negative
  for (let step = 3; distractors.size < 3; step++) {
    if (valid(answer + step)) distractors.add(answer + step);
    if (distractors.size < 3 && valid(answer - step)) distractors.add(answer - step);
  }

  return shuffle([answer, ...distractors].map(String));
}

export function generateProblem(difficulty: string, operationType: string): Problem {
  const operation = operationType.toLowerCase();
  if (!isOperation(operation)) {
    throw new Error(
      `Invalid operation type: ${operationType}. Choose 'addition', 'subtraction', 'multiplication', or 'division'.`
    );
  }
  const level = normalizeDifficulty(difficulty);
  const { num1, num2, answer } = generateOperands(operation, level);

  return {
    question: `What is ${num1} ${SYMBOLS[operation]} ${num2}?`,
    options: generateOptions(operation, level, num1, num2, answer),
    correctAnswer: answer.toString(),
  };
}
