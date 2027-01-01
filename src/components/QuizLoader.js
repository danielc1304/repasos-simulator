/**
 * Quiz Loader Component - Handles file drag & drop, sample quizzes, and JSON example
 */
import { createToast } from '../utils/helpers.js';
import { QuizParser } from '../services/QuizParser.js';
import { StorageService } from '../services/StorageService.js';

const SAMPLE_QUIZZES = [
  {
    file: 'primaria-basico.json',
    title: 'Repaso Básico — Primaria',
    description: 'Matemática, geografía, ciencias y respuesta abierta.',
    meta: '8 preguntas'
  },
  {
    file: 'prueba-10-preguntas.json',
    title: 'Quiz de Prueba',
    description: 'Mezcla rápida de opción única, múltiple selección y abierta.',
    meta: '10 preguntas'
  },
  {
    file: 'gcp-associate-cloud-engineer.json',
    title: 'GCP Associate Cloud Engineer',
    description: 'Compute, IAM, VPC, Cloud Storage, Cloud SQL y más.',
    meta: '10 preguntas'
  }
];

export class QuizLoader {
  constructor(onQuizLoad) {
    this.onQuizLoad = onQuizLoad;
    this.element = null;
    this.dragCounter = 0;
    this.isLoading = false;
  }

  render() {
    this.element = document.createElement('section');
    this.element.className = 'card loader-card';
    this.element.innerHTML = `
      <div class="loader-intro">
        <h1 class="page-title">Carga tu examen de repaso</h1>
        <p class="page-subtitle">Arrastra un archivo JSON generado con tus apuntes o prueba uno de los quizzes de ejemplo incluidos.</p>
      </div>

      <label for="fileInput" class="drop-zone" id="dropZone">
        <span class="drop-zone-icon-wrap" aria-hidden="true">
          <svg class="drop-zone-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/>
            <path d="m17 8-5-5-5 5"/>
            <path d="M12 3v12"/>
          </svg>
        </span>
        <span class="drop-zone-title">Arrastra tu quiz aquí</span>
        <span class="drop-zone-desc">o haz clic para examinar tus archivos</span>
        <span class="drop-zone-cta">Seleccionar archivo .json</span>
        <span class="drop-zone-formats">Tamaño máximo: 10 MB · Procesamiento 100% local en tu navegador</span>
        <input type="file" id="fileInput" class="sr-only" accept=".json,application/json">
      </label>

      <div class="sample-quizzes">
        <h2 class="section-label">O prueba un quiz de ejemplo</h2>
        <div class="sample-quiz-grid" id="sampleQuizGrid"></div>
      </div>

      <details class="schema-details">
        <summary class="schema-summary">Ver estructura de archivo JSON esperada</summary>
        <div class="schema-body">
          <div class="schema-toolbar">
            <span>Formato compatible con QuizParser y structured outputs</span>
            <button type="button" class="btn btn-secondary btn-sm" id="btnCopySchema">Copiar JSON</button>
          </div>
          <pre class="schema-pre"><code id="jsonExample"></code></pre>
        </div>
      </details>
    `;

    this.renderSampleQuizzes();
    this.renderJsonExample();
    this.bindEvents();
    return this.element;
  }

  renderSampleQuizzes() {
    const grid = this.element.querySelector('#sampleQuizGrid');
    if (!grid) return;

    const base = import.meta.env.BASE_URL || '/';
    const normalizedBase = base.endsWith('/') ? base : `${base}/`;

    for (const sample of SAMPLE_QUIZZES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sample-quiz-btn';
      btn.dataset.quizUrl = `${normalizedBase}quizzes/${sample.file}`;

      const title = document.createElement('span');
      title.className = 'sample-quiz-title';
      title.textContent = sample.title;

      const desc = document.createElement('span');
      desc.className = 'sample-quiz-desc';
      desc.textContent = sample.description;

      const meta = document.createElement('span');
      meta.className = 'sample-quiz-meta';
      meta.textContent = sample.meta;

      btn.appendChild(title);
      btn.appendChild(desc);
      btn.appendChild(meta);
      btn.addEventListener('click', () => this.handleSampleLoad(btn.dataset.quizUrl));
      grid.appendChild(btn);
    }
  }

