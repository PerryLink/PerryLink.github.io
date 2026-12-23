#!/usr/bin/env node
/**
 * Add manual light/dark theme toggle support ([data-theme] overrides + /theme.js)
 * across all perrylink.github.io HTML pages (excluding dsh-plugins/ which is
 * mirrored from the dsh-plugins repo). Idempotent.
 *
 * Usage:
 *   node scripts/apply-theme-toggle.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const OLD_DARK_MEDIA =
  '@media (prefers-color-scheme:dark){:root{--fg:#e8eaed;--muted:#9aa3ad;--bg:#14171a;--panel:#1c2024;--line:#2c3238;--accent:#7aa7ff;--warn:#e0b070;--err:#ff8a80}}';

const NEW_DARK_BLOCK =
  '@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){--fg:#e8eaed;--muted:#9aa3ad;--bg:#14171a;--panel:#1c2024;--line:#2c3238;--accent:#7aa7ff;--warn:#e0b070;--err:#ff8a80}}\n' +
  ':root[data-theme="dark"]{color-scheme:dark;--fg:#e8eaed;--muted:#9aa3ad;--bg:#14171a;--panel:#1c2024;--line:#2c3238;--accent:#7aa7ff;--warn:#e0b070;--err:#ff8a80}\n' +
  ':root[data-theme="light"]{color-scheme:light}\n' +
  '.theme-toggle{margin-left:auto;border:1px solid var(--line);background:var(--bg);color:var(--fg);border-radius:999px;padding:.18rem .65rem;font:inherit;font-size:.82rem;cursor:pointer}';

const SCRIPT_TAG = '<script src="/theme.js"></script>';

function walk(dir = '', out = []) {
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if (entry.name === '.git' || (dir === '' && entry.name === 'dsh-plugins')) continue;
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walk(rel, out);
    else if (entry.isFile() && entry.name.endsWith('.html')) out.push(rel);
  }
  return out;
}

const htmlFiles = walk();
let updated = 0;

for (const rel of htmlFiles) {
  const full = path.join(ROOT, rel);
  let text = fs.readFileSync(full, 'utf8');
  let next = text;

  if (next.includes(OLD_DARK_MEDIA)) {
    next = next.replace(OLD_DARK_MEDIA, NEW_DARK_BLOCK);
  }
  if (!next.includes(SCRIPT_TAG) && next.includes('</body>')) {
    next = next.replace('</body>', `${SCRIPT_TAG}\n</body>`);
  }

  if (next !== text) {
    fs.writeFileSync(full, next, 'utf8');
    updated++;
  }
}

console.log(`apply-theme-toggle: updated ${updated}/${htmlFiles.length} HTML files.`);
