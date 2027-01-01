#!/usr/bin/env node
/**
 * Quiz Validator CLI
 * Usage: node scripts/validate-quiz.js <quiz-file.json>
 */

import { validateQuiz, getQuizStats } from './quiz-lib.js';
import { readFile } from 'fs/promises';
import { resolve } from 'path';

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) {
    console.error('Usage: node validate-quiz.js <quiz-file.json>');
    process.exit(1);
  }

  const filePath = resolve(process.cwd(), args[0]);

  try {
    const content = await readFile(filePath, 'utf-8');
    const quiz = JSON.parse(content);

    const { valid, errors } = validateQuiz(quiz);

    if (valid) {
      const stats = getQuizStats(quiz);
      console.log(`✅ ${filePath} is valid`);
      console.log(`   Title: ${quiz.title}`);
      console.log(`   Questions: ${stats.totalQuestions} | Points: ${stats.totalPoints}`);
      console.log(`   Types: ${Object.entries(stats.byType).map(([k, v]) => `${k}:${v}`).join(', ')}`);
      process.exit(0);
    } else {
      console.log(`❌ ${filePath} has validation errors:`);
      errors.forEach(e => console.log(`  - ${e}`));
      process.exit(1);
    }
  } catch (e) {
    if (e instanceof SyntaxError) {
      console.error(`❌ Invalid JSON: ${e.message}`);
    } else {
      console.error(`❌ Error reading file: ${e.message}`);
    }
    process.exit(1);
  }
}

main();