  bindEvents() {
    const dropZone = this.element.querySelector('#dropZone');
    const fileInput = this.element.querySelector('#fileInput');
    const copyBtn = this.element.querySelector('#btnCopySchema');

    ['dragenter', 'dragover'].forEach(eventName => {
      dropZone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (eventName === 'dragenter') this.dragCounter++;
        dropZone.classList.add('drag-over');
      });
    });

    ['dragleave', 'drop'].forEach(eventName => {
      dropZone.addEventListener(eventName, (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (eventName === 'dragleave') {
          this.dragCounter = Math.max(0, this.dragCounter - 1);
          if (this.dragCounter === 0) dropZone.classList.remove('drag-over');
        } else {
          this.dragCounter = 0;
          dropZone.classList.remove('drag-over');
          const file = e.dataTransfer?.files?.[0];
          if (file) this.handleFile(file);
        }
      });
    });

    fileInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) this.handleFile(file);
      fileInput.value = '';
    });

    copyBtn?.addEventListener('click', async () => {
      const text = this.element.querySelector('#jsonExample')?.textContent || '';
      if (!text) return;
      try {
        await navigator.clipboard.writeText(text);
        createToast('Ejemplo JSON copiado al portapapeles', 'success');
      } catch {
        createToast('No se pudo copiar automáticamente; selecciona el texto manualmente', 'warning');
      }
    });
  }

  setLoadingState(loading) {
    this.isLoading = loading;
    if (!this.element) return;
    this.element.querySelectorAll('.sample-quiz-btn').forEach(btn => {
      btn.disabled = loading;
    });
    const fileInput = this.element.querySelector('#fileInput');
    if (fileInput) fileInput.disabled = loading;
  }

  finalizeQuizLoad(quiz) {
    StorageService.clearProgress();
    const saved = StorageService.saveQuiz(quiz);
    if (!saved) {
      createToast('No se pudo guardar en este navegador (espacio lleno). El quiz seguirá funcionando en memoria.', 'warning', 5000);
    }
    createToast(`Quiz "${quiz.title}" cargado (${quiz.questions.length} preguntas)`, 'success');
    this.onQuizLoad(quiz);
  }

  async handleFile(file) {
    if (this.isLoading) return;
    if (!file.name.toLowerCase().endsWith('.json')) {
      createToast('Por favor selecciona un archivo .json', 'error');
      return;
    }

    this.setLoadingState(true);
    const loadingToast = createToast('Cargando quiz...', 'info', 0);
    try {
      const quiz = await QuizParser.loadFromFile(file);
      this.finalizeQuizLoad(quiz);
    } catch (err) {
      createToast(`Error: ${err.message}`, 'error', 5000);
      console.error(err);
    } finally {
      loadingToast.dismiss?.();
      this.setLoadingState(false);
    }
  }

  async handleSampleLoad(url) {
    if (this.isLoading) return;

    this.setLoadingState(true);
    const loadingToast = createToast('Cargando quiz de ejemplo...', 'info', 0);
    try {
      const quiz = await QuizParser.loadFromUrl(url);
      this.finalizeQuizLoad(quiz);
    } catch (err) {
      createToast(`Error cargando ejemplo: ${err.message}`, 'error', 5000);
      console.error(err);
    } finally {
      loadingToast.dismiss?.();
      this.setLoadingState(false);
    }
  }

  renderJsonExample() {
    const example = {
      title: 'Mi Examen de Repaso',
      description: 'Descripción opcional del quiz',
      questions: [
        {
          id: 'q1',
          type: 'multiple_choice',
          question: '¿Cuál es la capital de Francia?',
          options: ['Madrid', 'París', 'Roma', 'Berlín'],
          correct: 1,
          explanation: 'París es la capital y ciudad más poblada de Francia.',
          points: 1
        },
        {
          id: 'q2',
          type: 'multiple_select',
          question: 'Selecciona los planetas del sistema solar:',
          options: ['Marte', 'Sirio', 'Júpiter', 'Alpha Centauri'],
          correct: [0, 2],
          explanation: 'Marte y Júpiter son planetas de nuestro sistema solar. Sirio y Alpha Centauri son estrellas.',
          points: 2
        },
        {
          id: 'q3',
          type: 'open_ended',
          question: 'Explica qué es la fotosíntesis',
          expected_keywords: ['plantas', 'luz', 'dióxido de carbono', 'oxígeno', 'clorofila', 'glucosa'],
          explanation: 'La fotosíntesis es el proceso por el cual las plantas convierten luz, CO2 y agua en glucosa y oxígeno usando clorofila.',
          points: 3
        }
      ]
    };

    this.element.querySelector('#jsonExample').textContent = JSON.stringify(example, null, 2);
  }

  destroy() {
    this.element?.remove();
    this.element = null;
  }
}