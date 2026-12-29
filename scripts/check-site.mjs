#!/usr/bin/env node
// Zero-dependency checks for the static site.
// Run: node scripts/check-site.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE = 'https://perrylink.github.io';
const EXPECTED = {
  checkers: 53,
  plugins: 263,
  newerComplianceTools: 9,
  otherPlugins: 254,
  catalogEntries: 316,
  licenses: 316,
  apache: 297,
  mit: 19,
};
const NEWER_COMPLIANCE_TOOLS = [
  'dsh-bid-health-check',
  'dsh-canteen-retention-check',
  'dsh-construction-doc-check',
  'dsh-excel-reconcile',
  'dsh-invoice-ledger',
  'dsh-payroll-audit',
  'dsh-safety-ledger-check',
  'dsh-table-ingest',
  'dsh-tender-requirements',
];

const errors = [];
const addError = (message) => errors.push(message);

function readFile(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

function walk(dir = '', out = []) {
  for (const entry of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    if (entry.name === '.git') continue;
    const rel = dir ? `${dir}/${entry.name}` : entry.name;
    if (entry.isDirectory()) walk(rel, out);
    else if (entry.isFile()) out.push(rel);
  }
  return out;
}

function stripHashAndQuery(value) {
  return value.split('#', 1)[0].split('?', 1)[0];
}

function resolveLocal(fromFile, href) {
  const raw = href.trim();
  if (!raw || raw.startsWith('#') || raw.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(raw)) return null;
  let decoded;
  try {
    decoded = decodeURIComponent(stripHashAndQuery(raw));
  } catch {
    return { broken: true, reason: `invalid URL encoding: ${href}` };
  }
  if (!decoded) return null;
  const fromDir = path.dirname(path.join(ROOT, fromFile));
  const target = decoded.startsWith('/') ? path.join(ROOT, decoded) : path.resolve(fromDir, decoded);
  if (!target.startsWith(ROOT + path.sep) && target !== ROOT) {
    return { broken: true, reason: `escapes site root: ${href}` };
  }
  const candidates = [];
  if (decoded.endsWith('/')) candidates.push(path.join(target, 'index.html'));
  else {
    candidates.push(target);
    if (!path.extname(target)) candidates.push(path.join(target, 'index.html'));
  }
  for (const candidate of candidates) {
    try {
      const stat = fs.statSync(candidate);
      if (stat.isFile()) return null;
      if (stat.isDirectory() && fs.existsSync(path.join(candidate, 'index.html'))) return null;
    } catch {}
  }
  return { broken: true, reason: `target does not exist: ${href}` };
}

function pageUrlPath(url) {
  const parsed = new URL(url);
  if (parsed.origin !== SITE) return null;
  return parsed.pathname;
}

function urlPathToFile(pathname) {
  let p = decodeURIComponent(pathname);
  if (p.endsWith('/')) p += 'index.html';
  return p.replace(/^\/+/, '');
}

function findSoftwareVersions(value, out = []) {
  if (Array.isArray(value)) {
    for (const item of value) findSoftwareVersions(item, out);
  } else if (value && typeof value === 'object') {
    if (value['@type'] === 'SoftwareApplication' && typeof value.softwareVersion === 'string') {
      out.push(value.softwareVersion);
    }
    for (const item of Object.values(value)) findSoftwareVersions(item, out);
  }
  return out;
}

const catalog = JSON.parse(readFile('catalog.json'));

// --- catalogue counts and policy invariants ------------------------------
if (catalog.checkers?.length !== EXPECTED.checkers) {
  addError(`catalog.checkers = ${catalog.checkers?.length}, expected ${EXPECTED.checkers}`);
}
if (catalog.plugins?.length !== EXPECTED.plugins) {
  addError(`catalog.plugins = ${catalog.plugins?.length}, expected ${EXPECTED.plugins}`);
}
const newer = (catalog.plugins || []).filter((p) => NEWER_COMPLIANCE_TOOLS.includes(p.slug));
if (newer.length !== EXPECTED.newerComplianceTools) {
  addError(`catalog newer compliance tools = ${newer.length}, expected ${EXPECTED.newerComplianceTools}`);
}
if ((catalog.plugins?.length || 0) - newer.length !== EXPECTED.otherPlugins) {
  addError(`catalog other plugins = ${(catalog.plugins?.length || 0) - newer.length}, expected ${EXPECTED.otherPlugins}`);
}
if ((catalog.checkers?.length || 0) + (catalog.plugins?.length || 0) !== EXPECTED.catalogEntries) {
  addError(`catalog entries = ${(catalog.checkers?.length || 0) + (catalog.plugins?.length || 0)}, expected ${EXPECTED.catalogEntries}`);
}
const counts = catalog.generated?.counts || {};
for (const [key, expected] of [
  ['catalogEntries', EXPECTED.catalogEntries],
  ['checkers', EXPECTED.checkers],
  ['pluginEntries', EXPECTED.plugins],
  ['plugins', EXPECTED.plugins],
]) {
  if (counts[key] !== expected) addError(`catalog.generated.counts.${key} = ${counts[key]}, expected ${expected}`);
}
const ALLOWED_LICENSES = new Set(['Apache-2.0', 'MIT']);
for (const list of [catalog.checkers || [], catalog.plugins || []]) {
  const bad = list.filter((p) => !ALLOWED_LICENSES.has(p.license));
  if (bad.length) addError(`${bad.length} catalog entries have a licence other than Apache-2.0 or MIT`);
}
for (const [key, expected] of [['Apache-2.0', EXPECTED.apache], ['MIT', EXPECTED.mit]]) {
  if (counts.licenses?.[key] !== expected) {
    addError(`catalog.generated.counts.licenses[${key}] = ${counts.licenses?.[key]}, expected ${expected}`);
  }
}
if ((catalog.checkers?.length || 0) + (catalog.plugins?.length || 0) !== EXPECTED.licenses) {
  addError(`catalog licence count = ${(catalog.checkers?.length || 0) + (catalog.plugins?.length || 0)}, expected ${EXPECTED.licenses}`);
}

// --- JSON parse ------------------------------------------------------------
const files = walk();
for (const file of files.filter((f) => f.endsWith('.json'))) {
  try {
    JSON.parse(readFile(file));
  } catch (error) {
    addError(`${file}: invalid JSON (${error.message})`);
  }
}

// --- HTML link/JSON-LD checks + version checks ----------------------------
const htmlFiles = files.filter((f) => f.endsWith('.html'));
for (const file of htmlFiles) {
  const text = readFile(file);
  for (const match of text.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try {
      JSON.parse(match[1]);
    } catch (error) {
      addError(`${file}: invalid JSON-LD (${error.message})`);
    }
  }
  for (const match of text.matchAll(/\b(?:href|src)="([^"]*)"/g)) {
    const result = resolveLocal(file, match[1]);
    if (result?.broken) addError(`${file}: ${result.reason}`);
  }
}

