/**
 * Progress Bar Component - Shows quiz progress
 */
export class ProgressBar {
  constructor(totalQuestions, currentIndex, answeredCount) {
    this.totalQuestions = totalQuestions;
    this.currentIndex = currentIndex;
    this.answeredCount = answeredCount;
    this.element = null;
  }

  getPercent() {
    if (this.totalQuestions <= 0) return 0;
    return Math.round(((this.currentIndex + 1) / this.totalQuestions) * 100);
  }

  render() {
    this.element = document.createElement('div');
    this.element.className = 'panel progress-panel';
    this.element.innerHTML = `
      <div class="progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-label="Progreso del quiz">
        <div class="progress-fill"></div>
      </div>
      <div class="progress-stats">
        <span class="progress-position"></span>
        <span class="progress-stats-right">
          <span class="progress-answered"></span>
          <span class="progress-percent"></span>
        </span>
      </div>
    `;
    this.update(this.totalQuestions, this.currentIndex, this.answeredCount);
    return this.element;
  }

  update(totalQuestions, currentIndex, answeredCount) {
    this.totalQuestions = totalQuestions;
    this.currentIndex = currentIndex;
    this.answeredCount = answeredCount;

    if (!this.element) return;

    const progressPercent = this.getPercent();
    const fill = this.element.querySelector('.progress-fill');
    const bar = this.element.querySelector('.progress-bar');
    const positionEl = this.element.querySelector('.progress-position');
    const answeredEl = this.element.querySelector('.progress-answered');
    const percentEl = this.element.querySelector('.progress-percent');

    if (fill) fill.style.width = `${progressPercent}%`;
    if (positionEl) positionEl.textContent = `Pregunta ${this.currentIndex + 1} de ${this.totalQuestions}`;
    if (answeredEl) answeredEl.textContent = `${this.answeredCount}/${this.totalQuestions} respondidas`;
    if (percentEl) percentEl.textContent = `${progressPercent}%`;
    if (bar) {
      bar.setAttribute('aria-valuenow', String(progressPercent));
      bar.setAttribute('aria-valuetext', `Pregunta ${this.currentIndex + 1} de ${this.totalQuestions} (${progressPercent}%)`);
    }
  }

  destroy() {
    this.element?.remove();
    this.element = null;
  }
}