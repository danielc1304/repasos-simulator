/**
 * Results View Component - Shows quiz results with animated gauge, filters, and detailed review
 */
import { ScoringService } from '../services/ScoringService.js';
import { QuestionCard } from './QuestionCard.js';
import { escapeHtml } from '../utils/helpers.js';

const TYPE_LABELS = {
  multiple_choice: 'Opción única',
  multiple_select: 'Múltiple selección',
  open_ended: 'Respuesta abierta'
};

const STATUS_META = {
  correct: { icon: '✓', label: 'Correcta' },
  incorrect: { icon: '✗', label: 'Incorrecta' },
  skipped: { icon: '⊘', label: 'Sin responder' }
};

const RING_RADIUS = 62;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

export class ResultsView {
  constructor(quiz, answers, onRestart, onLoadNew, scoredResult = null) {
    this.quiz = quiz;
    this.answers = answers;
    this.onRestart = onRestart;
    this.onLoadNew = onLoadNew;
    this.scoredResult = scoredResult || ScoringService.scoreQuiz(quiz, answers);
    this.activeFilter = 'all';
    this.reviewEntries = [];
    this.element = null;
    this._scoreRaf = null;
  }

  getTypeLabel(type) {
    return Object.prototype.hasOwnProperty.call(TYPE_LABELS, type) ? TYPE_LABELS[type] : String(type || '');
  }

  render() {
    const { correctCount, incorrectCount, skippedCount, percentage, passed, totalPoints, earnedPoints } = this.scoredResult;
    const statusClass = passed ? 'passed' : 'failed';
    const statusLabel = passed ? 'Aprobado · mínimo 70%' : 'No aprobado · mínimo 70%';
    const descHtml = this.quiz.description
      ? `<p class="results-desc">${escapeHtml(this.quiz.description)}</p>`
      : '';

    this.element = document.createElement('section');
    this.element.className = 'card results-card';
    this.element.innerHTML = `
      <div class="results-header">
        <h1 class="results-title">${escapeHtml(this.quiz.title)}</h1>
        ${descHtml}
        <div class="score-gauge ${statusClass}" role="img" aria-label="Puntuación: ${percentage}%">
          <svg class="score-ring" viewBox="0 0 148 148" aria-hidden="true">
            <circle class="score-ring-track" cx="74" cy="74" r="${RING_RADIUS}"></circle>
            <circle class="score-ring-progress" cx="74" cy="74" r="${RING_RADIUS}"></circle>
          </svg>
          <div class="score-gauge-value" aria-hidden="true">
            <span class="score-number" id="scoreCounter">0%</span>
            <span class="score-sublabel">Resultado</span>
          </div>
        </div>
        <div class="results-status-badge ${statusClass}">
          <span aria-hidden="true">${passed ? '✓' : '✗'}</span>
          <span>${statusLabel}</span>
        </div>
      </div>

      <div class="results-summary">
        <div class="summary-item summary-correct">
          <div class="summary-value">${correctCount}</div>
          <div class="summary-label">Correctas</div>
        </div>
        <div class="summary-item summary-incorrect">
          <div class="summary-value">${incorrectCount}</div>
          <div class="summary-label">Incorrectas</div>
        </div>
        <div class="summary-item summary-skipped">
          <div class="summary-value">${skippedCount}</div>
          <div class="summary-label">Sin responder</div>
        </div>
        <div class="summary-item">
          <div class="summary-value">${earnedPoints}/${totalPoints}</div>
          <div class="summary-label">Puntos</div>
        </div>
      </div>

      <div class="results-actions">
        <button class="btn btn-primary" id="btnRestart" type="button">Reintentar este quiz</button>
        <button class="btn btn-secondary" id="btnNewQuiz" type="button">Cargar otro quiz</button>
      </div>

      <hr class="results-divider">

      <div class="review-toolbar">
        <h2 class="section-heading">Revisión detallada</h2>
        <div class="review-filters" role="group" aria-label="Filtrar preguntas por resultado"></div>
      </div>

      <div id="questionsReview" class="questions-review-list"></div>
    `;

    this.renderFilters();
    this.renderReviewList();
    this.bindEvents();
    this.animateScoreGauge(percentage);
    return this.element;
  }

