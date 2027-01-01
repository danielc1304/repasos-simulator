/**
 * Quiz Parser Service - Handles quiz validation and normalization
 */
import { validateQuiz, deepClone, parseQuizFile, isPlainObject } from '../utils/helpers.js';

export class QuizParser {
  static parse(rawQuiz) {
    if (!isPlainObject(rawQuiz) || !Array.isArray(rawQuiz.questions)) {
      const validation = validateQuiz(rawQuiz);
      throw new Error(`Quiz inválido:\n${validation.errors.join('\n')}`);
    }

    const quiz = deepClone(rawQuiz);

    // Collect existing valid string IDs so generated IDs never collide
    const usedIds = new Set();
    for (const q of quiz.questions) {
      if (isPlainObject(q) && typeof q.id === 'string' && q.id.trim().length > 0) {
        usedIds.add(q.id);
      }
    }

    let nextGenerated = 1;
    const allocateId = () => {
      while (usedIds.has(`q${nextGenerated}`)) {
        nextGenerated++;
      }
      const id = `q${nextGenerated}`;
      usedIds.add(id);
      nextGenerated++;
      return id;
    };

    // Assign missing IDs/default type without crashing on malformed entries
    quiz.questions = quiz.questions.map(q => {
      if (!isPlainObject(q)) return q;
      const hasId = q.id !== undefined && q.id !== null && q.id !== '';
      return {
        ...q,
        id: hasId ? q.id : allocateId(),
        type: q.type || 'multiple_choice'
      };
    });

    // Validate strictly
    const validation = validateQuiz(quiz);
    if (!validation.valid) {
      throw new Error(`Quiz inválido:\n${validation.errors.join('\n')}`);
    }

    // Normalize: trim metadata and drop unused flat-schema null fields per type
    return {
      title: quiz.title.trim(),
      description: typeof quiz.description === 'string' ? quiz.description.trim() : '',
      questions: quiz.questions.map(q => {
        const normalized = {
          id: q.id,
          type: q.type,
          question: q.question,
          explanation: typeof q.explanation === 'string' ? q.explanation : '',
          points: typeof q.points === 'number' && Number.isFinite(q.points) && q.points > 0 ? q.points : 1
        };

        if (q.type === 'multiple_choice' || q.type === 'multiple_select') {
          normalized.options = q.options.slice();
          normalized.correct = q.type === 'multiple_select' ? q.correct.slice() : q.correct;
        } else if (q.type === 'open_ended') {
          normalized.expected_keywords = q.expected_keywords.slice();
        }

        return normalized;
      })
    };
  }

  static loadFromFile(file) {
    return parseQuizFile(file).then(rawQuiz => this.parse(rawQuiz));
  }

  static async loadFromUrl(url) {
    const resolved = new URL(url, window.location.href);
    if (!['http:', 'https:'].includes(resolved.protocol) || resolved.origin !== window.location.origin) {
      throw new Error('URL de quiz no permitida: solo se admiten recursos del mismo origen');
    }

    const response = await fetch(resolved.href, { credentials: 'same-origin' });
    if (!response.ok) throw new Error(`Error cargando quiz: ${response.status}`);
    const rawQuiz = await response.json();
    return this.parse(rawQuiz);
  }
}