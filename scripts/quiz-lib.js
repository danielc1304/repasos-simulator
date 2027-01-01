/**
 * Quiz Library - Core functions for creating and validating quizzes
 * Used by CLI scripts and can be imported programmatically
 */

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const VALID_TYPES = ['multiple_choice', 'multiple_select', 'open_ended'];

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

export function createQuiz(title, description = '') {
  return {
    title,
    description,
    questions: []
  };
}

export function addQuestion(quiz, question) {
  const validated = validateQuestion(question);
  if (!validated.valid) {
    throw new Error(`Invalid question ${question?.id ?? 'unknown'}: ${validated.errors.join(', ')}`);
  }
  quiz.questions.push(validated.question);
  return quiz;
}

export function validateQuestion(question) {
  const errors = [];

  if (!isPlainObject(question)) {
    return { valid: false, errors: ['Question must be an object'], question: null };
  }

  if (typeof question.id !== 'string' || question.id.trim().length === 0) {
    errors.push('Missing or invalid id (non-empty string required)');
  } else if (FORBIDDEN_KEYS.has(question.id)) {
    errors.push(`Reserved id "${question.id}" is not allowed`);
  }

  if (!question.type || !VALID_TYPES.includes(question.type)) {
    errors.push(`Invalid type: must be one of ${VALID_TYPES.join(', ')}`);
  }

  if (typeof question.question !== 'string' || question.question.trim().length === 0) {
    errors.push('Missing or empty question text');
  }

  if (question.explanation !== undefined && question.explanation !== null && typeof question.explanation !== 'string') {
    errors.push('Explanation must be a string');
  }

  if (question.points !== undefined && question.points !== null) {
    if (typeof question.points !== 'number' || !Number.isFinite(question.points) || question.points <= 0) {
      errors.push('Points must be a positive finite number');
    }
  }

  if (question.type === 'multiple_choice' || question.type === 'multiple_select') {
    if (!Array.isArray(question.options) || question.options.length < 2) {
      errors.push('Options array required with at least 2 items');
    } else {
      question.options.forEach((opt, i) => {
        if (typeof opt !== 'string' || opt.trim().length === 0) {
          errors.push(`Option ${i + 1} must be a non-empty string`);
        }
      });
    }
  }

  const optionCount = Array.isArray(question.options) ? question.options.length : 0;

  if (question.type === 'multiple_choice') {
    if (!Number.isInteger(question.correct) || question.correct < 0 || question.correct >= optionCount) {
      errors.push('Correct must be a valid integer option index');
    }
  }

  if (question.type === 'multiple_select') {
    if (!Array.isArray(question.correct) || question.correct.length === 0) {
      errors.push('Correct must be non-empty array of indices');
    } else {
      const seenCorrect = new Set();
      question.correct.forEach(idx => {
        if (!Number.isInteger(idx) || idx < 0 || idx >= optionCount) {
          errors.push(`Correct index ${idx} out of bounds or not an integer`);
        } else if (seenCorrect.has(idx)) {
          errors.push(`Duplicate correct index ${idx}`);
        } else {
          seenCorrect.add(idx);
        }
      });
    }
  }

  if (question.type === 'open_ended') {
    if (!Array.isArray(question.expected_keywords) || question.expected_keywords.length === 0) {
      errors.push('Expected_keywords array required with at least 1 keyword');
    } else {
      question.expected_keywords.forEach((kw, i) => {
        if (typeof kw !== 'string' || kw.trim().length === 0) {
          errors.push(`expected_keywords[${i}] must be a non-empty string`);
        }
      });
    }
  }

  const normalized = {
    id: typeof question.id === 'string' ? question.id.trim() : question.id,
    type: question.type,
    question: typeof question.question === 'string' ? question.question.trim() : question.question,
    explanation: typeof question.explanation === 'string' ? question.explanation : '',
    points: typeof question.points === 'number' && Number.isFinite(question.points) && question.points > 0 ? question.points : 1
  };

  if (question.type === 'multiple_choice' || question.type === 'multiple_select') {
    normalized.options = Array.isArray(question.options) ? question.options.slice() : question.options;
    normalized.correct = Array.isArray(question.correct) ? question.correct.slice() : question.correct;
  }

  if (question.type === 'open_ended') {
    normalized.expected_keywords = Array.isArray(question.expected_keywords)
      ? question.expected_keywords.slice()
      : question.expected_keywords;
  }

  return { valid: errors.length === 0, errors, question: normalized };
}

export function validateQuiz(quiz) {
  const errors = [];

  if (!isPlainObject(quiz)) {
    return { valid: false, errors: ['Quiz must be a JSON object'] };
  }

  if (typeof quiz.title !== 'string' || quiz.title.trim().length === 0) {
    errors.push('Quiz must have a non-empty title');
  }

  if (quiz.description !== undefined && quiz.description !== null && typeof quiz.description !== 'string') {
    errors.push('Quiz description must be a string');
  }

  if (!Array.isArray(quiz.questions) || quiz.questions.length === 0) {
    errors.push('Quiz must have at least one question');
  } else {
    const ids = new Set();
    quiz.questions.forEach((q, i) => {
      const v = validateQuestion(q);
      const qLabel = isPlainObject(q) && q.id ? q.id : 'no-id';
      if (!v.valid) {
        errors.push(`Question ${i + 1} (${qLabel}): ${v.errors.join('; ')}`);
      }
      if (isPlainObject(q) && typeof q.id === 'string' && q.id.trim().length > 0) {
        const trimmedId = q.id.trim();
        if (ids.has(trimmedId)) {
          errors.push(`Duplicate question id: ${trimmedId}`);
        }
        ids.add(trimmedId);
      }
    });
  }

  return { valid: errors.length === 0, errors };
}

export function shuffleQuestions(quiz) {
  const shuffled = { ...quiz, questions: [...quiz.questions] };
  for (let i = shuffled.questions.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled.questions[i], shuffled.questions[j]] = [shuffled.questions[j], shuffled.questions[i]];
  }
  return shuffled;
}

export function getQuizStats(quiz) {
  const byType = Object.create(null);
  let totalPoints = 0;
  quiz.questions.forEach(q => {
    byType[q.type] = (byType[q.type] || 0) + 1;
    totalPoints += typeof q.points === 'number' && Number.isFinite(q.points) && q.points > 0 ? q.points : 1;
  });
  return {
    totalQuestions: quiz.questions.length,
    totalPoints,
    byType
  };
}