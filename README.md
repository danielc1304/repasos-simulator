# Repasos Simulator

Simulador de exámenes ligero para repaso de certificaciones. Construido con **Vanilla JS + Vite** — sin frameworks pesados, cero dependencias runtime.

## Características

- ✅ **Tipos de pregunta**: Selección única, múltiple selección, respuesta abierta
- ✅ **Drag & drop** de archivos `.json` para cargar quizzes
- ✅ **Dos modos**: 📝 Evaluación (feedback al final) o 📚 Repaso (explicación inmediata)
- ✅ **Shuffle**: aleatoriza el orden de las preguntas y de las opciones de cada una
- ✅ **Revisión detallada**: explicaciones, palabras clave encontradas/faltantes
- ✅ **Persistencia local**: el quiz y tu progreso se guardan en `localStorage`
- ✅ **Keyboard navigation**: ←/→ para navegar, 1-9 para seleccionar, Enter para finalizar
- ✅ **Responsive**: funciona en móvil y desktop
- ✅ **GitHub Pages ready**: `npm run build` → sube carpeta `dist/`

## Estructura del proyecto

```
repasos-simulator/
├── index.html                 # Entry point
├── package.json
├── vite.config.js
├── quiz.schema.json           # JSON Schema para structured outputs (LLM)
├── docs/
│   └── structured-outputs.md  # Guía: generar quizzes con LLM sin alucinar
├── public/
│   ├── favicon.svg
│   └── quizzes/               # Tus quizzes .json aquí
│       ├── gcp-associate-cloud-engineer.json
│       ├── primaria-basico.json   # Examen de prueba (nivel primaria)
│       └── prueba-10-preguntas.json  # Quiz de ejemplo (10 preguntas)
├── src/
│   ├── main.js                # App entry, state, routing
│   ├── styles/
│   │   └── main.css           # Design system + components
│   ├── components/
│   │   ├── QuizLoader.js      # Drag & drop + file parsing
│   │   ├── QuestionCard.js    # Renderizado de pregunta individual
│   │   ├── ProgressBar.js     # Barra de progreso
│   │   └── ResultsView.js     # Pantalla de resultados + revisión
│   ├── services/
│   │   ├── QuizParser.js      # Validación y normalización de quiz
│   │   ├── StorageService.js  # localStorage persistence
│   │   └── ScoringService.js  # Lógica de puntuación
│   └── utils/
│       └── helpers.js         # Utilidades puras
```

## Instalación y desarrollo

```bash
cd C:/Users/danic/Documents/GitHub/repasos-simulator
npm install
npm run dev      # Servidor dev en http://localhost:5173
npm run build    # Build producción en ./dist
npm run preview  # Preview del build
```

## Formato de quiz (.json)

```json
{
  "title": "Mi Examen",
  "description": "Descripción opcional",
  "questions": [
    {
      "id": "q1",
      "type": "multiple_choice",
      "question": "¿Pregunta?",
      "options": ["Opción A", "Opción B", "Opción C"],
      "correct": 1,
      "explanation": "Explicación mostrada en revisión",
      "points": 1
    },
    {
      "id": "q2",
      "type": "multiple_select",
      "question": "Selecciona varias:",
      "options": ["A", "B", "C", "D"],
      "correct": [0, 2],
      "explanation": "Explicación...",
      "points": 2
    },
    {
      "id": "q3",
      "type": "open_ended",
      "question": "Explica algo:",
      "expected_keywords": ["clave1", "clave2", "concepto"],
      "explanation": "Respuesta esperada...",
      "points": 3
    }
  ]
}
```

### Tipos soportados

| `type` | UI | Validación |
|--------|-----|------------|
| `multiple_choice` | Radio buttons | Índice único en `correct` |
| `multiple_select` | Checkboxes | Array de índices en `correct` |
| `open_ended` | Textarea | Match de `expected_keywords` (≥50% = correcto) |

## Deploy a GitHub Pages

El repo incluye un workflow de GitHub Actions (`.github/workflows/deploy.yml`): cada push a `master` construye la app y publica `dist/` automáticamente.

- URL del sitio: `https://danielc1304.github.io/repasos-simulator/`
- Deploy manual: Actions → "Deploy to GitHub Pages" → Run workflow
- Local: `npm run build` genera `dist/`; `npm run preview` lo sirve

## Atajos de teclado (modo quiz)

| Tecla | Acción |
|-------|--------|
| `←` / `→` | Pregunta anterior/siguiente |
| `Enter` (última pregunta) | Finalizar examen |
| `1-9` | Seleccionar opción (toggle en múltiple selección) |
| `Espacio` | Toggle checkbox (multiple_select) |

## Scripts CLI para quizzes

```bash
npm run quiz:create:interactive                          # Crear un quiz paso a paso en la terminal
npm run quiz:validate -- public/quizzes/mi-quiz.json     # Validar un JSON existente
npm run quiz:convert -- --from md --input apuntes.md --output public/quizzes/mi-quiz.json
npm run quiz:convert -- --from csv --input datos.csv --output public/quizzes/mi-quiz.json
npm run quiz:merge -- --output public/quizzes/grande.json lote-a.json lote-b.json lote-c.json
```

Ejemplos de entrada: `sample-quiz.md` y `sample-quiz.csv` (raíz del repo).

**Quizzes grandes (+100 preguntas) con LLM**: usa `quiz.schema.json` como structured output y genera por lotes de 20-30 preguntas; luego fusiona con `quiz:merge` y valida con `quiz:validate`. Guía completa en [`docs/structured-outputs.md`](docs/structured-outputs.md).

## Configuración (Settings)

Se guarda en `localStorage` bajo `repasos_settings`:

```json
{
  "mode": "evaluation",
  "shuffleQuestions": false,
  "shuffleOptions": false,
  "showExplanationImmediately": false
}
```

El toggle de modo controla `showExplanationImmediately`: 📚 Repaso lo activa (explicación apenas respondes), 📝 Evaluación la desactiva (feedback al final). El shuffle se aplica al cargar el quiz.

## Extender

- **Nuevos tipos de pregunta**: Añade case en `QuestionCard.renderContent()` y `ScoringService.scoreAnswer()`
- **Nuevos formatos de archivo**: Extiende `QuizParser` para YAML, CSV, etc.
- **Temas**: Modifica `--color-*` en `src/styles/main.css`
- **Analytics**: Hook en `StorageService.saveResult()`

## Licencia

MIT — úsalo libremente para tus repasos.