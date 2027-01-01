/**
 * Question Card Component - Renders a single question with appropriate input and feedback
 */
import { matchKeywords, escapeHtml, isQuestionAnswered } from '../utils/helpers.js';

const TYPE_LABELS = {
  multiple_choice: 'Opción única',
  multiple_select: 'Múltiple selección',
  open_ended: 'Respuesta abierta'
};

export class QuestionCard {
  constructor(question, userAnswer, onAnswerChange, options = {}) {
    this.question = question;
    this.userAnswer = userAnswer;
    this.onAnswerChange = onAnswerChange;
    this.showFeedback = Boolean(options.showFeedback);
    this.isReview = Boolean(options.isReview);
    this.hideHeader = Boolean(options.hideHeader);
    this.direction = options.direction || 'fade';
    this.isChecked = Boolean(options.isChecked);
    this.onCheck = options.onCheck || null;
    this.element = null;
    this._containerBound = false;
    this._textareaFlush = null;
  }

  shouldShowFeedback() {
    if (this.isReview) return true;
    if (!this.showFeedback) return false;
    if (this.question.type === 'multiple_choice') {
      return Number.isInteger(this.userAnswer);
    }
    // For multiple_select and open_ended, avoid spoiling answers before the user checks
    return this.isChecked;
  }

  canShowCheckButton() {
    if (this.isReview || !this.showFeedback) return false;
    if (this.question.type === 'multiple_choice') return false;
    return !this.isChecked;
  }

  getTypeLabel(type) {
    return Object.prototype.hasOwnProperty.call(TYPE_LABELS, type) ? TYPE_LABELS[type] : String(type || '');
  }

  render() {
    this.element = document.createElement('article');
    const classes = ['question-card'];
    if (this.isReview) {
      classes.push('question-card-review');
    } else {
      classes.push('card');
      if (this.direction === 'forward') classes.push('enter-forward');
      else if (this.direction === 'backward') classes.push('enter-backward');
      else classes.push('enter-fade');
    }
    this.element.className = classes.join(' ');
    this.element.dataset.questionId = this.question.id;

    this.renderInner();
    this.bindEvents();
    return this.element;
  }

  renderInner() {
    const showFb = this.shouldShowFeedback();
    const header = this.hideHeader ? '' : this.renderHeader();
    const content = this.renderContent(showFb);
    const checkBtn = this.renderCheckButton();
    const feedback = showFb ? this.renderFeedback() : '';

    this.element.innerHTML = `${header}${content}${checkBtn}${feedback}`;
  }

  renderHeader() {
    const points = this.question.points || 1;
    const pointsLabel = points === 1 ? '1 pt' : `${points} pts`;

    return `
      <div class="question-header">
        <div class="question-number" aria-hidden="true">${escapeHtml(this.question._index || '')}</div>
        <div class="question-header-body">
          <p class="question-text">${escapeHtml(this.question.question)}</p>
          <div class="question-badges">
            <span class="question-type-badge">${escapeHtml(this.getTypeLabel(this.question.type))}</span>
            <span class="question-points-badge">${escapeHtml(pointsLabel)}</span>
          </div>
        </div>
      </div>
    `;
  }

  renderContent(showFb) {
    switch (this.question.type) {
      case 'multiple_choice':
        return this.renderOptions('multiple_choice', showFb);
      case 'multiple_select':
        return this.renderOptions('multiple_select', showFb);
      case 'open_ended':
        return this.renderOpenEnded(showFb);
      default:
        return '<p class="unsupported-type">Tipo de pregunta no soportado</p>';
    }
  }

  isOptionSelected(type, index) {
    if (type === 'multiple_choice') {
      return this.userAnswer === index;
    }
    return Array.isArray(this.userAnswer) && this.userAnswer.includes(index);
  }

  renderOptions(type, showFb) {
    const isSingle = type === 'multiple_choice';
    const role = isSingle ? 'radiogroup' : 'group';
    const itemRole = isSingle ? 'radio' : 'checkbox';
    const groupLabel = isSingle ? 'Opciones de respuesta' : 'Opciones de respuesta (selección múltiple)';
    const indicatorClass = isSingle ? 'option-radio' : 'option-checkbox';

    return `
      <div class="options-list" role="${role}" aria-label="${groupLabel}">
        ${this.question.options.map((option, index) => {
          const selected = this.isOptionSelected(type, index);
          const classes = ['option-item', this.getOptionClass(type, index, showFb)];
          if (this.isReview) classes.push('is-review');
          const keyHint = !this.isReview && index < 9
            ? `<kbd class="option-key" aria-hidden="true">${index + 1}</kbd>`
            : '';

          const inner = `
            <span class="${indicatorClass}" aria-hidden="true"></span>
            <span class="option-text">${escapeHtml(option)}</span>
            ${this.renderOptionFeedback(type, index, showFb)}
            ${keyHint}
          `;

          if (this.isReview) {
            return `
              <div class="${classes.filter(Boolean).join(' ')}" data-index="${index}">
                ${inner}
              </div>
            `;
          }

          return `
            <button
              type="button"
              class="${classes.filter(Boolean).join(' ')}"
              data-index="${index}"
              role="${itemRole}"
              aria-checked="${selected}"
            >${inner}</button>
          `;
        }).join('')}
      </div>
    `;
  }