for (const [kind, entries] of [['checkers', catalog.checkers || []], ['plugins', catalog.plugins || []]]) {
  for (const entry of entries) {
    const pathname = pageUrlPath(entry.url);
    if (!pathname) {
      addError(`catalog ${kind} entry ${entry.slug || entry.name || entry.npm}: URL is not ${SITE}`);
      continue;
    }
    const file = urlPathToFile(pathname);
    if (!fs.existsSync(path.join(ROOT, file))) {
      addError(`catalog ${kind} page missing: ${file}`);
      continue;
    }
    const text = readFile(file);
    const meta = text.match(/<meta name="description" content="([^"]*)"/);
    if (!meta || !meta[1].includes(entry.version)) {
      addError(`${file}: meta description does not include catalog version ${entry.version}`);
    }
    if (!text.includes(`<dt>Version</dt><dd>${entry.version}`) && !text.includes(`<dt>版本</dt><dd>${entry.version}`)) {
      addError(`${file}: visible version does not match catalog version ${entry.version}`);
    }
    const jsonLdVersions = [];
    for (const match of text.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      findSoftwareVersions(JSON.parse(match[1]), jsonLdVersions);
    }
    if (!jsonLdVersions.includes(entry.version)) {
      addError(`${file}: JSON-LD softwareVersion does not match catalog version ${entry.version}`);
    }
  }
}

