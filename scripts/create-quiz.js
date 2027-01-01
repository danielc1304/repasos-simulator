#!/usr/bin/env node
/**
 * Interactive Quiz Creator CLI
 * Usage: node scripts/create-quiz.js [title] [--output path] [--interactive]
 */

import { createQuiz, addQuestion, validateQuiz, getQuizStats } from './quiz-lib.js';
import { writeFile, mkdir } from 'fs/promises';
import { dirname, resolve } from 'path';
import { stdin, stdout } from 'process';
import readline from 'readline';

const rl = readline.createInterface({ input: stdin, output: stdout });

function question(prompt) {
  return new Promise(resolvePrompt => rl.question(prompt, resolvePrompt));
}

function parseStrictInt(value) {
  const trimmed = String(value ?? '').trim();
  if (!/^-?\d+$/.test(trimmed)) return NaN;
  return Number.parseInt(trimmed, 10);
}

async function promptQuestion(quiz, index) {
  console.log(`\n--- Question ${index + 1} ---`);
  console.log('Types: 1) multiple_choice  2) multiple_select  3) open_ended');

  const typeChoice = (await question('Type (1/2/3): ')).trim();
  const typeMap = { '1': 'multiple_choice', '2': 'multiple_select', '3': 'open_ended' };
  const type = typeMap[typeChoice];
  if (!type) {
    console.log('Invalid type, skipping...');
    return false;
  }

  const id = (await question('Question ID (e.g., q1): ')).trim() || `q${index + 1}`;
  const qText = (await question('Question text: ')).trim();

  let options = [];
  let correct;
  let expectedKeywords = [];

  if (type === 'multiple_choice' || type === 'multiple_select') {
    console.log('Enter options (empty line to finish, min 2):');
    let optNum = 1;
    while (true) {
      const opt = (await question(`  Option ${optNum}: `)).trim();
      if (!opt) {
        if (options.length >= 2) break;
        console.log('  Need at least 2 options — enter more options.');
        continue;
      }
      options.push(opt);
      optNum++;
    }

    if (type === 'multiple_choice') {
      while (true) {
        const rawIdx = await question(`Correct option index (0-${options.length - 1}): `);
        const parsed = parseStrictInt(rawIdx);
        if (Number.isInteger(parsed) && parsed >= 0 && parsed < options.length) {
          correct = parsed;
          break;
        }
        console.log(`  Please enter a valid integer between 0 and ${options.length - 1}.`);
      }
    } else {
      const correctInput = await question('Correct indices (comma-separated, e.g., 0,2): ');
      correct = correctInput
        .split(',')
        .map(s => parseStrictInt(s))
        .filter(n => !Number.isNaN(n));
    }
  } else {
    const kwInput = await question('Expected keywords (comma-separated): ');
    expectedKeywords = kwInput.split(',').map(s => s.trim()).filter(Boolean);
  }

  const explanation = (await question('Explanation (shown in review): ')).trim();
  const pointsInput = (await question('Points (default 1): ')).trim();
  const parsedPoints = pointsInput ? Number(pointsInput) : 1;
  const points = Number.isFinite(parsedPoints) && parsedPoints > 0 ? parsedPoints : NaN;

  const q = { id, type, question: qText, explanation, points };
  if (type !== 'open_ended') {
    q.options = options;
    q.correct = correct;
  } else {
    q.expected_keywords = expectedKeywords;
  }

  try {
    addQuestion(quiz, q);
    console.log('✓ Question added');
    return true;
  } catch (e) {
    console.log(`✗ Error: ${e.message}`);
    return false;
  }
}

async function main() {
  const args = process.argv.slice(2);

  const outputIdx = args.findIndex(a => a === '--output' || a === '-o');
  const outputPath = resolve(
    process.cwd(),
    outputIdx !== -1 && args[outputIdx + 1] && !args[outputIdx + 1].startsWith('-')
      ? args[outputIdx + 1]
      : 'public/quizzes/quiz.json'
  );

  // Positional title: skip flags and the value belonging to --output
  const positional = args.filter((a, i) =>
    !a.startsWith('-') && !(outputIdx !== -1 && i === outputIdx + 1)
  );

  const title = (positional[0] || await question('Quiz title: ')).trim();
  const description = (await question('Description (optional): ')).trim();

  const quiz = createQuiz(title, description);

  let addMore = true;
  let qIndex = 0;
  while (addMore) {
    const added = await promptQuestion(quiz, qIndex);
    if (added) qIndex++;
    const cont = (await question('\nAdd another question? (Y/n): ')).trim();
    addMore = !cont || cont.toLowerCase() === 'y';
  }

  const { valid, errors } = validateQuiz(quiz);
  if (!valid) {
    console.log('\n❌ Validation errors:');
    errors.forEach(e => console.log(`  - ${e}`));
    rl.close();
    process.exit(1);
  }

  const stats = getQuizStats(quiz);
  console.log('\n📊 Quiz Stats:');
  console.log(`  Questions: ${stats.totalQuestions}`);
  console.log(`  Total Points: ${stats.totalPoints}`);
  console.log(`  By Type: ${Object.entries(stats.byType).map(([k, v]) => `${k}:${v}`).join(', ')}`);

  await mkdir(dirname(outputPath), { recursive: true });
  await writeFile(outputPath, JSON.stringify(quiz, null, 2) + '\n', 'utf-8');
  console.log(`\n✅ Quiz saved to ${outputPath}`);

  rl.close();
}

main().catch(e => {
  console.error('Error:', e.message);
  rl.close();
  process.exit(1);
});