'use strict';

// Exercise the fonts, metrics, page layout and writer shipped in index.html.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('var __defs = {}');
const source = html.slice(start, html.indexOf('__defs["ui/app.js"]', start));
const load = vm.runInNewContext(source + '\n__req', { TextEncoder, TextDecoder, Uint8Array });
const { PDFFont, PDFDocument } = load('pdf-engine.js');
const { pageToSvg } = load('render-svg.js');
const { printIssues } = load('layout/print-text.js');
const book = load('layout/book.js');
const cover = load('layout/cover.js');
const [, regular, bold] = html.match(/window\.PC_FONTS = \{ regular: "([^"]+)", bold: "([^"]+)"/);
const bytes = { regular: Buffer.from(regular, 'base64'), bold: Buffer.from(bold, 'base64') };
const fonts = { regular: new PDFFont('F1', bytes.regular), bold: new PDFFont('F2', bytes.bold) };
const maze = { seed: 'test-1', sections: [{ type: 'maze', count: 1, difficulty: 'easy' }] };

function issues(cfg, options) {
  return Array.from(printIssues(book.normalizeConfig(cfg), fonts, options), p => p.id);
}

test('unsupported page text never reaches SVG or PDF as a replacement question mark', () => {
  const doc = new PDFDocument();
  doc.addFont('regular', bytes.regular);
  const page = doc.addPage(432, 648);
  for (const [text, code] of [['Study 日本', '65E5'], ['🦉', '1F989'], ['a\u200Bb', '200B'], ['\u0000', '0000']]) {
    const problems = printIssues(book.normalizeConfig({ title: text }), fonts);
    assert.equal(problems[0].id, 'fTitle');
    assert.ok(problems[0].message.includes('U+' + code));
    assert.throws(() => page.text(text, 24, 100), /PDF font cannot print/);
  }
  assert.equal(page.ops.length, 0);
  page.text('?', 24, 100);
  assert.ok(Buffer.from(doc.saveSync()).includes('(?) Tj'));
  page.ops[0].s = '日本';
  assert.throws(() => doc.saveSync(), /U\+65E5/);
});

test('even an encodable character needs a glyph in the selected embedded face', () => {
  const font = new PDFFont('F2', bytes.bold);
  font.glyphs[65] = 0; // simulate a subset lacking A
  assert.equal(font.unsupported('A?').join(''), 'A');
  assert.throws(() => font.widthOf('A', 12), /U\+0041/);
  assert.equal(fonts.regular.unsupported('A?').length, 0);
});

test('only printed fields count, including an optional Book ID and back cover', () => {
  const invalid = { title: '日本', author: '🦉', subtitle: '星', copyrightNote: '注', seed: '種' };
  assert.deepEqual(issues(invalid), ['fTitle', 'fAuthor', 'fSubtitle', 'fNote', 'fSeed']);
  assert.deepEqual(issues({ ...invalid, layout: 'worksheet' }), []);
  assert.deepEqual(issues({ ...invalid, frontMatter: { title: false }, showBookId: false }), ['fTitle', 'fAuthor', 'fNote']);
  assert.deepEqual(issues({ ...invalid, frontMatter: { copyright: false } }), ['fTitle', 'fAuthor', 'fSubtitle']);
  assert.deepEqual(issues(invalid, { blurb: '裏' }), ['fTitle', 'fSubtitle', 'fAuthor', 'cBlurb']);
  assert.deepEqual(issues({ author: 'µ' }), []);
  assert.deepEqual(issues({ author: 'µ' }, {}), ['fAuthor']); // uppercase Greek Mu is outside WinAnsi
  assert.deepEqual(issues({ copyrightNote: 'Line one\nLine two\t© 2026' }), []);
  assert.deepEqual(issues({}, { blurb: 'Line one\r\nLine two' }), []);
});

test('a valid retry produces matching title text, punctuation and watermarked PDFs', () => {
  const cfg = { ...maze, title: 'Café?', subtitle: '“Water” — 10 €', author: 'Zoë' };
  const plan = book.planBook(cfg, fonts);
  assert.deepEqual(issues(cfg), []);
  const { doc } = book.renderBook(plan, bytes, { watermark: true });
  const svg = pageToSvg(doc.pages[0], {});
  assert.match(svg, />Café\?<\/text>/);
  assert.ok(svg.includes(cfg.subtitle));
  const pdf = Buffer.from(doc.saveSync()).toString('latin1');
  assert.ok(pdf.includes('(Caf\\351?) Tj'));
  assert.ok(pdf.includes('(\\223Water\\224 \\227 10 \\200) Tj'));
  assert.ok(pdf.includes('FREE TRIAL PROOF'));
  assert.throws(() => cover.renderCover(plan, bytes, { blurb: 'Test 🦉', watermark: true }), /U\+1F989/);
  const retry = cover.renderCover(plan, bytes, { blurb: 'New text?', watermark: true });
  assert.ok(Buffer.from(retry.doc.saveSync()).includes('(New text?) Tj'));
});

test('custom titles follow the selected word theme and changes to category hints', () => {
  const options = { customTitle: '星', customWords: 'SUN\nMOON\nSKY\nDAY', hintMode: 'category' };
  const section = { type: 'scramble', difficulty: 'easy', count: 1, options };
  const cfg = { ...maze, sections: [section] };
  function plannedIssues(input) {
    const plan = book.planBook(input, fonts);
    return Array.from(printIssues({ ...plan.cfg, sections: plan.sections }, fonts), p => p.id);
  }
  assert.deepEqual(plannedIssues(cfg), ['wordTitle0']);
  assert.deepEqual(plannedIssues({ ...maze, sections: [{ ...section, type: 'wordsearch' }] }), ['wordTitle0']);
  const fallback = { ...section, options: { ...options, customWords: 'SUN' } };
  assert.deepEqual(plannedIssues({ ...maze, sections: [fallback] }), []);
  options.hintMode = 'first';
  assert.deepEqual(plannedIssues(cfg), []);
  options.hintMode = 'category';
  for (const title of ['Morning', 'Evening']) {
    options.customTitle = title;
    const plan = book.planBook(cfg, fonts);
    assert.equal(plan.sections[0].items[0].data.category, title);
  }
});