// --- plugin index count/list checks ---------------------------------------
const pluginIndex = readFile('plugins/index.html');
const pluginIndexJson = [...pluginIndex.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
  .map((m) => JSON.parse(m[1]))
  .flatMap((v) => (v['@graph'] || [v]))
  .find((node) => node['@type'] === 'ItemList');
if (!pluginIndexJson) {
  addError('plugins/index.html: missing ItemList JSON-LD');
} else {
  if (pluginIndexJson.numberOfItems !== EXPECTED.plugins) {
    addError(`plugins/index.html: ItemList numberOfItems = ${pluginIndexJson.numberOfItems}, expected ${EXPECTED.plugins}`);
  }
  if ((pluginIndexJson.itemListElement || []).length !== EXPECTED.plugins) {
    addError(`plugins/index.html: ItemList has ${pluginIndexJson.itemListElement?.length} items, expected ${EXPECTED.plugins}`);
  }
}
const tbody = pluginIndex.match(/<tbody>([\s\S]*?)<\/tbody>/)?.[1] || '';
const rows = [...tbody.matchAll(/<tr>/g)].length;
if (rows !== EXPECTED.plugins) addError(`plugins/index.html: table has ${rows} rows, expected ${EXPECTED.plugins}`);
for (const slug of NEWER_COMPLIANCE_TOOLS) {
  if (!pluginIndex.includes(`href="../plugins/${slug}/"`)) addError(`plugins/index.html: missing link to ${slug}`);
  if (!pluginIndex.includes(`<h3><a href="../plugins/${slug}/">`)) {
    // the table alone is not enough: ensure the page has a card for the entry
    addError(`plugins/index.html: missing card for ${slug}`);
  }
}
for (const file of htmlFiles.filter((f) => /^plugins\/[^/]+\/index\.html$/.test(f))) {
  if (!readFile(file).includes('All 263 non-checker plugins')) {
    addError(`${file}: missing "All 263 non-checker plugins" label`);
  }
}

// --- homepage count checks ------------------------------------------------
const homeChecks = [
  ['index.html', '<dt>Compliance checkers</dt><dd>53</dd>'],
  ['index.html', '<dt>Other plugins</dt><dd>254</dd>'],
  ['index.html', '<dt>Newer compliance tools</dt><dd>9</dd>'],
  ['index.html', '<dt>Catalogue entries</dt><dd>316</dd>'],
  ['index.html', '<dt>Licences</dt><dd>Apache-2.0 (297), MIT (19)</dd>'],
  ['zh/index.html', '<dt>核查插件</dt><dd>53 个</dd>'],
  ['zh/index.html', '<dt>其他插件</dt><dd>254 个</dd>'],
  ['zh/index.html', '<dt>新合规工具</dt><dd>9 个</dd>'],
  ['zh/index.html', '<dt>名册条目</dt><dd>316 个</dd>'],
  ['zh/index.html', '<dt>许可</dt><dd>Apache-2.0（297 个）+ MIT（19 个）</dd>'],
];
for (const [file, expected] of homeChecks) {
  if (!readFile(file).includes(expected)) addError(`${file}: missing count row ${expected}`);
}

// --- sitemap --------------------------------------------------------------
let sitemap;
try {
  sitemap = readFile('sitemap.xml');
} catch {
  addError('sitemap.xml missing');
}
if (sitemap) {
  const locs = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const seen = new Set();
  for (const loc of locs) {
    if (seen.has(loc)) addError(`sitemap.xml: duplicate URL ${loc}`);
    seen.add(loc);
    let url;
    try { url = new URL(loc); } catch { addError(`sitemap.xml: invalid URL ${loc}`); continue; }
    if (url.origin !== SITE) { addError(`sitemap.xml: unexpected origin ${loc}`); continue; }
    const file = urlPathToFile(url.pathname);
    if (!fs.existsSync(path.join(ROOT, file))) addError(`sitemap.xml: URL points at missing file ${file}`);
  }
  const urls = new Set(locs.map((loc) => new URL(loc).pathname));
  // Every primary (non-dsh-plugins) HTML page must be in the sitemap.
  for (const file of htmlFiles) {
    if (file.startsWith('dsh-plugins/')) continue;
    let pathname;
    if (file === 'index.html') pathname = '/';
    else if (file.endsWith('/index.html')) pathname = `/${file.slice(0, -'index.html'.length)}`;
    else pathname = `/${file}`;
    if (!urls.has(pathname)) addError(`sitemap.xml: missing primary page ${pathname}`);
  }
}

// --- report ----------------------------------------------------------------
if (errors.length) {
  console.error(`Site check failed with ${errors.length} error(s):`);
  for (const error of errors) console.error(`- ${error}`);
  process.exit(1);
}
console.log(`Site check OK: ${EXPECTED.checkers} checkers, ${EXPECTED.plugins} non-checker plugins (${EXPECTED.otherPlugins} other plugins + ${EXPECTED.newerComplianceTools} newer compliance tools), ${EXPECTED.catalogEntries} catalogue entries, ${EXPECTED.apache} Apache-2.0 + ${EXPECTED.mit} MIT, ${htmlFiles.length} HTML pages, ${files.filter((f) => f.endsWith('.json')).length} JSON files, links resolved, versions matched, sitemap covers all primary pages.`);
