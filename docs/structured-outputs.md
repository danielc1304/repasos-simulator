# Generar quizzes con LLM (Structured Outputs)

Guía para generar archivos de quiz válidos usando un modelo de lenguaje **sin que alucine el formato**. Responde al [issue #1](https://github.com/danielc1304/repasos-simulator/issues/1).

## 1. El esquema JSON

El repo incluye `quiz.schema.json` (raíz), un JSON Schema que describe el formato exacto de los quizzes:

- `title` (string, requerido) y `questions` (array ≥1, requerido)
- `description` opcional
- Por pregunta: `id` (único), `type` (`multiple_choice` | `multiple_select` | `open_ended`), `question`
- `multiple_choice` / `multiple_select`: `options` (≥2) + `correct` (índice / array de índices)
- `open_ended`: `expected_keywords` (≥1)
- `explanation` y `points` opcionales

> El schema es la primera línea de defensa, pero no puede expresar reglas cross-field (ej. `correct` < `options.length`). La validación final siempre es `npm run quiz:validate`.

## 2. Plantilla de prompt (system prompt)

Usa un system prompt que restrinja la salida al esquema:

```text
Eres un generador de quizzes de examen. Responde SOLO con un objeto JSON válido
siguiendo este esquema (no añadas markdown, texto introductorio ni campos extra):

<pega aquí el contenido de quiz.schema.json>

Reglas:
- ids únicos y secuenciales: q1, q2, q3, ...
- multiple_choice: options (≥2 strings) + correct (índice entero dentro del rango)
- multiple_select: options (≥2 strings) + correct (array no vacío de índices)
- open_ended: expected_keywords (≥1 string), SIN options ni correct
- explanation: por qué la respuesta correcta es correcta (no solo cuál)
- points: 1 para choice/select, 2-3 para open_ended
```

## 3. Ejemplos por runtime

### Ollama (Gemma, Llama, etc.)

Ollama acepta un JSON Schema vía el parámetro `format` (o `"json"` para modo básico):

```bash
# format como objeto JSON Schema (ej. con jq para inyectar el schema):
jq -n --rawfile schema quiz.schema.json \
  '{model: "gemma3:12b", prompt: "Genera un quiz de 20 preguntas sobre redes VPC en GCP...", format: ($schema | fromjson), stream: false}' \
  | curl -s http://localhost:11434/api/generate -d @-
```

Si tu runtime no soporta `$defs`/`allOf`/`if-then`, usa la **variante plana** (sección 4) o `"format": "json"` con el prompt de la sección 2.

### OpenAI (Structured Outputs)

```python
from openai import OpenAI
import json

client = OpenAI()
schema = json.load(open("quiz.schema.json"))

resp = client.chat.completions.create(
    model="gpt-4o",
    messages=[{"role": "system", "content": SYSTEM_PROMPT},
              {"role": "user", "content": "Genera un quiz de 20 preguntas sobre X..."}],
    response_format={"type": "json_schema", "json_schema": {"name": "quiz", "schema": schema, "strict": True}},
)
quiz = json.loads(resp.choices[0].message.content)
```

En modo `strict` de OpenAI todos los campos deben ser requeridos y `additionalProperties: false`; usa la variante plana (sección 4) y marca los opcionales como nullable.

### LM Studio / llama.cpp

- LM Studio: activa "structured outputs" y pega el schema (o genera la gramática GBNF desde él).
- llama.cpp: `--grammar <archivo.gbnf>`. Punto de partida (ajusta a tu runtime):

```gbnf
root ::= "{" ws "\"title\":" ws string ws "," ws "\"description\":" ws string ws "," ws "\"questions\":" ws "[" ws question (ws "," ws question)* ws "]" ws "}"
question ::= "{" ws "\"id\":" ws string ws "," ws "\"type\":" ws type ws "," ws "\"question\":" ws string ws "," ws body ws "," ws "\"explanation\":" ws string ws "}"
type ::= "multiple_choice" | "multiple_select" | "open_ended"
body ::= "\"options\":" ws "[" ws string (ws "," ws string)* ws "]" ws "," ws "\"correct\":" ws correct
       | "\"expected_keywords\":" ws "[" ws string (ws "," ws string)* ws "]"
correct ::= int | "[" ws int (ws "," ws int)* ws "]"
string ::= "\"" char* "\""
char ::= % [^\x22\x5C]
int ::= [0-9]+
ws ::= [ \t\n\r]*
```

## 4. Variante plana (runtimes sin soportar `allOf`/`$ref`)

Schema plano donde todos los campos existen; los que no aplican van como `null`:

```json
{
  "type": "object",
  "properties": {
    "title": { "type": "string" },
    "description": { "type": ["string", "null"] },
    "questions": {
      "type": "array",
      "items": {
        "type": "object",
        "properties": {
          "id": { "type": "string" },
          "type": { "enum": ["multiple_choice", "multiple_select", "open_ended"] },
          "question": { "type": "string" },
          "options": { "type": ["array", "null"], "items": { "type": "string" } },
          "correct": { "type": ["integer", "array", "null"], "items": { "type": "integer" } },
          "expected_keywords": { "type": ["array", "null"], "items": { "type": "string" } },
          "explanation": { "type": ["string", "null"] },
          "points": { "type": ["integer", "null"] }
        },
        "required": ["id", "type", "question", "options", "correct", "expected_keywords", "explanation", "points"],
        "additionalProperties": false
      }
    }
  },
  "required": ["title", "questions"],
  "additionalProperties": false
}
```

La app tolera `null` en campos no usados (el parser normaliza al cargar).

## 5. Quizzes de +100 preguntas (chunking + merge)

La calidad del LLM degrada cuando pide 100+ preguntas en una sola salida (alucinación de formato, ids repetidos, opciones incoherentes). Estrategia recomendada:

1. **Genera por lotes** de 20-30 preguntas. Pide ids con prefijo de lote para evitar colisions: `a1..a30`, `b1..b30`, `c1..c30`...
2. Guarda cada lote en su propio JSON (ej. `lote-a.json`, `lote-b.json`, ...).
3. **Fusiona** con el script `quiz:merge` (renumera los ids automáticamente para que no colisionen):

```bash
npm run quiz:merge -- --output public/quizzes/grande.json lote-a.json lote-b.json lote-c.json
```

4. **Valida** el resultado:

```bash
npm run quiz:validate -- public/quizzes/grande.json
```

La app **no tiene límite de preguntas** — el visor renders una pregunta a la vez, así que 100, 200 o 500 funcionan. El cuello de botella es la generación del LLM, no el simulador.

## 6. Red de seguridad

- `npm run quiz:validate -- <archivo>`: exit 0 = válido, exit 1 = errores detallados.
- Al cargar un quiz, el parser de la app (`src/services/QuizParser.js`) valida y normaliza; un quiz inválido se rechaza con un toast explicando el error.
- Si un lote sale mal, regenera solo ese lote (el merge tolera cualquier cantidad de archivos).