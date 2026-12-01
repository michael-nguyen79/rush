import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { createContext, runInContext } from 'node:vm';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const app = await read('web/app.js');
const loader = await read('web/puzzles.js');
const straight = 'ooooooooooooAAoooooooooooooooooooooo';
const blocked = ['ooBooo', 'ooBooo', 'AABooo', 'oooooo', 'oooooo', 'oooooo'].join('');
const walled = ['oooooo', 'oooooo', 'AAoxoo', 'oooooo', 'oooooo', 'oooooo'].join('');
const fixtures = [
    { id: 'one', desc: straight, moves: 1 },
    { id: 'two', desc: blocked, moves: 2 },
];

function client({ fetch, random = () => 0 } = {}) {
    const ui = {};
    const $ = (selector) => {
        const state = ui[selector] ??= {};
        return {
            text(value) { state.text = value; return this; },
            prop(key, value) { state[key] = value; return this; },
        };
    };
    $.getJSON = () => assert.fail('Random requested the legacy server');
    const context = createContext({ $, fetch, location: { hash: '' }, p5: function () {}, Math: Object.assign(Object.create(Math), { random }) });
    runInContext(loader, context);
    runInContext(app, context);
    return { context, ui };
}

// Search the real client model, independently of the generator's distance calculation.
function minimumMoves(board) {
    let layer = [board.pieces.map((piece) => piece.position)];
    const visited = new Set([layer[0].join(',')]);
    for (let depth = 0; layer.length; depth++) {
        const nextLayer = [];
        for (const positions of layer) {
            for (const [index, piece] of board.pieces.entries()) piece.position = positions[index];
            if (board.isSolved()) return depth;
            for (const move of board.moves()) {
                const next = positions.slice();
                next[move.piece] += move.steps * board.pieces[move.piece].stride;
                const key = next.join(',');
                if (!visited.has(key)) {
                    visited.add(key);
                    nextLayer.push(next);
                }
            }
        }
        layer = nextLayer;
    }
    return null;
}

function canonical(desc) {
    const labels = new Map();
    return Array.from(desc, (cell) => {
        if (cell === '.' || cell === 'o') return 'o';
        if (cell === 'x' || cell === 'A') return cell;
        if (!labels.has(cell)) labels.set(cell, String.fromCharCode(66 + labels.size));
        return labels.get(cell);
    }).join('');
}

test('client move rules count a multi-cell slide as one move and observe walls', () => {
    const { context: { Board } } = client();
    assert.throws(() => new Board('AAo'), /square/);
    assert.equal(minimumMoves(new Board(straight)), 1);
    assert.equal(minimumMoves(new Board(blocked)), 2);
    assert.equal(minimumMoves(new Board(walled)), null);
});

test('the committed pack has 100 valid, distinct, unsolved boards with exact minimum moves', async () => {
    const { schemaVersion, puzzles } = JSON.parse(await read('web/puzzles.json'));
    assert.equal(schemaVersion, 1);
    assert.equal(puzzles.length, 100);
    const { context: { Board } } = client();
    const ids = new Set();
    const shapes = new Set();
    const difficulty = new Set();
    for (const { id, desc, moves } of puzzles) {
        assert.match(id, /^rush-\d{3}$/);
        assert.ok(!ids.has(id), `Duplicate id ${id}`);
        ids.add(id);
        assert.match(desc, /^[A-Zox.]{36}$/);
        const shape = canonical(desc);
        assert.ok(!shapes.has(shape), `Duplicate piece arrangement ${id}`);
        shapes.add(shape);
        const board = new Board(desc);
        assert.equal(board.size, 6);
        assert.ok(!board.isSolved(), `${id} starts solved`);
        assert.equal(board.primaryRow, 2, `${id} has the wrong exit row`);
        assert.equal(desc[board.pieces[0].position], 'A');
        assert.equal(board.pieces[0].size, 2);
        assert.equal(board.pieces[0].stride, 1);
        for (const piece of board.pieces) {
            assert.ok(piece.fixed || (piece.size >= 2 && piece.size <= 3));
            if (piece.stride === 1) assert.ok(piece.position % 6 + piece.size <= 6, `${id} wraps a piece across rows`);
        }
        assert.ok(Number.isInteger(moves) && moves > 0, `${id} has an invalid move count`);
        assert.equal(minimumMoves(board), moves, id);
        difficulty.add(moves <= 4 ? 'short' : moves <= 10 ? 'medium' : 'long');
    }
    assert.deepEqual(difficulty, new Set(['short', 'medium', 'long']));
});

