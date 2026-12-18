import { describe, test, expect } from 'vitest';
import {
  DIFFICULTIES,
  DIFFICULTY_RANGES,
  generateProblem,
  normalizeDifficulty,
  type Operation,
  type Problem,
} from './game_engine';

const RUNS = 200; // Problems are random, so sample many of them

const operations: { name: Operation; symbol: string }[] = [
  { name: 'addition', symbol: '+' },
  { name: 'subtraction', symbol: '-' },
  { name: 'multiplication', symbol: '*' },
  { name: 'division', symbol: '/' },
];

const parse = (problem: Problem) => {
  const match = problem.question.match(/^What is (\d+) ([+\-*/]) (\d+)\?$/);
  if (!match) throw new Error('Could not parse question: ' + problem.question);
  return { num1: Number(match[1]), symbol: match[2], num2: Number(match[3]) };
};

const evaluate = (num1: number, symbol: string, num2: number) => {
  switch (symbol) {
    case '+': return num1 + num2;
    case '-': return num1 - num2;
    case '*': return num1 * num2;
    case '/': return num1 / num2;
    default: throw new Error('Unknown symbol ' + symbol);
  }
};

const inRange = (n: number, [min, max]: readonly [number, number]) => n >= min && n <= max;

const sample = (difficulty: string, operation: string) =>
  Array.from({ length: RUNS }, () => generateProblem(difficulty, operation));

describe('GameEngine - generateProblem', () => {
  for (const difficulty of DIFFICULTIES) {
    describe(`${difficulty}`, () => {
      for (const op of operations) {
        describe(op.name, () => {
          test('returns 4 unique, non-negative whole-number options including the answer', () => {
            for (const problem of sample(difficulty, op.name)) {
              expect(parse(problem).symbol).toBe(op.symbol);
              expect(problem.options).toHaveLength(4);
              expect(new Set(problem.options).size).toBe(4);
              expect(problem.options).toContain(problem.correctAnswer);
              for (const option of problem.options) {
                expect(Number.isInteger(Number(option))).toBe(true);
                expect(Number(option)).toBeGreaterThanOrEqual(0);
              }
            }
          });

          test('correctAnswer is the actual whole-number result', () => {
            for (const problem of sample(difficulty, op.name)) {
              const { num1, symbol, num2 } = parse(problem);
              const expected = evaluate(num1, symbol, num2);
              expect(Number.isInteger(expected)).toBe(true);
              expect(expected).toBeGreaterThanOrEqual(0);
              expect(problem.correctAnswer).toBe(String(expected));
            }
          });

          test('operands follow the difficulty ranges', () => {
            const { a, b } = DIFFICULTY_RANGES[op.name][difficulty];
            for (const problem of sample(difficulty, op.name)) {
              const { num1, num2 } = parse(problem);
              switch (op.name) {
                case 'addition':
                  expect(inRange(num1, a) && inRange(num2, b)).toBe(true);
                  break;
                case 'subtraction':
                  expect(inRange(num1, a) && inRange(num2, b)).toBe(true);
                  expect(num2).toBeLessThanOrEqual(num1);
                  break;
                case 'multiplication':
                  // Factor order is shuffled
                  expect(
                    (inRange(num1, a) && inRange(num2, b)) || (inRange(num1, b) && inRange(num2, a))
                  ).toBe(true);
                  break;
                case 'division':
                  // num2 is the divisor, the quotient is the answer
                  expect(inRange(num2, a)).toBe(true);
                  expect(num2).not.toBe(0);
                  expect(inRange(Number(problem.correctAnswer), b)).toBe(true);
                  break;
              }
            }
          });
        });
      }
    });
  }

  test('each level is harder than the one before it', () => {
    const maxAnswer = (difficulty: string, operation: string) =>
      Math.max(...sample(difficulty, operation).map((p) => Number(p.correctAnswer)));

    for (const op of operations) {
      const ranges = DIFFICULTY_RANGES[op.name];
      expect(ranges.medium.a[1] * ranges.medium.b[1]).toBeGreaterThan(ranges.easy.a[1] * ranges.easy.b[1]);
      expect(ranges.hard.a[1] * ranges.hard.b[1]).toBeGreaterThan(ranges.medium.a[1] * ranges.medium.b[1]);
    }
    expect(maxAnswer('hard', 'addition')).toBeGreaterThan(maxAnswer('medium', 'addition'));
    expect(maxAnswer('hard', 'multiplication')).toBeGreaterThan(maxAnswer('medium', 'multiplication'));
  });

  test('easy problems never use zero as an operand', () => {
    for (const op of operations) {
      for (const problem of sample('easy', op.name)) {
        const { num1, num2 } = parse(problem);
        expect(num1).toBeGreaterThan(0);
        expect(num2).toBeGreaterThan(0);
      }
    }
  });

  test('wrong answers in hard multiplication include near-miss mistakes', () => {
    // Distractors are drawn from common mistakes, so they stay close to the answer
    for (const problem of sample('hard', 'multiplication')) {
      const { num1, num2 } = parse(problem);
      const answer = Number(problem.correctAnswer);
      const maxGap = Math.max(num1, num2, 10);
      for (const option of problem.options) {
        expect(Math.abs(Number(option) - answer)).toBeLessThanOrEqual(maxGap);
      }
    }
  });

  test('unknown difficulty falls back to medium', () => {
    const { a, b } = DIFFICULTY_RANGES.addition.medium;
    for (const problem of sample('impossible', 'addition')) {
      const { num1, num2 } = parse(problem);
      expect(inRange(num1, a) && inRange(num2, b)).toBe(true);
    }
  });

  test('should throw error for invalid operation type', () => {
    expect(() => generateProblem('easy', 'modulo')).toThrow(
      "Invalid operation type: modulo. Choose 'addition', 'subtraction', 'multiplication', or 'division'."
    );
  });
});

describe('normalizeDifficulty', () => {
  test.each([
    ['easy', 'easy'],
    ['MEDIUM', 'medium'],
    ['hard', 'hard'],
    ['', 'medium'],
    [null, 'medium'],
    [undefined, 'medium'],
    ['expert', 'medium'],
  ])('%s -> %s', (input, expected) => {
    expect(normalizeDifficulty(input)).toBe(expected);
  });
});
