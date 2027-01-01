/**
 * Scoring Service - Handles scoring logic for all question types
 */
import { matchKeywords, calculateScore, getOwn, isQuestionAnswered } from '../utils/helpers.js';

export class ScoringService {
  /**
   * Score a single answer
   * @returns {object} { correct: boolean, partial?: number, points: number, details: object }
   */
  static scoreAnswer(question, userAnswer) {
    switch (question.type) {
      case 'multiple_choice':
        return this.scoreMultipleChoice(question, userAnswer);
      case 'multiple_select':
        return this.scoreMultipleSelect(question, userAnswer);
      case 'open_ended':
        return this.scoreOpenEnded(question, userAnswer);
      default:
        return { correct: false, points: 0, details: { userAnswer } };
    }
  }

  static scoreMultipleChoice(question, userAnswer) {
    const isValidChoice = Number.isInteger(userAnswer);
    const correct = isValidChoice && userAnswer === question.correct;
    return {
      correct,
      points: correct ? question.points : 0,
      details: {
        userAnswer: isValidChoice ? userAnswer : undefined,
        correctAnswer: question.correct,
        type: 'multiple_choice'
      }
    };
  }

  static scoreMultipleSelect(question, userAnswer) {
    const optionCount = Array.isArray(question.options) ? question.options.length : 0;
    const sanitizedAnswer = Array.isArray(userAnswer)
      ? Array.from(new Set(userAnswer.filter(idx => Number.isInteger(idx) && idx >= 0 && idx < optionCount)))
      : [];

    const correctSet = new Set(question.correct);
    const userSet = new Set(sanitizedAnswer);

    // All correct selected AND no incorrect selected
    const allCorrectSelected = question.correct.every(idx => userSet.has(idx));
    const noIncorrectSelected = sanitizedAnswer.every(idx => correctSet.has(idx));
    const correct = allCorrectSelected && noIncorrectSelected;

    // Partial credit: net percentage of correct selections
    const totalCorrect = question.correct.length;
    const correctSelected = question.correct.filter(idx => userSet.has(idx)).length;
    const incorrectSelected = sanitizedAnswer.filter(idx => !correctSet.has(idx)).length;
    const partial = totalCorrect > 0 ? (correctSelected - incorrectSelected) / totalCorrect : 0;

    return {
      correct,
      partial: Math.max(0, partial),
      points: correct ? question.points : Math.round(question.points * Math.max(0, partial)),
      details: {
        userAnswer: sanitizedAnswer,
        correctAnswer: question.correct,
        correctSelected,
        incorrectSelected,
        type: 'multiple_select'
      }
    };
  }

  static scoreOpenEnded(question, userAnswer) {
    const text = typeof userAnswer === 'string' ? userAnswer : '';
    const { matched, missing } = matchKeywords(text, question.expected_keywords);
    const totalKeywords = question.expected_keywords.length;
    const matchedCount = matched.length;
    const ratio = totalKeywords > 0 ? matchedCount / totalKeywords : 0;

    // Consider "correct" if matched >= 50% of keywords (pass threshold)
    const correct = ratio >= 0.5;

    return {
      correct,
      partial: ratio,
      // Correct answers get full points; incorrect ones keep proportional
      // partial credit (consistent with multiple_select behavior).
      points: correct ? question.points : Math.round(question.points * ratio),
      details: {
        userAnswer: text,
        matched,
        missing,
        totalKeywords,
        matchedCount,
        ratio,
        type: 'open_ended'
      }
    };
  }

  /**
   * Score entire quiz
   */
  static scoreQuiz(quiz, answers) {
    const results = quiz.questions.map(question => {
      const userAnswer = getOwn(answers, question.id);
      const scored = this.scoreAnswer(question, userAnswer);
      const skipped = !isQuestionAnswered(question, scored.details.userAnswer);
      return { questionId: question.id, skipped, ...scored };
    });

    const totalPoints = quiz.questions.reduce((sum, q) => sum + q.points, 0);
    const earnedPoints = results.reduce((sum, r) => sum + (r.points || 0), 0);
    const correctCount = results.filter(r => r.correct).length;
    const skippedCount = results.filter(r => r.skipped).length;
    const percentage = calculateScore(earnedPoints, totalPoints);

    return {
      results,
      totalPoints,
      earnedPoints,
      correctCount,
      incorrectCount: results.length - correctCount - skippedCount,
      skippedCount,
      percentage,
      passed: percentage >= 70
    };
  }
}