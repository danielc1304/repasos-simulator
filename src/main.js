/**
 * Repasos Simulator - Main Entry Point
 * A lightweight quiz simulator for certification exam preparation
 */
import './styles/main.css';
import { QuizLoader } from './components/QuizLoader.js';
import { QuestionCard } from './components/QuestionCard.js';
import { ProgressBar } from './components/ProgressBar.js';
import { ResultsView } from './components/ResultsView.js';
import { QuizParser } from './services/QuizParser.js';
import { StorageService } from './services/StorageService.js';
import { ScoringService } from './services/ScoringService.js';
import {
  createToast,
  shuffleArray,
  shuffleQuestionOptions,
  createSafeMap,
  getOwn,
  isQuestionAnswered
} from './utils/helpers.js';

// ========================================
// STATE MANAGEMENT
// ========================================

const State = {
  quiz: null,
  questions: [],
  currentIndex: 0,
  answers: createSafeMap(),
  checkedQuestions: new Set(),
  scoredResult: null,
  settings: {},
  mode: 'loading', // 'loading', 'quiz', 'results'
  navDirection: 'fade', // 'fade', 'forward', 'backward'
  components: {}
};

// ========================================
// DOM ELEMENTS
// ========================================

const app = document.getElementById('app');

// ========================================
// HELPERS
// ========================================

function getAnsweredCount() {
  return State.questions.reduce(
    (count, q) => count + (isQuestionAnswered(q, getOwn(State.answers, q.id)) ? 1 : 0),
    0
  );
}

function cleanupModeComponents() {
  Object.values(State.components).forEach(component => component?.destroy?.());
  State.components = {};
}

function updateDocumentTitle(prefix) {
  document.title = `${prefix} — Repasos Simulator`;
}

// ========================================
// LAYOUT
// ========================================

function renderHeader() {
  const header = document.createElement('header');
  header.className = 'app-header';
  header.innerHTML = `
    <a href="#mainContent" class="skip-link visually-hidden">Saltar al contenido principal</a>
    <div class="header-content">
      <div class="app-brand">
        <svg class="brand-icon" viewBox="0 0 32 32" aria-hidden="true">
          <rect width="32" height="32" rx="7" fill="#171f2b"/>
          <path d="M8 10h16M8 16h12M8 22h8" stroke="#3b9eff" stroke-width="2.2" stroke-linecap="round"/>
          <circle cx="24" cy="22" r="4.2" fill="#3b9eff"/>
          <path d="M22.4 22l1.2 1.3 2.5-2.6" stroke="#06101b" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
        </svg>
        <span>Repasos Simulator</span>
      </div>
      <div id="headerControls" class="header-controls"></div>
      <div id="headerActions" class="header-actions"></div>
    </div>
  `;
  return header;
}

function renderMain() {
  const main = document.createElement('main');
  main.className = 'app-main';
  main.id = 'mainContent';
  main.tabIndex = -1;
  return main;
}

function renderFooter() {
  const footer = document.createElement('footer');
  footer.className = 'app-footer';
  const p = document.createElement('p');
  p.textContent = 'Repasos Simulator — Simulador ligero para preparación de exámenes. Vanilla JS + Vite.';
  footer.appendChild(p);
  return footer;
}

function initializeLayout() {
  app.innerHTML = '';
  app.appendChild(renderHeader());
  app.appendChild(renderMain());
  app.appendChild(renderFooter());
  renderHeaderControls();
}

// ========================================
// HEADER CONTROLS & ACTIONS
// ========================================

function updateHeaderActions(actions) {
  const container = document.getElementById('headerActions');
  if (!container) return;

  container.innerHTML = '';
  for (const action of actions) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `btn btn-${action.variant} btn-sm`;
    btn.textContent = action.label;
    btn.addEventListener('click', action.onClick);
    container.appendChild(btn);
  }
}

