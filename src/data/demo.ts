import { ExamQuestion, StudentAnswer } from '@/types/exam';

export const demoQuestion: ExamQuestion = {
  id: 'q1',
  text: 'Explain overfitting in machine learning and suggest mitigation strategies.',
  type: 'descriptive',
  totalMarks: 10,
  rubric: [
    {
      id: 'c1',
      name: 'Definition of Overfitting',
      maxMarks: 4,
      description: 'Clear and accurate definition including memorization vs. generalization.',
    },
    {
      id: 'c2',
      name: 'Cause of Overfitting',
      maxMarks: 2,
      description: 'Why overfitting occurs (model complexity, insufficient data, noise).',
    },
    {
      id: 'c3',
      name: 'Mitigation Strategies',
      maxMarks: 4,
      description: 'At least two valid strategies with brief explanation.',
    },
  ],
};

export const demoAnswer: StudentAnswer = {
  id: 'a1',
  studentName: 'Alice Chen',
  questionId: 'q1',
  text: `Overfitting occurs when a machine learning model learns the training data too well, including its noise and outliers, causing it to perform poorly on new, unseen data. The model essentially memorizes the training examples rather than learning the underlying patterns.

This typically happens when the model is too complex relative to the amount of training data available. For example, using a deep neural network with millions of parameters on a small dataset.

To mitigate overfitting:
1. Regularization (L1/L2): Adding a penalty term to the loss function that discourages overly complex models.
2. Cross-validation: Using k-fold cross-validation to evaluate model performance on different subsets.
3. Early stopping: Monitoring validation loss and stopping when it begins to increase.`,
};

export const demoCourseContext = `CS 4820 — Machine Learning Fundamentals. Key Topics: Supervised Learning, Model Evaluation, Bias-Variance Tradeoff, Regularization, Neural Networks.`;
