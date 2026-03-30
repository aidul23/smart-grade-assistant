import { ExamQuestion, StudentAnswer, AnswerType } from '@/types/exam';

export interface DemoPreset {
  label: string;
  type: AnswerType;
  question: ExamQuestion;
  answer: StudentAnswer;
  courseContext: string;
}

export const demoPresets: DemoPreset[] = [
  {
    label: 'Descriptive — Overfitting',
    type: 'descriptive',
    courseContext: 'CS 4820 — Machine Learning Fundamentals. Key Topics: Supervised Learning, Model Evaluation, Bias-Variance Tradeoff, Regularization.',
    question: {
      id: 'q-desc',
      text: 'Explain overfitting in machine learning and suggest mitigation strategies.',
      type: 'descriptive',
      totalMarks: 10,
      rubric: [
        { id: 'c1', name: 'Definition of Overfitting', maxMarks: 4, description: 'Clear definition including memorization vs. generalization.' },
        { id: 'c2', name: 'Cause of Overfitting', maxMarks: 2, description: 'Why overfitting occurs (model complexity, insufficient data).' },
        { id: 'c3', name: 'Mitigation Strategies', maxMarks: 4, description: 'At least two valid strategies with explanation.' },
      ],
    },
    answer: {
      id: 'a-desc',
      studentName: 'Alice Chen',
      questionId: 'q-desc',
      text: `Overfitting occurs when a machine learning model learns the training data too well, including its noise and outliers, causing it to perform poorly on new, unseen data. The model essentially memorizes the training examples rather than learning the underlying patterns.

This typically happens when the model is too complex relative to the amount of training data available. For example, using a deep neural network with millions of parameters on a small dataset.

To mitigate overfitting:
1. Regularization (L1/L2): Adding a penalty term to the loss function that discourages overly complex models.
2. Cross-validation: Using k-fold cross-validation to evaluate model performance on different subsets.
3. Early stopping: Monitoring validation loss and stopping when it begins to increase.`,
    },
  },
  {
    label: 'Short Answer — Polymorphism',
    type: 'short_answer',
    courseContext: 'CS 2100 — Object-Oriented Programming. Topics: Encapsulation, Inheritance, Polymorphism, Abstraction, Design Patterns.',
    question: {
      id: 'q-short',
      text: 'Define polymorphism in OOP and give one example.',
      type: 'short_answer',
      totalMarks: 5,
      rubric: [
        { id: 'c1', name: 'Definition', maxMarks: 2, description: 'Accurate definition of polymorphism.' },
        { id: 'c2', name: 'Type Mentioned', maxMarks: 1, description: 'Mentions compile-time or runtime polymorphism.' },
        { id: 'c3', name: 'Example', maxMarks: 2, description: 'Correct, concrete example demonstrating polymorphism.' },
      ],
    },
    answer: {
      id: 'a-short',
      studentName: 'Bob Martinez',
      questionId: 'q-short',
      text: `Polymorphism means "many forms." In OOP, it allows objects of different classes to be treated as objects of a common superclass. For example, a method draw() can behave differently for Circle and Rectangle objects — this is runtime polymorphism achieved through method overriding.`,
    },
  },
  {
    label: 'Coding — Fibonacci',
    type: 'coding',
    courseContext: 'CS 1010 — Data Structures & Algorithms. Topics: Recursion, Dynamic Programming, Time Complexity, Space Complexity.',
    question: {
      id: 'q-code',
      text: 'Write a function to compute the nth Fibonacci number efficiently. Explain your approach.',
      type: 'coding',
      totalMarks: 10,
      rubric: [
        { id: 'c1', name: 'Correct Logic', maxMarks: 4, description: 'Algorithm correctly computes Fibonacci numbers.' },
        { id: 'c2', name: 'Efficiency', maxMarks: 3, description: 'Uses memoization or iterative approach (not naive recursion).' },
        { id: 'c3', name: 'Code Quality', maxMarks: 2, description: 'Clean, readable code with proper naming.' },
        { id: 'c4', name: 'Explanation', maxMarks: 1, description: 'Brief explanation of approach and time complexity.' },
      ],
    },
    answer: {
      id: 'a-code',
      studentName: 'Carol Zhang',
      questionId: 'q-code',
      text: `def fibonacci(n):
    """Compute nth Fibonacci number using dynamic programming."""
    if n <= 1:
        return n
    dp = [0] * (n + 1)
    dp[1] = 1
    for i in range(2, n + 1):
        dp[i] = dp[i-1] + dp[i-2]
    return dp[n]

# Time complexity: O(n)
# Space complexity: O(n), can be optimized to O(1)

# This uses bottom-up dynamic programming instead of naive recursion
# which would be O(2^n). We store previously computed values in a
# table to avoid redundant calculations.`,
    },
  },
  {
    label: 'Descriptive — Imperfect',
    type: 'descriptive',
    courseContext: 'CS 4820 — Machine Learning Fundamentals. Key Topics: Supervised Learning, Model Evaluation, Bias-Variance Tradeoff, Regularization.',
    question: {
      id: 'q-desc-imp',
      text: 'Explain overfitting in machine learning and suggest mitigation strategies.',
      type: 'descriptive',
      totalMarks: 10,
      rubric: [
        { id: 'c1', name: 'Definition of Overfitting', maxMarks: 4, description: 'Clear definition including memorization vs. generalization.' },
        { id: 'c2', name: 'Cause of Overfitting', maxMarks: 2, description: 'Why overfitting occurs (model complexity, insufficient data).' },
        { id: 'c3', name: 'Mitigation Strategies', maxMarks: 4, description: 'At least two valid strategies with explanation.' },
      ],
    },
    answer: {
      id: 'a-desc-imp',
      studentName: 'David Park',
      questionId: 'q-desc-imp',
      text: `Overfitting is when a model memorizes noise in the training data and fails on unseen data. It basically learns the training set too well.

One way to fix it is regularization, which adds penalties. Another approach is to use more data or simplify the model.`,
    },
  },
];

export const demoCourseContext = demoPresets[0].courseContext;
export const demoQuestion = demoPresets[0].question;
export const demoAnswer = demoPresets[0].answer;