function renderHeaderControls() {
  const container = document.getElementById('headerControls');
  if (!container) return;

  container.innerHTML = `
    <div class="mode-toggle" role="radiogroup" aria-label="Modo de práctica">
      <input type="radio" name="mode" value="evaluation" id="modeEvaluation">
      <label for="modeEvaluation" class="mode-toggle-option">Evaluación</label>
      <input type="radio" name="mode" value="study" id="modeStudy">
      <label for="modeStudy" class="mode-toggle-option">Repaso</label>
    </div>

    <label class="slide-toggle">
      <input type="checkbox" id="shuffleQuestionsToggle">
      <span class="slide-toggle-track" aria-hidden="true"></span>
      <span class="slide-toggle-label">Mezclar preguntas</span>
    </label>

    <label class="slide-toggle">
      <input type="checkbox" id="shuffleOptionsToggle">
      <span class="slide-toggle-track" aria-hidden="true"></span>
      <span class="slide-toggle-label">Mezclar opciones</span>
    </label>
  `;

  container.querySelector('#modeEvaluation')?.addEventListener('change', () => setMode('evaluation'));
  container.querySelector('#modeStudy')?.addEventListener('change', () => setMode('study'));

  container.querySelector('#shuffleQuestionsToggle')?.addEventListener('change', (e) => {
    State.settings.shuffleQuestions = e.target.checked;
    StorageService.saveSettings(State.settings);
    createToast(
      e.target.checked
        ? 'Mezcla de preguntas activada (se aplica al cargar o reiniciar)'
        : 'Mezcla de preguntas desactivada',
      'info'
    );
  });

  container.querySelector('#shuffleOptionsToggle')?.addEventListener('change', (e) => {
    State.settings.shuffleOptions = e.target.checked;
    StorageService.saveSettings(State.settings);
    createToast(
      e.target.checked
        ? 'Mezcla de opciones activada (se aplica al cargar o reiniciar)'
        : 'Mezcla de opciones desactivada',
      'info'
    );
  });

  syncHeaderControls();
}

function syncHeaderControls() {
  const evalInput = document.getElementById('modeEvaluation');
  const studyInput = document.getElementById('modeStudy');
  const shuffleQ = document.getElementById('shuffleQuestionsToggle');
  const shuffleO = document.getElementById('shuffleOptionsToggle');

  if (evalInput) evalInput.checked = State.settings.mode !== 'study';
  if (studyInput) studyInput.checked = State.settings.mode === 'study';
  if (shuffleQ) shuffleQ.checked = Boolean(State.settings.shuffleQuestions);
  if (shuffleO) shuffleO.checked = Boolean(State.settings.shuffleOptions);
}

// ========================================
// MODE RENDERERS
// ========================================

function renderLoadingMode() {
  cleanupModeComponents();
  const main = document.getElementById('mainContent');
  main.innerHTML = '';

  const loader = new QuizLoader(onQuizLoaded);
  State.components.loader = loader;
  main.appendChild(loader.render());

  updateHeaderActions([]);
  syncHeaderControls();
  updateDocumentTitle('Cargar quiz');
}

function renderQuizMode() {
  cleanupModeComponents();
  const main = document.getElementById('mainContent');
  main.innerHTML = '';

  const shell = document.createElement('div');
  shell.className = 'quiz-mode-shell';

  // Quiz title header (sole h1 in quiz mode)
  const meta = document.createElement('div');
  meta.className = 'quiz-meta';
  const titleEl = document.createElement('h1');
  titleEl.className = 'quiz-meta-title';
  titleEl.textContent = State.quiz.title;
  meta.appendChild(titleEl);
  if (State.quiz.description) {
    const descEl = document.createElement('p');
    descEl.className = 'quiz-meta-desc';
    descEl.textContent = State.quiz.description;
    meta.appendChild(descEl);
  }
  shell.appendChild(meta);

  // Progress bar
  const progressBar = new ProgressBar(State.questions.length, State.currentIndex, getAnsweredCount());
  State.components.progressBar = progressBar;
  shell.appendChild(progressBar.render());

  // Question card
  const question = State.questions[State.currentIndex];
  const questionCard = new QuestionCard(
    { ...question, _index: State.currentIndex + 1 },
    getOwn(State.answers, question.id),
    onAnswerChange,
    {
      showFeedback: State.settings.showExplanationImmediately,
      direction: State.navDirection,
      isChecked: State.checkedQuestions.has(question.id),
      onCheck: onCheckQuestion
    }
  );
  State.components.questionCard = questionCard;
  shell.appendChild(questionCard.render());

  // Navigation bar
  const nav = document.createElement('nav');
  nav.className = 'quiz-nav';
  nav.setAttribute('aria-label', 'Navegación del quiz');
  nav.innerHTML = `
    <div class="nav-progress">
      ${State.settings.showExplanationImmediately ? '<span class="study-mode-indicator">Modo repaso activo</span>' : ''}
    </div>
    <div class="nav-actions">
      <button class="btn btn-secondary" id="btnPrev" type="button" ${State.currentIndex === 0 ? 'disabled' : ''}>
        ← Anterior
      </button>
      <button class="btn btn-primary" id="btnNext" type="button">
        ${State.currentIndex === State.questions.length - 1 ? 'Finalizar examen' : 'Siguiente →'}
      </button>
    </div>
  `;
  shell.appendChild(nav);

  // Subtle keyboard shortcut bar (hidden on narrow mobile screens via CSS)
  const hints = document.createElement('div');
  hints.className = 'keyboard-hints';
  hints.setAttribute('aria-hidden', 'true');
  hints.innerHTML = `
    <span class="keyboard-hint"><kbd>←</kbd><kbd>→</kbd> Navegar</span>
    <span class="keyboard-hint"><kbd>1</kbd>–<kbd>9</kbd> Seleccionar</span>
    <span class="keyboard-hint"><kbd>Enter</kbd> Finalizar en la última</span>
  `;
  shell.appendChild(hints);

  main.appendChild(shell);

  bindNavEvents(nav);
  updateHeaderActions([
    { label: 'Reiniciar', variant: 'secondary', onClick: restartQuiz },
    { label: 'Cambiar quiz', variant: 'ghost', onClick: loadNewQuiz }
  ]);
  syncHeaderControls();
  updateDocumentTitle(State.quiz.title);
}

