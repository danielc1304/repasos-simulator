#!/usr/bin/env node
/**
 * Merge Quiz CLI
 * Fusiona varios archivos de quiz (lotes generados por un LLM) en uno solo,
 * renumerando los ids para evitar colisiones. Útil para quizzes de +100 preguntas.
 *
 * Usage:
 *   node scripts/merge-quizzes.js --output merged.json [--title "..."] [--description "..."] file1.json file2.json ...
 */

import { validateQuiz, validateQuestion, getQuizStats } from './quiz-lib.js';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { dirname, resolve } from 'path';

async function main() {
  const args = process.argv.slice(2);

  const outputIdx = args.findIndex(a => a === '--output' || a === '-o');
  if (outputIdx === -1 || !args[outputIdx + 1] || args[outputIdx + 1].startsWith('-')) {
    console.error('Usage: node merge-quizzes.js --output <file.json> [--title "..."] [--description "..."] <input1.json> [input2.json ...]');
    process.exit(1);
  }
  const outputPath = resolve(process.cwd(), args[outputIdx + 1]);

  const titleIdx = args.findIndex(a => a === '--title');
  const descIdx = args.findIndex(a => a === '--description');

  if (titleIdx !== -1 && (!args[titleIdx + 1] || args[titleIdx + 1].startsWith('-'))) {
    console.error('❌ --title requires a value');
    process.exit(1);
  }
  if (descIdx !== -1 && (!args[descIdx + 1] || args[descIdx + 1].startsWith('-'))) {
    console.error('❌ --description requires a value');
    process.exit(1);
  }

  // Positional input files: skip flags and the values belonging to flags
  const skipValues = new Set();
  for (const idx of [outputIdx, titleIdx, descIdx]) {
    if (idx !== -1) skipValues.add(idx + 1);
  }
  const inputs = args.filter((a, i) => !a.startsWith('-') && !skipValues.has(i));

  if (inputs.length === 0) {
    console.error('❌ No input files given');
    process.exit(1);
  }

  const questions = [];
  let title = titleIdx !== -1 ? args[titleIdx + 1] : null;
  let description = descIdx !== -1 ? args[descIdx + 1] : '';

  for (const file of inputs) {
    const path = resolve(process.cwd(), file);
    let quiz;
    try {
      quiz = JSON.parse(await readFile(path, 'utf-8'));
    } catch (e) {
      console.error(`❌ Error reading ${file}: ${e.message}`);
      process.exit(1);
    }

    if (!quiz || typeof quiz !== 'object' || Array.isArray(quiz) || !Array.isArray(quiz.questions)) {
      console.error(`❌ ${file} has no questions array`);
      process.exit(1);
    }

    if (title === null && typeof quiz.title === 'string' && quiz.title.trim()) title = quiz.title.trim();
    if (!description && typeof quiz.description === 'string' && quiz.description.trim()) description = quiz.description.trim();

    for (const q of quiz.questions) {
      const { valid, errors, question } = validateQuestion(q);
      if (!valid) {
        console.error(`❌ Invalid question in ${file} (${q?.id || 'no-id'}): ${errors.join('; ')}`);
        process.exit(1);
      }
      questions.push(question);
    }
  }

  // Renumber ids sequentially so merged quizzes never collide across batches
  questions.forEach((q, i) => { q.id = `q${i + 1}`; });

  const merged = { title: title || 'Quiz fusionado', description, questions };

  const { valid, errors } = validateQuiz(merged);
  if (!valid) {
    console.error('❌ Merged quiz is invalid:');
    errors.forEach(e => console.error(`  - ${e}`));
    process.exit(1);
  }

  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, JSON.stringify(merged, null, 2) + '\n', 'utf-8');

  const stats = getQuizStats(merged);
  console.log(`✅ Merged ${inputs.length} files → ${outputPath}`);
  console.log(`   Title: ${merged.title}`);
  console.log(`   Questions: ${stats.totalQuestions} | Points: ${stats.totalPoints}`);
  console.log(`   Types: ${Object.entries(stats.byType).map(([k, v]) => `${k}:${v}`).join(', ')}`);
}

main().catch(e => {
  console.error(`❌ Error: ${e.message}`);
  process.exit(1);
});