  renderOpenEnded(showFb) {
    const value = typeof this.userAnswer === 'string' ? this.userAnswer : '';
    const labelText = this.isReview ? 'Tu respuesta:' : 'Escribe tu respuesta:';
    const fieldId = `answer-${escapeHtml(this.question.id)}`;

    return `
      <div class="form-group">
        <label class="form-label" for="${fieldId}">${labelText}</label>
        <textarea
          class="textarea open-ended-textarea"
          id="${fieldId}"
          placeholder="Escribe tu respuesta aquí..."
          ${this.isReview ? 'readonly' : ''}
        >${escapeHtml(value)}</textarea>
        ${showFb ? this.renderKeywordsFeedback() : ''}
      </div>
    `;
  }

  renderCheckButton() {
    if (!this.canShowCheckButton()) return '';
    const answered = isQuestionAnswered(this.question, this.userAnswer);
    return `
      <div class="check-answer-row">
        <button type="button" class="btn btn-secondary btn-sm btn-check-answer" ${answered ? '' : 'disabled'}>
          Comprobar respuesta
        </button>
      </div>
    `;
  }

  getOptionClass(type, index, showFb) {
    const selected = this.isOptionSelected(type, index);
    const classes = [];
    if (selected) classes.push('selected');

    if (showFb) {
      if (type === 'multiple_choice') {
        if (index === this.question.correct) classes.push('correct');
        else if (selected) classes.push('incorrect');
      } else {
        const isCorrect = this.question.correct.includes(index);
        if (isCorrect) classes.push('correct');
        else if (selected) classes.push('incorrect');
      }
    }

    return classes.join(' ');
  }

  renderOptionFeedback(type, index, showFb) {
    if (!showFb) return '';

    const selected = this.isOptionSelected(type, index);
    if (type === 'multiple_choice') {
      if (index === this.question.correct) {
        return '<span class="option-feedback correct">✓ Correcta</span>';
      }
      if (selected) {
        return '<span class="option-feedback incorrect">✗ Incorrecta</span>';
      }
      return '';
    }

    const isCorrect = this.question.correct.includes(index);
    if (isCorrect && selected) return '<span class="option-feedback correct">✓ Correcta</span>';
    if (!isCorrect && selected) return '<span class="option-feedback incorrect">✗ Incorrecta</span>';
    if (isCorrect && !selected) return '<span class="option-feedback correct">✓ Faltó marcar</span>';
    return '';
  }

  renderKeywordsFeedback() {
    if (this.question.type !== 'open_ended') return '';

    const { matched, missing } = matchKeywords(this.userAnswer || '', this.question.expected_keywords);
    if (matched.length === 0 && missing.length === 0) return '';

    return `
      <div class="explanation-box keywords-box">
        <div class="explanation-title">Palabras clave detectadas (${matched.length}/${matched.length + missing.length})</div>
        <div class="keywords-list">
          ${matched.map(k => `<span class="keyword-tag found">${escapeHtml(k)} ✓</span>`).join('')}
          ${missing.map(k => `<span class="keyword-tag missing">${escapeHtml(k)} ✗</span>`).join('')}
        </div>
      </div>
    `;
  }

  renderFeedback() {
    if (!this.question.explanation) return '';

    return `
      <div class="explanation-box">
        <div class="explanation-title">Explicación</div>
        <div class="explanation-content">${escapeHtml(this.question.explanation)}</div>
      </div>
    `;
  }

  bindEvents() {
    if (this.isReview) return;

    const container = this.element;

    // Delegated click listener survives partial/in-place updates
    if (!this._containerBound) {
      this._containerBound = true;

      container.addEventListener('click', (e) => {
        const checkBtn = e.target.closest('.btn-check-answer');
        if (checkBtn) {
          this.flushPendingAnswer();
          if (this.onCheck) this.onCheck(this.question.id);
          return;
        }

        const optionItem = e.target.closest('.option-item');
        if (!optionItem || optionItem.classList.contains('is-review')) return;

        const index = parseInt(optionItem.dataset.index, 10);
        if (Number.isNaN(index)) return;

        if (this.question.type === 'multiple_choice') {
          this.onAnswerChange(this.question.id, index);
        } else if (this.question.type === 'multiple_select') {
          const current = Array.isArray(this.userAnswer) ? [...this.userAnswer] : [];
          const newAnswer = current.includes(index)
            ? current.filter(i => i !== index)
            : [...current, index];
          this.onAnswerChange(this.question.id, newAnswer);
        }
      });
    }

    this.bindTextarea();
  }