  renderFilters() {
    const container = this.element.querySelector('.review-filters');
    if (!container) return;

    const { results, correctCount, incorrectCount, skippedCount } = this.scoredResult;
    const filters = [
      { id: 'all', label: `Todas (${results.length})` },
      { id: 'incorrect', label: `Incorrectas (${incorrectCount})` },
      { id: 'correct', label: `Correctas (${correctCount})` },
      { id: 'skipped', label: `Sin responder (${skippedCount})` }
    ];

    container.innerHTML = '';
    for (const filter of filters) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'filter-btn';
      btn.dataset.filter = filter.id;
      btn.setAttribute('aria-pressed', String(this.activeFilter === filter.id));
      btn.textContent = filter.label;
      btn.addEventListener('click', () => this.applyFilter(filter.id));
      container.appendChild(btn);
    }
  }

  renderReviewList() {
    const container = this.element.querySelector('#questionsReview');
    if (!container) return;

    container.innerHTML = '';
    this.reviewEntries = [];

    const questionMap = new Map(this.quiz.questions.map(q => [q.id, q]));

    this.scoredResult.results.forEach((result, index) => {
      const question = questionMap.get(result.questionId);
      if (!question) return;

      const status = result.correct ? 'correct' : (result.skipped ? 'skipped' : 'incorrect');
      const statusInfo = STATUS_META[status];
      const earnedPts = result.points || 0;
      const maxPts = question.points || 1;

      const article = document.createElement('article');
      article.className = 'question-review';
      article.dataset.questionId = question.id;
      article.dataset.status = status;

      const header = document.createElement('div');
      header.className = 'question-review-header';

      const statusBadge = document.createElement('div');
      statusBadge.className = `review-status ${status}`;
      statusBadge.setAttribute('role', 'img');
      statusBadge.setAttribute('aria-label', statusInfo.label);
      statusBadge.textContent = statusInfo.icon;

      const titleWrap = document.createElement('div');
      titleWrap.className = 'question-review-title-wrap';

      const heading = document.createElement('h3');
      heading.className = 'question-review-title';
      heading.textContent = `${index + 1}. ${question.question}`;

      const meta = document.createElement('div');
      meta.className = 'question-review-meta';

      const typeBadge = document.createElement('span');
      typeBadge.className = 'review-type-badge';
      typeBadge.textContent = this.getTypeLabel(question.type);

      const pointsSpan = document.createElement('span');
      pointsSpan.textContent = `${earnedPts}/${maxPts} ${maxPts === 1 ? 'pt' : 'pts'}`;

      meta.appendChild(typeBadge);
      meta.appendChild(pointsSpan);
      titleWrap.appendChild(heading);
      titleWrap.appendChild(meta);
      header.appendChild(statusBadge);
      header.appendChild(titleWrap);
      article.appendChild(header);

      // Append DOM directly (no outerHTML serialization, no duplicate header)
      const questionCard = new QuestionCard(
        { ...question, _index: index + 1 },
        result.details.userAnswer,
        () => {},
        { showFeedback: true, isReview: true, hideHeader: true }
      );
      article.appendChild(questionCard.render());

      container.appendChild(article);
      this.reviewEntries.push({ element: article, status, card: questionCard });
    });

    const emptyState = document.createElement('p');
    emptyState.className = 'review-empty-state hidden';
    emptyState.id = 'reviewEmptyState';
    emptyState.textContent = 'No hay preguntas en esta categoría.';
    container.appendChild(emptyState);
  }

  applyFilter(filterId) {
    this.activeFilter = filterId;

    this.element.querySelectorAll('.filter-btn').forEach(btn => {
      btn.setAttribute('aria-pressed', String(btn.dataset.filter === filterId));
    });

    let visibleCount = 0;
    for (const entry of this.reviewEntries) {
      const visible = filterId === 'all' || entry.status === filterId;
      entry.element.classList.toggle('hidden', !visible);
      if (visible) visibleCount++;
    }

    const emptyState = this.element.querySelector('#reviewEmptyState');
    if (emptyState) {
      emptyState.classList.toggle('hidden', visibleCount > 0);
    }
  }

  animateScoreGauge(targetPercent) {
    const clamped = Math.max(0, Math.min(100, targetPercent));
    const progressEl = this.element.querySelector('.score-ring-progress');
    const counterEl = this.element.querySelector('#scoreCounter');
    const targetOffset = RING_CIRCUMFERENCE * (1 - clamped / 100);

    if (progressEl) {
      progressEl.style.strokeDasharray = String(RING_CIRCUMFERENCE);
    }

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reducedMotion) {
      if (progressEl) progressEl.style.strokeDashoffset = String(targetOffset);
      if (counterEl) counterEl.textContent = `${clamped}%`;
      return;
    }

    if (progressEl) {
      progressEl.style.strokeDashoffset = String(RING_CIRCUMFERENCE);
      requestAnimationFrame(() => {
        progressEl.style.strokeDashoffset = String(targetOffset);
      });
    }

    if (counterEl) {
      const duration = 680;
      const start = performance.now();
      const tick = (now) => {
        const elapsed = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - elapsed, 3);
        counterEl.textContent = `${Math.round(clamped * eased)}%`;
        if (elapsed < 1) {
          this._scoreRaf = requestAnimationFrame(tick);
        } else {
          this._scoreRaf = null;
        }
      };
      this._scoreRaf = requestAnimationFrame(tick);
    }
  }

  bindEvents() {
    this.element.querySelector('#btnRestart')?.addEventListener('click', () => {
      this.onRestart();
    });

    this.element.querySelector('#btnNewQuiz')?.addEventListener('click', () => {
      this.onLoadNew();
    });
  }

  destroy() {
    if (this._scoreRaf !== null) {
      cancelAnimationFrame(this._scoreRaf);
      this._scoreRaf = null;
    }
    for (const entry of this.reviewEntries) {
      entry.card.destroy();
    }
    this.reviewEntries = [];
    this.element?.remove();
    this.element = null;
  }
}