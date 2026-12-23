#!/usr/bin/env node
/**
 * Validates a STADIUM_RULES CSV file against the Fans Support Guide schema
 * and optionally exports clean CSV/TSV files or copies real-tab TSV to the clipboard.
 *
 * Usage:
 *   node .agents/skills/stadium-rules/scripts/validate_rules_csv.mjs <csv-path> [options]
 *
 * Options:
 *   --tsv                 Print tab-separated output to stdout
 *   --no-header           Omit the header row from stdout/file/clipboard exports
 *   --out-csv <path>      Write normalized RFC-4180 UTF-8 CSV to <path>
 *   --out-tsv <path>      Write UTF-8 TSV (real tabs) to <path>
 *   --clipboard           Copy UTF-8 TSV (real tabs) directly to system clipboard
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

const EXPECTED_HEADERS = ['rules_id', 'section', 'order', 'icon', 'text', 'url'];
const VALID_SECTIONS = new Set([
  'header',
  'prohibited',
  'permitted',
  'bag_rules',
  'flag_rules',
  'disclaimer',
  'official_link'
]);
const RULES_ID_REGEX = /^[A-Z0-9_]+$/;

function printUsage() {
  console.error(
    'Usage: node validate_rules_csv.mjs <csv-path> [--tsv] [--no-header] [--out-csv <path>] [--out-tsv <path>] [--clipboard]'
  );
}

function parseArgs(argv) {
  const options = {
    csvPath: null,
    emitTsv: false,
    noHeader: false,
    outCsv: null,
    outTsv: null,
    copyClipboard: false
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === '--tsv') {
      options.emitTsv = true;
    } else if (arg === '--no-header') {
      options.noHeader = true;
    } else if (arg === '--clipboard') {
      options.copyClipboard = true;
    } else if (arg === '--out-csv') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) {
        throw new Error('Missing file path after --out-csv.');
      }
      options.outCsv = value;
    } else if (arg.startsWith('--out-csv=')) {
      const value = arg.slice('--out-csv='.length);
      if (!value) {
        throw new Error('Missing file path for --out-csv=.');
      }
      options.outCsv = value;
    } else if (arg === '--out-tsv') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) {
        throw new Error('Missing file path after --out-tsv.');
      }
      options.outTsv = value;
    } else if (arg.startsWith('--out-tsv=')) {
      const value = arg.slice('--out-tsv='.length);
      if (!value) {
        throw new Error('Missing file path for --out-tsv=.');
      }
      options.outTsv = value;
    } else if (arg.startsWith('--')) {
      throw new Error(`Unknown option: ${arg}`);
    } else if (!options.csvPath) {
      options.csvPath = arg;
    } else {
      throw new Error(`Unexpected positional argument: ${arg}`);
    }
  }

  return options;
}

function parseCSV(text) {
  const result = [];
  let row = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    const nextChar = text[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      row.push(current.trim());
      current = '';
    } else if ((char === '\r' || char === '\n') && !inQuotes) {
      if (current !== '' || row.length > 0) {
        row.push(current.trim());
        result.push(row);
        current = '';
        row = [];
      }
      if (char === '\r' && nextChar === '\n') {
        i++;
      }
    } else {
      current += char;
    }
  }

  if (current !== '' || row.length > 0) {
    row.push(current.trim());
    result.push(row);
  }

  if (inQuotes) {
    throw new Error('Unclosed double quote detected in CSV input.');
  }

  return result;
}

function serializeCsvCell(cell) {
  if (/[",\r\n]/.test(cell)) {
    return `"${cell.replace(/"/g, '""')}"`;
  }
  return cell;
}

function buildCsv(rows, { noHeader }) {
  const startIndex = noHeader ? 1 : 0;
  return rows
    .slice(startIndex)
    .map((cols) => cols.map(serializeCsvCell).join(','))
    .join('\n');
}

function buildTsv(rows, { noHeader }) {
  const startIndex = noHeader ? 1 : 0;
  return rows
    .slice(startIndex)
    .map((cols) =>
      cols.map((cell) => cell.replace(/\t/g, ' ').replace(/\r?\n/g, ' ')).join('\t')
    )
    .join('\n');
}

function writeUtf8File(targetPath, content) {
  const resolved = resolve(targetPath);
  mkdirSync(dirname(resolved), { recursive: true });
  writeFileSync(resolved, content ? `${content}\n` : '', 'utf8');
  return resolved;
}

function copyTextToClipboard(text) {
  if (process.platform === 'win32') {
    const tempDir = mkdtempSync(join(tmpdir(), 'stadium-rules-clip-'));
    const tempFile = join(tempDir, 'clipboard.tsv');
    try {
      // UTF-8 BOM guarantees lossless emoji/accent decoding in Windows PowerShell 5.1.
      writeFileSync(tempFile, `\uFEFF${text}`, 'utf8');
      const res = spawnSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          'Get-Content -LiteralPath $env:STADIUM_RULES_CLIP_FILE -Raw -Encoding UTF8 | Set-Clipboard'
        ],
        {
          env: { ...process.env, STADIUM_RULES_CLIP_FILE: tempFile },
          encoding: 'utf8'
        }
      );
      if (res.error) {
        return { ok: false, reason: res.error.message };
      }
      if (res.status !== 0) {
        const stderr = (res.stderr || '').trim();
        return { ok: false, reason: stderr || `powershell exited with code ${res.status}` };
      }
      return { ok: true };
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  }

  if (process.platform === 'darwin') {
    const res = spawnSync('pbcopy', [], { input: text, encoding: 'utf8' });
    if (res.error || res.status !== 0) {
      return { ok: false, reason: res.error?.message || (res.stderr || '').trim() || 'pbcopy failed' };
    }
    return { ok: true };
  }

  for (const [cmd, cmdArgs] of [
    ['wl-copy', []],
    ['xclip', ['-selection', 'clipboard']]
  ]) {
    const res = spawnSync(cmd, cmdArgs, { input: text, encoding: 'utf8' });
    if (!res.error && res.status === 0) {
      return { ok: true };
    }
  }

  return { ok: false, reason: 'No clipboard utility found (tried wl-copy and xclip).' };
}

function isSafeHttpUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

let options;
try {
  options = parseArgs(process.argv.slice(2));
} catch (err) {
  console.error(`Error: ${err.message}`);
  printUsage();
  process.exit(2);
}

if (!options.csvPath) {
  printUsage();
  process.exit(2);
}

const fullPath = resolve(options.csvPath);
const rawText = readFileSync(fullPath, 'utf8').replace(/^\uFEFF/, '');
const rows = parseCSV(rawText);

const errors = [];
const warnings = [];

if (rows.length < 2) {
  errors.push('CSV must include a header row and at least one data row.');
}

const header = rows[0] || [];
if (
  header.length !== EXPECTED_HEADERS.length ||
  EXPECTED_HEADERS.some((col, idx) => (header[idx] || '').toLowerCase() !== col)
) {
  errors.push(
    `Invalid header row. Expected: ${EXPECTED_HEADERS.join(',')} | Got: ${header.join(',')}`
  );
}

const seenOrderKeys = new Set();
const seenTextKeys = new Set();
const countsByRulesId = new Map();

for (let i = 1; i < rows.length; i++) {
  const lineNum = i + 1;
  const cols = rows[i];

  if (cols.length !== 6) {
    errors.push(`Row ${lineNum}: expected 6 columns, got ${cols.length}.`);
    continue;
  }

  const [rulesId, sectionRaw, orderRaw, icon, text, url] = cols;
  const section = sectionRaw.toLowerCase();

  if (!rulesId || !RULES_ID_REGEX.test(rulesId)) {
    errors.push(`Row ${lineNum}: invalid rules_id "${rulesId}" (use UPPERCASE_WITH_UNDERSCORES).`);
  }

  if (!VALID_SECTIONS.has(section)) {
    errors.push(`Row ${lineNum}: invalid section "${sectionRaw}".`);
  }

  const order = Number(orderRaw);
  if (!Number.isInteger(order) || order < 1) {
    errors.push(`Row ${lineNum}: order must be a positive integer, got "${orderRaw}".`);
  }

  if (!text) {
    errors.push(`Row ${lineNum}: text cannot be empty.`);
  } else if (/<[a-z][\s\S]*>/i.test(text)) {
    warnings.push(`Row ${lineNum}: text appears to contain HTML tags; plain text is required.`);
  }

  if (section === 'official_link') {
    if (!url || !isSafeHttpUrl(url)) {
      errors.push(`Row ${lineNum}: official_link requires a valid http:// or https:// URL.`);
    }
  } else if (url) {
    warnings.push(`Row ${lineNum}: url column should be empty for section "${section}".`);
  }

  if (section !== 'disclaimer' && !icon) {
    warnings.push(`Row ${lineNum}: icon is empty for section "${section}".`);
  }

  const orderKey = `${rulesId}|${section}|${order}`;
  if (seenOrderKeys.has(orderKey)) {
    warnings.push(`Row ${lineNum}: duplicate order ${order} for ${rulesId}/${section}.`);
  }
  seenOrderKeys.add(orderKey);

  const textKey = `${rulesId}|${section}|${text.toLowerCase()}`;
  if (seenTextKeys.has(textKey)) {
    warnings.push(`Row ${lineNum}: duplicate text in ${rulesId}/${section}.`);
  }
  seenTextKeys.add(textKey);

  if (!countsByRulesId.has(rulesId)) {
    countsByRulesId.set(rulesId, {});
  }
  const sectionCounts = countsByRulesId.get(rulesId);
  sectionCounts[section] = (sectionCounts[section] || 0) + 1;
}

for (const [rulesId, counts] of countsByRulesId.entries()) {
  if (!counts.header) {
    warnings.push(`${rulesId}: missing "header" row (UI will fall back to generic stadium title).`);
  }
  if (!counts.prohibited) {
    warnings.push(`${rulesId}: no "prohibited" items defined.`);
  }
}

console.log('=== STADIUM_RULES CSV Validation ===');
console.log(`File: ${fullPath}`);
console.log(`Data rows: ${Math.max(0, rows.length - 1)}`);
console.log('Summary by rules_id:');
for (const [rulesId, counts] of countsByRulesId.entries()) {
  console.log(`  - ${rulesId}: ${JSON.stringify(counts)}`);
}

if (warnings.length > 0) {
  console.log(`\nWarnings (${warnings.length}):`);
  for (const w of warnings) console.log(`  [WARN] ${w}`);
}

if (errors.length > 0) {
  console.error(`\nErrors (${errors.length}):`);
  for (const e of errors) console.error(`  [ERROR] ${e}`);
  process.exit(1);
}

console.log('\nRESULT: VALID');

if (options.outCsv) {
  const csvContent = buildCsv(rows, { noHeader: options.noHeader });
  const writtenPath = writeUtf8File(options.outCsv, csvContent);
  console.log(`Exported CSV (${options.noHeader ? 'no header' : 'with header'}): ${writtenPath}`);
}

const tsvContent =
  options.emitTsv || options.outTsv || options.copyClipboard
    ? buildTsv(rows, { noHeader: options.noHeader })
    : null;

if (options.outTsv) {
  const writtenPath = writeUtf8File(options.outTsv, tsvContent);
  console.log(`Exported TSV (${options.noHeader ? 'no header' : 'with header'}): ${writtenPath}`);
}

if (options.copyClipboard) {
  const clipResult = copyTextToClipboard(tsvContent);
  if (clipResult.ok) {
    console.log(
      `Copied TSV (${options.noHeader ? 'no header' : 'with header'}, real tabs) to clipboard.`
    );
  } else {
    console.log(`[WARN] Could not copy TSV to clipboard: ${clipResult.reason}`);
  }
}

if (options.emitTsv) {
  console.log('\n=== TSV (Ready to paste into Google Sheets) ===');
  console.log(tsvContent);
}
