'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const vm = require('node:vm');

// Exercise the definitions actually embedded in the single-file app.
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const start = html.indexOf('var __defs = {}');
const runtime = html.slice(start, html.indexOf('__defs["core/rng.js"]', start));
const definitions = [
  'core/rng.js', 'puzzles/content.js', 'puzzles/wordsearch.js',
  'puzzles/maze.js', 'pdf-engine.js', 'layout/draw.js'
].map(name => {
  const i = html.indexOf('__defs[' + JSON.stringify(name) + ']');
  const j = html.indexOf('\n__defs[', i);
  assert.ok(i >= 0 && j > i, name);
  return html.slice(i, j);
});
const load = vm.runInNewContext(runtime + definitions.join('\n') + '\n__req', { TextEncoder });
const ws = load('puzzles/wordsearch.js');
const mz = load('puzzles/maze.js');
const { drawWordSearchGrid } = load('layout/draw.js');
const words = ['SUN', 'MOON', 'SKY', 'RAY', 'DAY', 'SEA'];

function capsules(puzzle) {
  let count = 0;
  const font = { capHeightAt: size => size * 0.7 };
  const page = { rect() {}, text() {}, capsule() { count++; } };
  drawWordSearchGrid(page, { regular: font, bold: font }, 0, 0, 120, puzzle, { solution: true });
  return count;
}

test('paper-5 keeps the original grid and marks both MOON paths', () => {
  const puzzle = ws.generateWordSearch('paper-5', words, 12, ['E', 'S']);
  assert.equal(puzzle.grid.join('/'), 'LJSDAYCWLFMB/AMWRYEFWGNKO/PBUFTPFMLECH/UHRYBTMOONBB/RHASDIAOMNHS/NISITTONKLAK/LWUJNGSTSUUW/PGDOSUYJELAP/JCBRIRKCMJDE/SUNDGURHDMGS/JBWSAIAMBOAE/DRSKYOYPPOBA');
  assert.equal(puzzle.words.length, 6);
  assert.equal(capsules(puzzle), 7);
  assert.equal(ws.verifyWordSearch(puzzle, words).ok, true);
  puzzle.placements = puzzle.placements.filter(p => !(p.word === 'MOON' && p.dir === 'E'));
  assert.equal(ws.verifyWordSearch(puzzle, words).ok, false);
});

test('palindromes and reversed pairs share a single mark on a segment', () => {
  const puzzle = {
    size: 3, grid: ['POP', 'RAY', 'XXX'], words: ['POP', 'RAY', 'YAR'],
    directions: ['E', 'W'], unplaced: [],
    placements: [
      { word: 'POP', r: 0, c: 0, dir: 'E' },
      { word: 'RAY', r: 1, c: 0, dir: 'E' },
      { word: 'YAR', r: 1, c: 2, dir: 'W' }
    ]
  };
  assert.equal(ws.verifyWordSearch(puzzle).ok, true);
  assert.equal(capsules(puzzle), 2);
  puzzle.placements.push({ word: 'POP', r: 0, c: 2, dir: 'W' });
  assert.equal(ws.verifyWordSearch(puzzle).ok, false);
});

test('an independent scan agrees on all permitted directions and overlaps', () => {
  const vectors = { E: [0,1], S: [1,0], W: [0,-1], N: [-1,0], SE: [1,1], NE: [-1,1], SW: [1,-1], NW: [-1,-1] };
  const names = [...words, 'STAR', 'STARFISH', 'FISH', 'OWL', 'OWL'];
  for (const directions of Object.values(ws.DIRECTION_SETS)) {
    for (let seed = 0; seed < 100; seed++) {
      const puzzle = ws.generateWordSearch('paper-' + seed, names, 12, directions);
      assert.equal(ws.verifyWordSearch(puzzle, names).ok, true);
      assert.equal(puzzle.words.length, new Set(names).size);
      const expected = new Set();
      for (const word of new Set(names)) for (const dir of directions) {
        const [dy, dx] = vectors[dir];
        for (let r = 0; r < 12; r++) for (let c = 0; c < 12; c++) {
          if (puzzle.grid[r][c] !== word[0]) continue;
          if ([...word].every((letter, i) => puzzle.grid[r + dy*i]?.[c + dx*i] === letter)) {
            expected.add([word, dir, r, c].join(':'));
          }
        }
      }
      assert.equal(puzzle.placements.length, expected.size);
      for (const p of puzzle.placements) assert.ok(expected.delete([p.word, p.dir, p.r, p.c].join(':')));
    }
  }
});

test('word lists, placements, unplaced words and directions must agree', () => {
  const names = ['STAR', 'ELEPHANT'];
  const puzzle = ws.generateWordSearch('tiny', names, 6, ['S']);
  assert.equal(ws.verifyWordSearch(puzzle, names).ok, true);
  assert.equal(puzzle.unplaced[0].word, 'ELEPHANT');
  for (const patch of [{ words: [] }, { unplaced: [] }, { directions: ['bad'] },
    { placements: [{ ...puzzle.placements[0], dir: 'bad' }] },
    { placements: [{ ...puzzle.placements[0], c: 7 }] }]) {
    assert.equal(ws.verifyWordSearch({ ...puzzle, ...patch }, names).ok, false);
  }
});

test('both maze algorithms retain valid rectangular mazes', () => {
  for (const algorithm of ['backtracker', 'kruskal']) for (let i = 0; i < 100; i++) {
    const m = mz.generateMaze('book-' + i, 5 + i % 9, 7 + i % 16, algorithm);
    assert.equal(mz.verifyMaze(m).ok, true);
  }
});

test('one-sided north or west openings never pass verification', () => {
  for (const dir of [mz.N, mz.W]) {
    const m = mz.generateMaze('paper', 5, 5, 'kruskal');
    const index = m.cells.findIndex((v, i) => (dir === mz.N ? i >= 5 : i % 5 > 0) && !(v & dir));
    assert.ok(index >= 0);
    m.cells[index] |= dir;
    assert.equal(mz.verifyMaze(m).ok, false);
  }
});

test('invalid walls, entry and truncated solutions fail verification', () => {
  const m = mz.generateMaze('paper', 6, 8, 'backtracker');
  for (const patch of [{ cells: m.cells.slice(1) }, { entry: { r: 0, c: -1 } },
    { solution: m.solution.slice(1) }, { cells: [16, ...m.cells.slice(1)] }]) {
    assert.equal(mz.verifyMaze({ ...m, ...patch }).ok, false);
  }
});
