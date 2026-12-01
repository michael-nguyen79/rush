import { writeFile } from 'node:fs/promises';

const size = 6;
const exitRow = 2;
const target = { line: exitRow, stride: 1, length: 2 };
const bands = [[2, 4], [5, 7], [8, 10], [11, 14], [15, 24]];
const puzzlesPerBand = 20;
let seed = 0x52_55_53_48;

function randomIndex(limit) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    return Math.floor((seed >>> 0) / 0x1_0000_0000 * limit);
}

function cell(piece, axis) {
    return piece.stride === 1 ? piece.line * size + axis : axis * size + piece.line;
}

function fits(occupied, piece, start) {
    for (let i = 0; i < piece.length; i++) {
        if (occupied[start + i * piece.stride]) return false;
    }
    return true;
}

function mark(occupied, piece, start, value) {
    for (let i = 0; i < piece.length; i++) occupied[start + i * piece.stride] = value;
}

// Pick lanes and lengths from a legal solved arrangement, keeping the target's lane clear of other cars.
function randomLayout() {
    const count = 9 + randomIndex(3);
    const pieces = [target];
    const occupied = new Uint8Array(size * size);
    mark(occupied, target, cell(target, size - target.length), 1);
    for (let attempt = 0; attempt < 200 && pieces.length < count; attempt++) {
        const piece = { line: randomIndex(size), stride: randomIndex(2) ? 1 : size, length: randomIndex(3) ? 2 : 3 };
        if (piece.line === exitRow && piece.stride === 1) continue;
        const start = cell(piece, randomIndex(size - piece.length + 1));
        if (!fits(occupied, piece, start)) continue;
        pieces.push(piece);
        mark(occupied, piece, start, 1);
    }
    return pieces;
}

// Each car keeps its lane, so its start along that lane is a base-six digit in the state.
function solvedStates(pieces) {
    const states = [];
    const occupied = new Uint8Array(size * size);
    function place(index, state) {
        if (index === pieces.length) {
            states.push(state);
            return;
        }
        const piece = pieces[index];
        const end = size - piece.length;
        for (let axis = index === 0 ? end : 0; axis <= end; axis++) {
            const start = cell(piece, axis);
            if (!fits(occupied, piece, start)) continue;
            mark(occupied, piece, start, 1);
            place(index + 1, state + axis * piece.placeValue);
            mark(occupied, piece, start, 0);
        }
    }
    place(0, 0);
    return states;
}

function axisOf(state, placeValue) {
    return Math.floor(state / placeValue) % size;
}

// Every legal slide is reversible and costs one, whatever its distance. Search from every solved
// state at once so the layers give the minimum distance to any solved arrangement.
function distanceLayers(layout) {
    const pieces = layout.map((piece, index) => ({ ...piece, placeValue: size ** index }));
    const solved = solvedStates(pieces);
    const visited = new Set(solved);
    const layers = [solved];
    const occupied = new Uint8Array(size * size);
    const maxDistance = bands[bands.length - 1][1];
    for (let depth = 0; depth < maxDistance && layers[depth].length; depth++) {
        const next = [];
        for (const state of layers[depth]) {
            occupied.fill(0);
            for (const piece of pieces) mark(occupied, piece, cell(piece, axisOf(state, piece.placeValue)), 1);
            for (const piece of pieces) {
                const axis = axisOf(state, piece.placeValue);
                const start = cell(piece, axis);
                for (const direction of [-1, 1]) {
                    let check = direction === -1 ? start - piece.stride : start + piece.length * piece.stride;
                    for (let step = direction; axis + step >= 0 && axis + step + piece.length <= size; step += direction) {
                        if (occupied[check]) break;
                        const neighbor = state + step * piece.placeValue;
                        if (!visited.has(neighbor)) {
                            visited.add(neighbor);
                            next.push(neighbor);
                        }
                        check += direction * piece.stride;
                    }
                }
            }
        }
        layers.push(next);
    }
    return layers;
}

function describe(pieces, state) {
    const grid = Array(size * size).fill('o');
    for (const [i, piece] of pieces.entries()) {
        const start = cell(piece, axisOf(state, size ** i));
        mark(grid, piece, start, String.fromCharCode(65 + i));
    }
    return grid.join('');
}

const uniqueLayouts = new Set();
const groups = bands.map(() => []);
for (let attempt = 0; attempt < 2_000 && groups.some((group) => group.length < puzzlesPerBand); attempt++) {
    const layout = randomLayout();
    const key = layout.slice(1).map(({ line, stride, length }) => `${line},${stride},${length}`).sort().join(';');
    if (uniqueLayouts.has(key)) continue;
    uniqueLayouts.add(key);
    const layers = distanceLayers(layout);
    for (const [index, [min, max]] of bands.entries()) {
        const group = groups[index];
        if (group.length === puzzlesPerBand) continue;
        const choices = layers.slice(min, max + 1).filter((layer) => layer.length);
        if (!choices.length) continue;
        const states = choices[randomIndex(choices.length)];
        const moves = layers.indexOf(states);
        group.push({ desc: describe(layout, states[randomIndex(states.length)]), moves });
    }
}

if (groups.some((group) => group.length !== puzzlesPerBand)) {
    throw new Error(`Could not fill the puzzle bands: ${groups.map((group) => group.length).join(', ')}`);
}

const puzzles = groups.flat().map((puzzle, i) => ({ id: `rush-${String(i + 1).padStart(3, '0')}`, ...puzzle }));
const contents = `{
  "schemaVersion": 1,
  "puzzles": [
${puzzles.map((puzzle) => `    ${JSON.stringify(puzzle)}`).join(',\n')}
  ]
}
`;
const output = process.argv[2] ? process.argv[2] : new URL('../web/puzzles.json', import.meta.url);
await writeFile(output, contents);
console.log(`Generated ${puzzles.length} boards spanning ${Math.min(...puzzles.map((p) => p.moves))}–${Math.max(...puzzles.map((p) => p.moves))} moves.`);