test('random loads one relative pack and updates the existing shareable hash without repeating the current board', async () => {
    const requests = [];
    const { context } = client({ fetch: async (url) => {
        requests.push(url);
        return { ok: true, json: async () => ({ schemaVersion: 1, puzzles: fixtures }) };
    } });
    await context.randomBoard();
    assert.equal(context.location.hash, `${straight}/1`);
    // A browser prefixes the next hash read with # and delivers the hash change.
    context.location.hash = `#${context.location.hash}`;
    context.view.parseHash();
    assert.equal(context.view.movesRequired, 1);
    await context.randomBoard();
    assert.equal(context.location.hash, `${blocked}/2`);
    assert.deepEqual(requests, ['./puzzles.json']);
});

test('a failed HTTP load retains the current board and the Retry control fetches again', async () => {
    let requests = 0;
    const { context, ui } = client({ fetch: async () => {
        requests++;
        return requests === 1 ? { ok: false, status: 503 } : { ok: true, json: async () => ({ schemaVersion: 1, puzzles: fixtures }) };
    } });
    context.location.hash = `#${blocked}/2`;
    context.view.parseHash();
    await context.randomBoard();
    assert.equal(context.location.hash, `#${blocked}/2`);
    assert.equal(ui['#randomButton'].text, 'Retry');
    assert.equal(ui['#randomButton'].disabled, false);
    assert.match(ui['#puzzleStatus'].text, /could not load/i);

    await context.randomBoard();
    assert.equal(requests, 2);
    assert.equal(context.location.hash, `${straight}/1`);
    assert.equal(ui['#randomButton'].text, 'Random');
    assert.equal(ui['#puzzleStatus'].text, '');
});

test('an invalid empty pack reports a retry and leaves custom hash playback intact', async () => {
    const { context, ui } = client({ fetch: async () => ({ ok: true, json: async () => ({ schemaVersion: 1, puzzles: [] }) }) });
    context.location.hash = `#${straight}`;
    context.view.parseHash();
    assert.equal(context.view.movesRequired, -1);
    await context.randomBoard();
    assert.equal(ui['#randomButton'].text, 'Retry');
    assert.equal(context.location.hash, `#${straight}`);
});

test('a malformed board in a decoded pack leaves the original hash and allows retry', async () => {
    const malformed = ['oooooo', 'oooooo', 'AoAooo', 'oooooo', 'oooooo', 'oooooo'].join('');
    const { context, ui } = client({ fetch: async () => ({
        ok: true,
        json: async () => ({ schemaVersion: 1, puzzles: [{ id: 'broken', desc: malformed, moves: 2 }] }),
    }) });
    context.location.hash = `#${straight}`;
    await context.randomBoard();
    assert.equal(context.location.hash, `#${straight}`);
    assert.equal(ui['#randomButton'].text, 'Retry');
});

test('undo and reset restore positions on a puzzle restored from a shareable hash', () => {
    const { context, ui } = client();
    context.location.hash = `#${blocked}/2`;
    context.view.parseHash();
    const view = context.view;
    const board = view.board;
    const state = () => Array.from(board.pieces, (piece) => piece.position);
    const start = state();
    function slide(piece, steps) {
        const move = board.moves().find((move) => move.piece === piece && move.steps === steps);
        assert.ok(move);
        board.doMove(move);
        view.undoStack.push(move);
        view.changed();
    }
    slide(1, 3);
    slide(0, 4);
    assert.ok(board.isSolved());
    view.undo();
    assert.equal(ui['#numMoves'].text, 1);
    assert.ok(!board.isSolved());
    view.reset();
    assert.deepEqual(state(), start);
    assert.equal(ui['#numMoves'].text, 0);
    assert.equal(ui['#movesRequired'].text, '/ 2');
    assert.equal(context.location.hash, `#${blocked}/2`);
});
