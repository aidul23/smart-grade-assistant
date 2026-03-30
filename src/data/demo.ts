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
      description: 'Clear and accurate definition of overfitting, including the concept of model memorizing training data rather than generalizing.',
    },
    {
      id: 'c2',
      name: 'Cause of Overfitting',
      maxMarks: 2,
      description: 'Explanation of why overfitting occurs (e.g., model complexity, insufficient data, noise in training set).',
    },
    {
      id: 'c3',
      name: 'Mitigation Strategies',
      maxMarks: 4,
      description: 'At least two valid mitigation strategies with brief explanation (e.g., regularization, cross-validation, dropout, data augmentation, early stopping).',
    },
  ],
};

export const demoAnswers: StudentAnswer[] = [
  {
    id: 'a1',
    studentName: 'Alice Chen',
    questionId: 'q1',
    text: `Overfitting occurs when a machine learning model learns the training data too well, including its noise and outliers, causing it to perform poorly on new, unseen data. The model essentially memorizes the training examples rather than learning the underlying patterns.

This typically happens when the model is too complex relative to the amount of training data available. For example, using a deep neural network with millions of parameters on a small dataset of a few hundred samples.

To mitigate overfitting, we can use several strategies:
1. Regularization (L1/L2): Adding a penalty term to the loss function that discourages overly complex models by constraining the weights.
2. Cross-validation: Using k-fold cross-validation to evaluate model performance on different subsets of the data, ensuring the model generalizes well.
3. Early stopping: Monitoring validation loss during training and stopping when it begins to increase, even if training loss continues to decrease.`,
  },
  {
    id: 'a2',
    studentName: 'Bob Martinez',
    questionId: 'q1',
    text: `Overfitting is when your model is too good at the training data. It means the accuracy is very high on training but low on test data.

You can fix overfitting by using more data or making the model simpler.`,
  },
  {
    id: 'a3',
    studentName: 'Carol Zhang',
    questionId: 'q1',
    text: `Overfitting is a fundamental challenge in machine learning where a model captures not only the true underlying relationship in the training data but also the random noise and statistical fluctuations. This results in a model with low bias but high variance — it fits the training set almost perfectly but fails to generalize to new observations.

The primary causes include: excessive model complexity (too many parameters relative to training samples), insufficient or non-representative training data, and the presence of noise that the model treats as signal.

Mitigation strategies include:
1. Dropout: Randomly deactivating neurons during training to prevent co-adaptation, forcing the network to learn more robust features.
2. Data augmentation: Artificially expanding the training set through transformations (rotation, flipping, cropping for images) to improve generalization.
3. Regularization: L2 (Ridge) regularization adds a squared magnitude penalty to weights, encouraging smaller, more distributed weight values.
4. Ensemble methods: Combining predictions from multiple models (bagging, boosting) to reduce variance.`,
  },
];

export const demoCourseMaterials = `CS 4820 — Machine Learning Fundamentals
Key Topics: Supervised Learning, Model Evaluation, Bias-Variance Tradeoff, Regularization, Neural Networks, Decision Trees, Ensemble Methods.
Learning Objectives: Students should understand core ML concepts, evaluate model performance, and apply appropriate techniques to prevent common issues like overfitting and underfitting.`;