function renderResultsMode() {
  cleanupModeComponents();
  const main = document.getElementById('mainContent');
  main.innerHTML = '';

  const resultsView = new ResultsView(
    State.quiz,
    State.answers,
    restartQuiz,
    loadNewQuiz,
    State.scoredResult
  );
  State.components.resultsView = resultsView;
  main.appendChild(resultsView.render());

  updateHeaderActions([
    { label: 'Cargar otro quiz', variant: 'ghost', onClick: loadNewQuiz }
  ]);
  syncHeaderControls();
  updateDocumentTitle(`Resultados (${State.scoredResult.percentage}%)`);

  StorageService.saveResult({
    quizTitle: State.quiz.title,
    score: State.scoredResult.percentage,
    correct: State.scoredResult.correctCount,
    total: State.questions.length,
    date: new Date().toISOString()
  });

  window.scrollTo({ top: 0, behavior: 'auto' });
}

// ========================================
// EVENT HANDLERS
// ========================================

function applyShuffles(questions) {
  let out = questions;

  if (State.settings.shuffleQuestions) {
    out = shuffleArray(out);
  }

  if (State.settings.shuffleOptions) {
    out = out.map(q => {
      if (q.type === 'multiple_choice' || q.type === 'multiple_select') {
        const { options: shuffledOptions, correct } = shuffleQuestionOptions(q);
        return { ...q, options: shuffledOptions, correct };
      }
      return q;
    });
  }

  return out;
}

function onQuizLoaded(quiz, options = {}) {
  const restore = options.restore === true;
  State.settings = StorageService.loadSettings();

  let questions = quiz.questions;
  if (!restore) {
    questions = applyShuffles(questions);
  }

  State.quiz = { ...quiz, questions };
  State.questions = questions;
  State.checkedQuestions = new Set();
  State.scoredResult = null;
  State.navDirection = 'fade';

  if (!restore) {
    StorageService.saveQuiz(State.quiz);
    State.currentIndex = 0;
    State.answers = createSafeMap();
  } else {
    const savedProgress = StorageService.loadProgress();
    const savedAnswers = StorageService.loadAnswers();
    const idx = savedProgress?.currentQuestionIndex;
    const validIndex =
      savedProgress &&
      savedProgress.totalQuestions === questions.length &&
      Number.isInteger(idx) &&
      idx >= 0 &&
      idx < questions.length;

    if (validIndex) {
      State.currentIndex = idx;
      State.answers = savedAnswers;
    } else {
      State.currentIndex = 0;
      State.answers = createSafeMap();
    }
  }

  State.mode = 'quiz';
  renderQuizMode();
}

function onAnswerChange(questionId, answer) {
  State.answers[questionId] = answer;

  StorageService.saveAnswers(State.answers);
  StorageService.saveProgress(State.currentIndex, State.questions.length);

  State.components.progressBar?.update(State.questions.length, State.currentIndex, getAnsweredCount());

  const question = State.questions[State.currentIndex];
  if (question && question.id === questionId) {
    State.components.questionCard?.update(
      { ...question, _index: State.currentIndex + 1 },
      getOwn(State.answers, question.id),
      {
        showFeedback: State.settings.showExplanationImmediately,
        isChecked: State.checkedQuestions.has(question.id)
      }
    );
  }
}

function onCheckQuestion(questionId) {
  const question = State.questions[State.currentIndex];
  if (!question || question.id !== questionId) return;

  if (!isQuestionAnswered(question, getOwn(State.answers, questionId))) {
    createToast('Responde primero antes de comprobar', 'warning');
    return;
  }

  State.checkedQuestions.add(questionId);
  State.components.questionCard?.update(
    { ...question, _index: State.currentIndex + 1 },
    getOwn(State.answers, question.id),
    { showFeedback: State.settings.showExplanationImmediately, isChecked: true }
  );
}

function hasAnsweredCurrentQuestion() {
  const question = State.questions[State.currentIndex];
  if (!question) return true;
  return isQuestionAnswered(question, getOwn(State.answers, question.id));
}

