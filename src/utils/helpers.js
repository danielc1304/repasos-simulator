/**
 * Utility functions for Repasos Simulator
 */

export const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
export const MAX_QUIZ_FILE_BYTES = 10 * 1024 * 1024; // 10 MB

const MAX_TOASTS = 4;

const TOAST_ICONS = {
  success: '<svg class="toast-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="m6.5 10.2 2.3 2.3 4.7-5"/></svg>',
  error: '<svg class="toast-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="m7.2 7.2 5.6 5.6M12.8 7.2l-5.6 5.6"/></svg>',
  warning: '<svg class="toast-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 2.5 18 17H2L10 2.5Z"/><path d="M10 8v4M10 14.5h.01"/></svg>',
  info: '<svg class="toast-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10" cy="10" r="8"/><path d="M10 9.5v4.5M10 6.5h.01"/></svg>'
};

/**
 * Generates a unique ID
 */
export function generateId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 11)}`;
}

/**
 * Deep clones an object
 */
export function deepClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

/**
 * Check if a value is a plain non-null, non-array object
 */
export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Create a null-prototype dictionary copying only safe own properties
 */
export function createSafeMap(entriesObj = null) {
  const map = Object.create(null);
  if (isPlainObject(entriesObj)) {
    for (const key of Object.keys(entriesObj)) {
      if (!FORBIDDEN_KEYS.has(key)) {
        map[key] = entriesObj[key];
      }
    }
  }
  return map;
}

/**
 * Safely read an own property without walking the prototype chain
 */
export function getOwn(obj, key) {
  if (!obj || typeof obj !== 'object') return undefined;
  return Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
}

/**
 * Single source of truth determining whether a question has a valid answer
 */
export function isQuestionAnswered(question, answer) {
  if (!question || answer === undefined || answer === null) return false;
  switch (question.type) {
    case 'multiple_choice':
      return Number.isInteger(answer) && answer >= 0;
    case 'multiple_select':
      return Array.isArray(answer) && answer.length > 0;
    case 'open_ended':
      return typeof answer === 'string' && answer.trim().length > 0;
    default:
      return false;
  }
}

/**
 * Escape HTML special characters for safe interpolation in text nodes and quoted attributes
 */
export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Debounce function
 */
export function debounce(fn, delay) {
  let timeoutId;
  return (...args) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => fn(...args), delay);
  };
}

/**
 * Format time in seconds to MM:SS
 */
export function formatTime(seconds) {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Shuffle array (Fisher-Yates)
 */
export function shuffleArray(array) {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

/**
 * Shuffle question options while preserving correct answer indices
 * Returns { options, correct }
 */
export function shuffleQuestionOptions(question) {
  if (!question.options || question.options.length < 2) {
    return { options: question.options, correct: question.correct };
  }

  const indices = question.options.map((_, i) => i);
  const shuffledIndices = shuffleArray([...indices]);

  // Map old index -> new index
  const indexMap = Object.create(null);
  shuffledIndices.forEach((oldIdx, newIdx) => {
    indexMap[oldIdx] = newIdx;
  });

  const shuffledOptions = shuffledIndices.map(oldIdx => question.options[oldIdx]);

  let newCorrect;
  if (question.type === 'multiple_choice') {
    newCorrect = indexMap[question.correct];
  } else if (question.type === 'multiple_select') {
    newCorrect = question.correct.map(oldIdx => indexMap[oldIdx]).sort((a, b) => a - b);
  } else {
    newCorrect = question.correct;
  }

  return { options: shuffledOptions, correct: newCorrect };
}

/**
 * Validate quiz schema
 */
export function validateQuiz(quiz) {
  const errors = [];

  if (!isPlainObject(quiz)) {
    return { valid: false, errors: ['Quiz must be a JSON object'] };
  }

  if (typeof quiz.title !== 'string' || quiz.title.trim().length === 0) {
    errors.push('Quiz must have a non-empty title (string)');
  }

  if (quiz.description !== undefined && quiz.description !== null && typeof quiz.description !== 'string') {
    errors.push('Quiz description must be a string');
  }

  if (!Array.isArray(quiz.questions) || quiz.questions.length === 0) {
    errors.push('Quiz must have at least one question');
  } else {
    const seenIds = new Set();

    quiz.questions.forEach((q, index) => {
      if (!isPlainObject(q)) {
        errors.push(`Question ${index + 1}: must be an object`);
        return;
      }

      const label = typeof q.id === 'string' && q.id.trim() ? q.id : String(index + 1);

      if (typeof q.id !== 'string' || q.id.trim().length === 0) {
        errors.push(`Question ${index + 1}: missing or invalid id (non-empty string required)`);
      } else if (FORBIDDEN_KEYS.has(q.id)) {
        errors.push(`Question ${index + 1}: reserved id "${q.id}" is not allowed`);
      } else if (seenIds.has(q.id)) {
        errors.push(`Question ${label}: duplicate id`);
      } else {
        seenIds.add(q.id);
      }

      if (!q.type || !['multiple_choice', 'multiple_select', 'open_ended'].includes(q.type)) {
        errors.push(`Question ${label}: invalid type (must be multiple_choice, multiple_select, or open_ended)`);
      }

      if (typeof q.question !== 'string' || q.question.trim().length === 0) {
        errors.push(`Question ${label}: missing or empty question text`);
      }

      if (q.explanation !== undefined && q.explanation !== null && typeof q.explanation !== 'string') {
        errors.push(`Question ${label}: explanation must be a string`);
      }

      if (q.points !== undefined && q.points !== null) {
        if (typeof q.points !== 'number' || !Number.isFinite(q.points) || q.points <= 0) {
          errors.push(`Question ${label}: points must be a positive finite number`);
        }
      }

      if (q.type === 'multiple_choice' || q.type === 'multiple_select') {
        if (!Array.isArray(q.options) || q.options.length < 2) {
          errors.push(`Question ${label}: ${q.type} needs at least 2 options`);
        } else {
          q.options.forEach((opt, optIdx) => {
            if (typeof opt !== 'string' || opt.trim().length === 0) {
              errors.push(`Question ${label}: option ${optIdx + 1} must be a non-empty string`);
            }
          });
        }
      }

      if (q.type === 'multiple_choice') {
        const optionCount = Array.isArray(q.options) ? q.options.length : 0;
        if (!Number.isInteger(q.correct) || q.correct < 0 || q.correct >= optionCount) {
          errors.push(`Question ${label}: correct must be a valid integer index`);
        }
      }

      if (q.type === 'multiple_select') {
        const optionCount = Array.isArray(q.options) ? q.options.length : 0;
        if (!Array.isArray(q.correct) || q.correct.length === 0) {
          errors.push(`Question ${label}: multiple_select needs correct array with at least one index`);
        } else {
          const seenCorrect = new Set();
          q.correct.forEach(idx => {
            if (!Number.isInteger(idx) || idx < 0 || idx >= optionCount) {
              errors.push(`Question ${label}: correct index ${idx} out of bounds or not an integer`);
            } else if (seenCorrect.has(idx)) {
              errors.push(`Question ${label}: duplicate correct index ${idx}`);
            } else {
              seenCorrect.add(idx);
            }
          });
        }
      }

      if (q.type === 'open_ended') {
        if (!Array.isArray(q.expected_keywords) || q.expected_keywords.length === 0) {
          errors.push(`Question ${label}: open_ended needs expected_keywords array`);
        } else {
          q.expected_keywords.forEach((kw, kwIdx) => {
            if (typeof kw !== 'string' || kw.trim().length === 0) {
              errors.push(`Question ${label}: expected_keywords[${kwIdx}] must be a non-empty string`);
            }
          });
        }
      }
    });
  }

  return { valid: errors.length === 0, errors };
}

function normalizeText(value) {
  return String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function tokenizeWords(normalizedText) {
  return normalizedText.match(/[\p{L}\p{N}]+/gu) || [];
}

function singleWordMatches(answerWords, answerWordSet, normKw) {
  if (answerWordSet.has(normKw)) return true;
  if (normKw.length < 4) return false;

  return answerWords.some(word => {
    if (word.length < 4) return false;
    if (!word.startsWith(normKw) && !normKw.startsWith(word)) return false;
    const ratio = Math.min(word.length, normKw.length) / Math.max(word.length, normKw.length);
    return ratio >= 0.7;
  });
}

/**
 * Accent-insensitive, Unicode-aware keyword matching for open-ended questions
 */
export function matchKeywords(answer, expectedKeywords) {
  if (!Array.isArray(expectedKeywords) || expectedKeywords.length === 0) {
    return { matched: [], missing: [] };
  }
  if (typeof answer !== 'string' || !answer.trim()) {
    return { matched: [], missing: [...expectedKeywords] };
  }

  const normalizedAnswer = normalizeText(answer);
  const answerWords = tokenizeWords(normalizedAnswer);
  const answerWordSet = new Set(answerWords);

  const matched = [];
  const missing = [];

  expectedKeywords.forEach(keyword => {
    if (typeof keyword !== 'string') {
      missing.push(keyword);
      return;
    }

    const normKw = normalizeText(keyword).trim();
    if (!normKw) {
      missing.push(keyword);
      return;
    }

    const kwTokens = tokenizeWords(normKw);
    const isMultiToken = /\s/.test(normKw) || kwTokens.length > 1 || /[^\p{L}\p{N}]/u.test(normKw);

    let found = false;
    if (isMultiToken) {
      if (normalizedAnswer.includes(normKw)) {
        found = true;
      } else if (kwTokens.length > 0) {
        found = kwTokens.every(token => singleWordMatches(answerWords, answerWordSet, token));
      }
    } else if (kwTokens.length === 1) {
      found = singleWordMatches(answerWords, answerWordSet, kwTokens[0]);
    }

    if (found) matched.push(keyword);
    else missing.push(keyword);
  });

  return { matched, missing };
}

/**
 * Calculate score percentage
 */
export function calculateScore(correct, total) {
  if (total === 0) return 0;
  return Math.round((correct / total) * 100);
}

/**
 * LocalStorage helpers
 */
export const storage = {
  get(key, defaultValue = null) {
    try {
      const item = localStorage.getItem(key);
      return item ? JSON.parse(item) : defaultValue;
    } catch {
      return defaultValue;
    }
  },

  set(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      return true;
    } catch {
      return false;
    }
  },

  remove(key) {
    try {
      localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  }
};

/**
 * Dismiss a toast smoothly, or immediately when no animations are running
 */
function dismissToast(toast) {
  if (!toast || toast.dataset.dismissing === 'true') return;
  toast.dataset.dismissing = 'true';

  if (toast._autoCloseTimer) {
    clearTimeout(toast._autoCloseTimer);
    toast._autoCloseTimer = null;
  }

  toast.classList.add('is-leaving');
  const animations = typeof toast.getAnimations === 'function' ? toast.getAnimations() : [];
  if (animations.length === 0) {
    toast.remove();
    return;
  }

  let removed = false;
  const finish = () => {
    if (removed) return;
    removed = true;
    toast.remove();
  };

  toast.addEventListener('animationend', finish, { once: true });
  setTimeout(finish, 300);
}

/**
 * Create a toast notification element
 */
export function createToast(message, type = 'info', duration = 3500) {
  const safeType = Object.prototype.hasOwnProperty.call(TOAST_ICONS, type) ? type : 'info';
  const container = getOrCreateToastContainer();

  // Keep active toasts bounded so rapid actions never flood the viewport
  const activeToasts = Array.from(container.querySelectorAll('.toast:not([data-dismissing="true"])'));
  if (activeToasts.length >= MAX_TOASTS) {
    dismissToast(activeToasts[0]);
  }

  const toast = document.createElement('div');
  toast.className = `toast ${safeType}`;
  if (safeType === 'error') {
    toast.setAttribute('role', 'alert');
    toast.setAttribute('aria-live', 'assertive');
  } else {
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
  }

  const iconWrapper = document.createElement('span');
  iconWrapper.className = 'toast-icon-wrap';
  iconWrapper.innerHTML = TOAST_ICONS[safeType];
  toast.appendChild(iconWrapper);

  const span = document.createElement('span');
  span.className = 'toast-message';
  span.textContent = message; // textContent: never inject HTML from quiz data
  toast.appendChild(span);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'btn btn-ghost btn-icon toast-close';
  closeBtn.setAttribute('aria-label', 'Cerrar notificación');
  closeBtn.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8"/></svg>';
  closeBtn.addEventListener('click', () => dismissToast(toast));
  toast.appendChild(closeBtn);

  toast.dismiss = () => dismissToast(toast);

  container.appendChild(toast);

  if (duration > 0) {
    toast._autoCloseTimer = setTimeout(() => dismissToast(toast), duration);
  }

  return toast;
}

function getOrCreateToastContainer() {
  let container = document.querySelector('.toast-container');
  if (!container) {
    container = document.createElement('div');
    container.className = 'toast-container';
    container.setAttribute('role', 'region');
    container.setAttribute('aria-label', 'Notificaciones');
    document.body.appendChild(container);
  }
  return container;
}

/**
 * Parse file as JSON with size limit protection
 */
export function parseQuizFile(file) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('No se seleccionó ningún archivo'));
      return;
    }

    if (file.size > MAX_QUIZ_FILE_BYTES) {
      const maxMb = Math.round(MAX_QUIZ_FILE_BYTES / (1024 * 1024));
      reject(new Error(`El archivo supera el tamaño máximo permitido (${maxMb} MB)`));
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const content = e.target.result;
        const quiz = JSON.parse(content);
        resolve(quiz);
      } catch (err) {
        reject(new Error('Archivo JSON inválido: ' + err.message));
      }
    };
    reader.onerror = () => reject(new Error('Error al leer el archivo'));
    reader.readAsText(file);
  });
}