  bindTextarea() {
    this._textareaFlush = null;
    if (this.question.type !== 'open_ended') return;

    const textarea = this.element?.querySelector('.open-ended-textarea');
    if (!textarea) return;

    const commit = () => {
      this.onAnswerChange(this.question.id, textarea.value);
    };

    const debounced = debounce(commit, 300);
    this._textareaFlush = debounced;
    textarea.addEventListener('input', () => {
      debounced();
      const checkBtn = this.element?.querySelector('.btn-check-answer');
      if (checkBtn) {
        checkBtn.disabled = textarea.value.trim().length === 0;
      }
    });
    textarea.addEventListener('blur', () => debounced.flush());
  }

  flushPendingAnswer() {
    this._textareaFlush?.flush?.();
  }

  update(question, userAnswer, options = {}) {
    const questionChanged = question.id !== this.question.id;
    const prevShowFeedback = this.shouldShowFeedback();

    this.question = question;
    this.userAnswer = userAnswer;
    if (options.showFeedback !== undefined) this.showFeedback = Boolean(options.showFeedback);
    if (options.isReview !== undefined) this.isReview = Boolean(options.isReview);
    if (options.hideHeader !== undefined) this.hideHeader = Boolean(options.hideHeader);
    if (options.isChecked !== undefined) this.isChecked = Boolean(options.isChecked);

    if (!this.element) return;

    const nextShowFeedback = this.shouldShowFeedback();

    // Open-ended in interactive mode: keep textarea DOM intact so caret & focus are never lost
    if (!questionChanged && this.question.type === 'open_ended' && !this.isReview) {
      const checkBtn = this.element.querySelector('.btn-check-answer');
      if (checkBtn) {
        checkBtn.disabled = !isQuestionAnswered(this.question, this.userAnswer);
      }

      if (nextShowFeedback && !prevShowFeedback) {
        this.element.querySelector('.check-answer-row')?.remove();
        const formGroup = this.element.querySelector('.form-group');
        if (formGroup && !formGroup.querySelector('.keywords-box')) {
          const kwHtml = this.renderKeywordsFeedback();
          if (kwHtml) formGroup.insertAdjacentHTML('beforeend', kwHtml);
        }
        if (!this.element.querySelector('.explanation-box:not(.keywords-box)')) {
          const fbHtml = this.renderFeedback();
          if (fbHtml) this.element.insertAdjacentHTML('beforeend', fbHtml);
        }
      }
      return;
    }

    // Choice questions on the same question: patch in place to keep focus and play animations smoothly
    if (!questionChanged && (this.question.type === 'multiple_choice' || this.question.type === 'multiple_select') && !this.isReview) {
      const items = this.element.querySelectorAll('.option-item');
      items.forEach((item) => {
        const index = parseInt(item.dataset.index, 10);
        if (Number.isNaN(index)) return;

        const selected = this.isOptionSelected(this.question.type, index);
        const stateClasses = this.getOptionClass(this.question.type, index, nextShowFeedback).split(' ').filter(Boolean);

        item.classList.remove('selected', 'correct', 'incorrect');
        stateClasses.forEach(c => item.classList.add(c));
        item.setAttribute('aria-checked', String(selected));

        const existingFb = item.querySelector('.option-feedback');
        if (existingFb) existingFb.remove();
        const fbHtml = this.renderOptionFeedback(this.question.type, index, nextShowFeedback);
        if (fbHtml) {
          const keyEl = item.querySelector('.option-key');
          if (keyEl) keyEl.insertAdjacentHTML('beforebegin', fbHtml);
          else item.insertAdjacentHTML('beforeend', fbHtml);
        }
      });

      const existingCheck = this.element.querySelector('.check-answer-row');
      if (this.canShowCheckButton()) {
        if (existingCheck) {
          const btn = existingCheck.querySelector('.btn-check-answer');
          if (btn) btn.disabled = !isQuestionAnswered(this.question, this.userAnswer);
        } else {
          const optionsList = this.element.querySelector('.options-list');
          const checkHtml = this.renderCheckButton();
          if (optionsList && checkHtml) optionsList.insertAdjacentHTML('afterend', checkHtml);
        }
      } else if (existingCheck) {
        existingCheck.remove();
      }

      const existingExplanation = this.element.querySelector('.explanation-box');
      if (nextShowFeedback && !existingExplanation) {
        const fbHtml = this.renderFeedback();
        if (fbHtml) this.element.insertAdjacentHTML('beforeend', fbHtml);
      } else if (!nextShowFeedback && existingExplanation) {
        existingExplanation.remove();
      }
      return;
    }

    // Fallback: full re-render when question changed
    this.element.dataset.questionId = this.question.id;
    this.renderInner();
    this.bindTextarea();
  }

  destroy() {
    this._textareaFlush?.cancel?.();
    this.element?.remove();
    this.element = null;
  }
}

// Simple debounce with flush() and cancel() helpers
function debounce(fn, delay) {
  let timeoutId = null;
  const debounced = (...args) => {
    if (timeoutId) clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
      timeoutId = null;
      fn(...args);
    }, delay);
  };
  debounced.flush = () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
      fn();
    }
  };
  debounced.cancel = () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
  };
  return debounced;
}