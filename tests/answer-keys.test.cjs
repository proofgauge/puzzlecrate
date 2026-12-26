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
  'core/rng.js', 'puzzles/sudoku.js', 'puzzles/content.js', 'puzzles/wordsearch.js',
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

const sudoku = load('puzzles/sudoku.js');

test('Sudoku verification rejects out-of-range, sparse and contradictory grids', () => {
  const valid = sudoku.generateSudoku('paper-5', 'medium');
  const invalid = valid.solution.map(n => n === 9 ? 10 : n);
  assert.equal(sudoku.verifySudoku({ puzzle: invalid, solution: invalid }).ok, false);
  assert.equal(sudoku.countSolutions(invalid).count, 0);
  assert.equal(sudoku.solvableBySingles(Array(81).fill(1)), false);
  const holes = valid.puzzle.slice();
  delete holes[6];
  for (const puzzle of [null, [], holes, valid.puzzle.concat(0),
    ...['2', 1.1, NaN, -1, 100].map(v => [v, ...valid.puzzle.slice(1)])]) {
    assert.equal(sudoku.verifySudoku({ ...valid, puzzle }).ok, false);
    assert.equal(sudoku.solvableBySingles(puzzle), false);
  }
  assert.equal(sudoku.verifySudoku(null).ok, false);
  assert.equal(sudoku.verifySudoku({ ...valid, clues: valid.clues - 1 }).ok, false);
  assert.equal(sudoku.verifySudoku({ ...valid, solution: invalid }).ok, false);
});

test('ambiguous and conflicting Sudoku clues fail verification', () => {
  const { solution } = sudoku.generateSudoku('paper-3', 'easy');
  const ambiguous = solution.map(n => n <= 2 ? 0 : n);
  assert.equal(sudoku.countSolutions(ambiguous).count, 2);
  assert.equal(sudoku.verifySudoku({ puzzle: ambiguous, solution }).ok, false);
  const puzzle = solution.slice();
  puzzle[1] = puzzle[0];
  assert.equal(sudoku.countSolutions(puzzle).count, 0);
  assert.equal(sudoku.verifySudoku({ puzzle, solution }).ok, false);
});

// Use row, column and box sets to independently enumerate up to two solutions.
function enumerate(board) {
  const cells = Array.from(board);
  const groups = Array.from({ length: 27 }, () => new Set());
  function units(i) {
    const r = Math.floor(i / 9), c = i % 9;
    return [groups[r], groups[9 + c], groups[18 + Math.floor(r / 3) * 3 + Math.floor(c / 3)]];
  }
  const sets = cells.map((_, i) => units(i));
  cells.forEach((v, i) => {
    if (v) sets[i].forEach(unit => {
      assert.ok(!unit.has(v));
      unit.add(v);
    });
  });
  const answers = [];
  function visit() {
    let best = -1, choices;
    for (let i = 0; i < 81; i++) {
      if (cells[i]) continue;
      const values = [1,2,3,4,5,6,7,8,9].filter(v => sets[i].every(unit => !unit.has(v)));
      if (!values.length) return;
      if (best < 0 || values.length < choices.length) {
        best = i; choices = values;
        if (choices.length === 1) break;
      }
    }
    if (best < 0) { answers.push(cells.join('')); return; }
    for (const v of choices) {
      cells[best] = v;
      sets[best].forEach(unit => unit.add(v));
      visit();
      sets[best].forEach(unit => unit.delete(v));
      cells[best] = 0;
      if (answers.length === 2) return;
    }
  }
  visit();
  return answers;
}

for (const level of ['easy', 'medium', 'hard', 'expert']) {
  test('25 seeded ' + level + ' Sudoku puzzles have exactly their printed answer', () => {
    for (let i = 0; i < 25; i++) {
      const s = sudoku.generateSudoku('paper-' + i, level);
      assert.equal(sudoku.verifySudoku(s).ok, true);
      assert.deepEqual(enumerate(s.puzzle), [s.solution.join('')]);
      if (level === 'easy' || level === 'medium') assert.equal(sudoku.solvableBySingles(s.puzzle), true);
    }
  });
}
