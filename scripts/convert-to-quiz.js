#!/usr/bin/env node
/**
 * Quiz Converter - Convert from Markdown or CSV to quiz JSON
 * Usage: node scripts/convert-to-quiz.js --from md|csv --input file --output file
 */

import { validateQuestion, validateQuiz } from './quiz-lib.js';
import { readFile, writeFile, mkdir } from 'fs/promises';
import { dirname, resolve } from 'path';

function parseMarkdown(content) {
  const lines = content.split(/\r?\n/);
  const quiz = { title: '', description: '', questions: [] };
  let currentQuestion = null;
  let inOptions = false;

  const pushCurrent = () => {
    if (!currentQuestion) return;
    const { question } = validateQuestion(currentQuestion);
    quiz.questions.push(question || currentQuestion);
    currentQuestion = null;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();

    // Title
    if (line.startsWith('# ') && !quiz.title) {
      quiz.title = line.slice(2).trim();
      continue;
    }

    // Description (first paragraph after title, before any question).
    if (
      quiz.title &&
      !quiz.description &&
      !currentQuestion &&
      line &&
      !line.startsWith('#') &&
      !line.startsWith('**') &&
      !line.startsWith('- ')
    ) {
      quiz.description = line;
      continue;
    }

    // Question header: ## Question N (type)
    const qMatch = line.match(/^##\s+.*?\((multiple_choice|multiple_select|open_ended)\)$/i);
    if (qMatch) {
      pushCurrent();
      const type = qMatch[1].toLowerCase();
      currentQuestion = {
        id: `q${quiz.questions.length + 1}`,
        type,
        question: '',
        explanation: '',
        points: 1
      };
      if (type === 'multiple_choice') {
        currentQuestion.options = [];
        currentQuestion.correct = undefined;
      } else if (type === 'multiple_select') {
        currentQuestion.options = [];
        currentQuestion.correct = [];
      } else {
        currentQuestion.expected_keywords = [];
      }
      inOptions = false;
      continue;
    }

    if (!currentQuestion) continue;

    // Reset options list when encountering another structured field header
    if (/^\*\*[^*]+:\*\*/.test(line) && !line.startsWith('**Options:**')) {
      inOptions = false;
    }

    // Question text
    if (line.startsWith('**Q:**') || line.startsWith('**Question:**')) {
      currentQuestion.question = line.replace(/^\*\*(?:Q|Question):\*\*/, '').trim();
      continue;
    }

    // Options section
    if (line.startsWith('**Options:**')) {
      inOptions = true;
      continue;
    }

    // Option lines: - Text ✓ or - Text
    if (inOptions && line.startsWith('- ')) {
      const optText = line.slice(2).trim();
      const isCorrect = /(?:✓|☑|\[x\])$/i.test(optText);
      const cleanText = optText.replace(/\s*(?:✓|☑|\[x\])\s*$/i, '').trim();
      if (!Array.isArray(currentQuestion.options)) currentQuestion.options = [];
      currentQuestion.options.push(cleanText);
      if (isCorrect) {
        const optionIndex = currentQuestion.options.length - 1;
        if (currentQuestion.type === 'multiple_choice') {
          currentQuestion.correct = optionIndex;
        } else if (Array.isArray(currentQuestion.correct)) {
          currentQuestion.correct.push(optionIndex);
        }
      }
      continue;
    }

    // Keywords
    if (line.startsWith('**Keywords:**')) {
      currentQuestion.expected_keywords = line
        .replace('**Keywords:**', '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      continue;
    }

    // Explanation
    if (line.startsWith('**Explanation:**')) {
      currentQuestion.explanation = line.replace('**Explanation:**', '').trim();
      continue;
    }

    // Points
    if (line.startsWith('**Points:**')) {
      const parsedPoints = Number(line.replace('**Points:**', '').trim());
      currentQuestion.points = Number.isFinite(parsedPoints) && parsedPoints > 0 ? parsedPoints : NaN;
      continue;
    }
  }

  pushCurrent();
  return quiz;
}

function parseStrictInt(value) {
  const trimmed = String(value ?? '').trim();
  if (!/^-?\d+$/.test(trimmed)) return NaN;
  return Number.parseInt(trimmed, 10);
}

function parseCSV(content) {
  const lines = content
    .split(/\r?\n/)
    .filter(line => line.trim().length > 0);
  if (lines.length < 2) throw new Error('CSV must have header + at least one row');

  const headers = parseCSVLine(lines[0]).map(h => h.trim());
  const quiz = { title: 'Imported Quiz', description: '', questions: [] };

  for (let i = 1; i < lines.length; i++) {
    const values = parseCSVLine(lines[i]);
    if (values.every(v => v.trim() === '')) continue;

    const row = Object.create(null);
    headers.forEach((h, idx) => {
      if (h) row[h] = (values[idx] ?? '').trim();
    });

    const q = {
      id: row.id || `q${quiz.questions.length + 1}`,
      type: row.type || 'multiple_choice',
      question: row.question || '',
      explanation: row.explanation || '',
      points: row.points ? (Number.isFinite(Number(row.points)) ? Number(row.points) : NaN) : 1
    };

    if (q.type === 'multiple_choice' || q.type === 'multiple_select') {
      if (row.options) {
        q.options = row.options.split(';').map(s => s.trim()).filter(Boolean);
      } else {
        q.options = [];
        let optNum = 1;
        while (row[`option${optNum}`]) {
          q.options.push(row[`option${optNum}`].trim());
          optNum++;
        }
      }

      if (q.type === 'multiple_choice') {
        q.correct = parseStrictInt(row.correct);
      } else {
        q.correct = (row.correct || '')
          .split(',')
          .map(s => parseStrictInt(s))
          .filter(n => !Number.isNaN(n));
      }
    } else if (q.type === 'open_ended') {
      q.expected_keywords = (row.keywords || row.expected_keywords || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
    }

    quiz.questions.push(q);
  }

  return quiz;
}

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      result.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

async function main() {
  const args = process.argv.slice(2);
  const fromIdx = args.indexOf('--from');
  const inputIdx = args.indexOf('--input');
  const outputIdx = args.indexOf('--output');

  const getFlagValue = (idx) => {
    if (idx === -1 || !args[idx + 1] || args[idx + 1].startsWith('-')) return null;
    return args[idx + 1];
  };

  const format = getFlagValue(fromIdx);
  const inputArg = getFlagValue(inputIdx);
  const outputArg = getFlagValue(outputIdx);

  if (!format || !inputArg || !outputArg) {
    console.error('Usage: node convert-to-quiz.js --from md|csv --input file --output file');
    process.exit(1);
  }

  const inputPath = resolve(process.cwd(), inputArg);
  const outputPath = resolve(process.cwd(), outputArg);

  try {
    const content = await readFile(inputPath, 'utf-8');
    let quiz;

    if (format === 'md') {
      quiz = parseMarkdown(content);
    } else if (format === 'csv') {
      quiz = parseCSV(content);
    } else {
      throw new Error('Format must be md or csv');
    }

    const { valid, errors } = validateQuiz(quiz);
    if (!valid) {
      console.error('❌ Converted quiz has validation errors:');
      errors.forEach(e => console.error(`  - ${e}`));
      process.exit(1);
    }

    await mkdir(dirname(outputPath), { recursive: true });
    await writeFile(outputPath, JSON.stringify(quiz, null, 2) + '\n', 'utf-8');
    console.log(`✅ Converted ${quiz.questions.length} questions to ${outputPath}`);
  } catch (e) {
    console.error(`❌ Error: ${e.message}`);
    process.exit(1);
  }
}

main();