function goPrevQuestion() {
  if (State.currentIndex <= 0) return;
  State.components.questionCard?.flushPendingAnswer?.();
  State.navDirection = 'backward';
  State.currentIndex--;
  StorageService.saveProgress(State.currentIndex, State.questions.length);
  renderQuizMode();
}

function goNextOrFinish() {
  State.components.questionCard?.flushPendingAnswer?.();
  const isLast = State.currentIndex === State.questions.length - 1;
  if (!hasAnsweredCurrentQuestion()) {
    createToast(
      isLast
        ? 'Por favor responde antes de finalizar'
        : 'Por favor selecciona una respuesta antes de continuar',
      'warning'
    );
    return;
  }

  if (!isLast) {
    State.navDirection = 'forward';
    State.currentIndex++;
    StorageService.saveProgress(State.currentIndex, State.questions.length);
    renderQuizMode();
  } else {
    finishQuiz();
  }
}

function bindNavEvents(nav) {
  nav.querySelector('#btnPrev')?.addEventListener('click', goPrevQuestion);
  nav.querySelector('#btnNext')?.addEventListener('click', goNextOrFinish);
}

function finishQuiz() {
  State.components.questionCard?.flushPendingAnswer?.();
  State.scoredResult = ScoringService.scoreQuiz(State.quiz, State.answers);
  State.mode = 'results';
  renderResultsMode();
}

function restartQuiz() {
  if (!State.quiz) return;

  const questions = applyShuffles(State.quiz.questions);
  State.quiz = { ...State.quiz, questions };
  State.questions = questions;
  State.checkedQuestions = new Set();
  State.scoredResult = null;
  State.navDirection = 'fade';
  StorageService.saveQuiz(State.quiz);

  State.currentIndex = 0;
  State.answers = createSafeMap();
  StorageService.clearProgress();
  State.mode = 'quiz';
  renderQuizMode();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function loadNewQuiz() {
  cleanupModeComponents();
  StorageService.clearQuiz();

  State.quiz = null;
  State.questions = [];
  State.currentIndex = 0;
  State.answers = createSafeMap();
  State.checkedQuestions = new Set();
  State.scoredResult = null;
  State.navDirection = 'fade';
  State.mode = 'loading';

  renderLoadingMode();
}

function setMode(mode) {
  if (State.mode === 'quiz') {
    State.components.questionCard?.flushPendingAnswer?.();
  }
  State.settings.mode = mode === 'study' ? 'study' : 'evaluation';
  State.settings.showExplanationImmediately = State.settings.mode === 'study';
  StorageService.saveSettings(State.settings);

  if (State.mode === 'quiz') {
    State.navDirection = 'fade';
    renderQuizMode();
  }
}

// ========================================
// INITIALIZATION
// ========================================

function init() {
  State.settings = StorageService.loadSettings();
  initializeLayout();

  // Re-validate persisted quiz so corrupted localStorage never crashes the app
  const savedQuiz = StorageService.loadQuiz();
  if (savedQuiz) {
    try {
      const validated = QuizParser.parse(savedQuiz);
      onQuizLoaded(validated, { restore: true });
    } catch {
      StorageService.clearQuiz();
      renderLoadingMode();
      createToast('Se descartó un quiz guardado inválido o dañado.', 'info');
    }
  } else {
    renderLoadingMode();
  }

  // Keyboard navigation
  document.addEventListener('keydown', (e) => {
    if (State.mode !== 'quiz') return;
    if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;

    const target = e.target;
    const tag = target?.tagName;
    if (tag === 'TEXTAREA' || target?.isContentEditable) return;
    if (tag === 'INPUT' && !['radio', 'checkbox'].includes(target.type)) return;

    if (e.key === 'ArrowLeft' && State.currentIndex > 0) {
      e.preventDefault();
      goPrevQuestion();
    } else if (e.key === 'ArrowRight' && State.currentIndex < State.questions.length - 1) {
      e.preventDefault();
      goNextOrFinish();
    } else if (e.key === 'Enter' && State.currentIndex === State.questions.length - 1) {
      // Allow focused buttons/links/summaries to handle Enter natively
      if (target?.closest?.('button, a, summary')) return;
      e.preventDefault();
      goNextOrFinish();
    } else if (/^[1-9]$/.test(e.key)) {
      const question = State.questions[State.currentIndex];
      if (!question || !Array.isArray(question.options)) return;
      const idx = parseInt(e.key, 10) - 1;
      if (idx >= question.options.length) return;
      e.preventDefault();

      if (question.type === 'multiple_choice') {
        onAnswerChange(question.id, idx);
      } else if (question.type === 'multiple_select') {
        const existing = getOwn(State.answers, question.id);
        const current = Array.isArray(existing) ? existing : [];
        const next = current.includes(idx)
          ? current.filter(i => i !== idx)
          : [...current, idx];
        onAnswerChange(question.id, next);
      }
    }
  });
}

init();