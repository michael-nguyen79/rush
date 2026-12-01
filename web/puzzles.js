var puzzlePack;

async function fetchPuzzlePack() {
    var response = await fetch("./puzzles.json");
    if (!response.ok) {
        throw new Error("Puzzle pack HTTP " + response.status);
    }
    var data = await response.json();
    if (!data || data.schemaVersion !== 1 || !Array.isArray(data.puzzles) ||
        data.puzzles.length === 0 || !data.puzzles.every(isPackedPuzzle)) {
        throw new Error("Invalid puzzle pack");
    }
    return data.puzzles;
}

function isPackedPuzzle(puzzle) {
    if (!puzzle || typeof puzzle.id !== "string" || typeof puzzle.desc !== "string" ||
        !/^[A-Zox.]{36}$/.test(puzzle.desc) || !Number.isInteger(puzzle.moves) || puzzle.moves <= 0) {
        return false;
    }
    try {
        var board = new Board(puzzle.desc);
        var target = board.pieces[0];
        return target && puzzle.desc.charAt(target.position) === "A" &&
            target.stride === 1 && target.size === 2 && board.primaryRow === 2 && !board.isSolved() &&
            board.pieces.every(function(piece) {
                return piece.stride !== 1 || piece.position % board.size + piece.size <= board.size;
            });
    } catch (error) {
        return false;
    }
}

function loadPuzzlePack() {
    if (!puzzlePack) {
        puzzlePack = fetchPuzzlePack().catch(function(error) {
            puzzlePack = undefined;
            throw error;
        });
    }
    return puzzlePack;
}

function selectPuzzle(puzzles, current) {
    var alternatives = puzzles.filter(function(puzzle) { return puzzle.desc !== current; });
    var choices = alternatives.length ? alternatives : puzzles;
    return choices[Math.floor(Math.random() * choices.length)];
}
