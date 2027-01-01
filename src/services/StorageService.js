/**
 * Storage Service - Handles localStorage persistence
 */
import { storage, createSafeMap, isPlainObject } from '../utils/helpers.js';

const STORAGE_KEYS = {
  CURRENT_QUIZ: 'repasos_current_quiz',
  QUIZ_PROGRESS: 'repasos_quiz_progress',
  QUIZ_ANSWERS: 'repasos_quiz_answers',
  QUIZ_HISTORY: 'repasos_quiz_history',
  SETTINGS: 'repasos_settings'
};

export class StorageService {
  static saveQuiz(quiz) {
    return storage.set(STORAGE_KEYS.CURRENT_QUIZ, quiz);
  }

  static loadQuiz() {
    return storage.get(STORAGE_KEYS.CURRENT_QUIZ);
  }

  static clearQuiz() {
    storage.remove(STORAGE_KEYS.CURRENT_QUIZ);
    this.clearProgress();
  }

  static clearProgress() {
    storage.remove(STORAGE_KEYS.QUIZ_PROGRESS);
    storage.remove(STORAGE_KEYS.QUIZ_ANSWERS);
  }

  static saveProgress(currentQuestionIndex, totalQuestions) {
    return storage.set(STORAGE_KEYS.QUIZ_PROGRESS, {
      currentQuestionIndex,
      totalQuestions,
      timestamp: Date.now()
    });
  }

  static loadProgress() {
    const progress = storage.get(STORAGE_KEYS.QUIZ_PROGRESS);
    return isPlainObject(progress) ? progress : null;
  }

  static saveAnswers(answers) {
    return storage.set(STORAGE_KEYS.QUIZ_ANSWERS, answers);
  }

  static loadAnswers() {
    return createSafeMap(storage.get(STORAGE_KEYS.QUIZ_ANSWERS, null));
  }

  static saveResult(result) {
    const loaded = storage.get(STORAGE_KEYS.QUIZ_HISTORY, []);
    const history = Array.isArray(loaded) ? loaded : [];
    history.unshift({ ...result, timestamp: Date.now() });
    // Keep only last 50 results
    return storage.set(STORAGE_KEYS.QUIZ_HISTORY, history.slice(0, 50));
  }

  static loadHistory() {
    const history = storage.get(STORAGE_KEYS.QUIZ_HISTORY, []);
    return Array.isArray(history) ? history : [];
  }

  static saveSettings(settings) {
    const current = this.loadSettings();
    return storage.set(STORAGE_KEYS.SETTINGS, { ...current, ...settings });
  }

  static loadSettings() {
    const raw = storage.get(STORAGE_KEYS.SETTINGS, {});
    const saved = isPlainObject(raw) ? raw : {};
    const mode = saved.mode === 'study' ? 'study' : 'evaluation';

    return {
      shuffleQuestions: saved.shuffleQuestions === true,
      shuffleOptions: saved.shuffleOptions === true,
      showExplanationImmediately: mode === 'study',
      mode
    };
  }
}