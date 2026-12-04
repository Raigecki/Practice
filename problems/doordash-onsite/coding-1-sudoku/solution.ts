import type { Board, BoxShape, Cell, ValidationResult } from "./types";
import { InvalidBoardError } from "./types";

const STANDARD: BoxShape = { boxRows: 3, boxCols: 3 };

/** Part 1. */
export function validateBoard(
  board: Board,
  shape: BoxShape = STANDARD,
): ValidationResult {
  if (
    board.length < 1 ||
    !Number.isInteger(shape.boxCols) ||
    !Number.isInteger(shape.boxRows) ||
    !(
      board.length / shape.boxCols === shape.boxRows &&
      board.length / shape.boxRows === shape.boxCols
    )
  ) {
    throw new InvalidBoardError("Malformed board");
  }

  const invalidCellsMap = new Map<string, number[]>();

  let rowSet = new Map<number, number[]>();
  let colMap = new Map<number, Map<number, number[]>>();
  let boxMap = new Map<string, Map<number, number[]>>();

  for (let i = 0; i < board.length; i++) {
    if (board.length !== board[i].length) {
      throw new InvalidBoardError(
        `Board is not symetrical at row ${i}; ${board.length} x ${board[i].length}`,
      );
    }
    for (let j = 0; j < board[0].length; j++) {
      const value = board[i][j];

      if (value < 0 || value > board.length || !Number.isInteger(value)) {
        throw new InvalidBoardError(`Invalid value at ${i}, ${j}: ${value}`);
      }
      if (value === 0) continue;

      ///////Check rows/////////

      const rowVal = rowSet.get(value);
      if (rowVal) {
        invalidCellsMap.set(`${i},${j}`, [i, j]);
        invalidCellsMap.set(`${rowVal[0]},${rowVal[1]}`, [
          rowVal[0],
          rowVal[1],
        ]);
      }
      rowSet.set(value, [i, j]);

      /////////Check columns/////////

      let currCol = colMap.get(j);
      if (!currCol) {
        currCol = new Map();
        colMap.set(j, currCol);
      }
      const colVal = currCol.get(value);
      if (colVal) {
        invalidCellsMap.set(`${i},${j}`, [i, j]);
        invalidCellsMap.set(`${colVal[0]},${colVal[1]}`, [
          colVal[0],
          colVal[1],
        ]);
      }
      currCol.set(value, [i, j]);

      ///////Check box//////////
      const currBoxCoor = `${Math.trunc(i / shape.boxRows)},${Math.trunc(j / shape.boxCols)}`;
      let currBox = boxMap.get(currBoxCoor);
      if (!currBox) {
        currBox = new Map();
        boxMap.set(currBoxCoor, currBox);
      }
      const boxVal = currBox.get(value);
      if (boxVal) {
        invalidCellsMap.set(`${i},${j}`, [i, j]);
        invalidCellsMap.set(`${boxVal[0]},${boxVal[1]}`, [
          boxVal[0],
          boxVal[1],
        ]);
      }
      currBox.set(value, [i, j]);
    }
    rowSet = new Map();
  }
  return {
    valid: invalidCellsMap.size === 0,
    conflicts: Array.from(invalidCellsMap.values())
      .map((c) => [c[0], c[1]] as Cell)
      .sort((a, b) => a[0] - b[0] || a[1] - b[1]),
  };
}

function validAnswer(
  board: Board,
  shape: BoxShape,

  i: number,
  j: number,
  value: number,
) {
  let isValid = true;
  for (let k = 0; k < board.length; k++) {
    if (board[k][j] === value) {
      isValid = false;
      return false;
    }
  }
  for (let k = 0; k < board[i].length; k++) {
    if (board[i][k] === value) {
      isValid = false;
      return false;
    }
  }
  const boxRowStart = Math.trunc(i / shape.boxRows) * shape.boxRows;
  const boxColStart = Math.trunc(j / shape.boxCols) * shape.boxCols;

  for (let a = boxRowStart; a < boxRowStart + shape.boxRows; a++) {
    for (let b = boxColStart; b < boxColStart + shape.boxCols; b++) {
      if (board[a][b] === value) {
        return false;
      }
    }
  }

  return isValid;
}

function traverse(
  board: Board,
  shape: BoxShape,
  i: number,
  j: number,
): boolean {
  if (i === board.length) {
    return true;
  }

  const endOfRow = j === board[i].length - 1;
  const nextI = endOfRow ? i + 1 : i;
  const nextJ = endOfRow ? 0 : j + 1;

  if (board[i][j] !== 0) {
    return traverse(board, shape, nextI, nextJ);
  }
  for (let val = 1; val < board.length + 1; val++) {
    if (!validAnswer(board, shape, i, j, val)) {
      continue;
    }

    board[i][j] = val;
    if (traverse(board, shape, nextI, nextJ)) {
      return true;
    }
    board[i][j] = 0;
  }

  return false;
}

function traverseAll(
  board: Board,
  shape: BoxShape,
  i: number,
  j: number,
  limit: number,
): number {
  if (limit <= 0) {
    return 0;
  }
  if (i === board.length) {
    return 1;
  }
  const endOfRow = j === board[i].length - 1;
  const nextI = endOfRow ? i + 1 : i;
  const nextJ = endOfRow ? 0 : j + 1;

  if (board[i][j] !== 0) {
    return traverseAll(board, shape, nextI, nextJ, limit);
  }

  let traverseCount = 0;
  for (let val = 1; val < board.length + 1; val++) {
    if (!validAnswer(board, shape, i, j, val)) {
      continue;
    }

    board[i][j] = val;
    const traverseResult = traverseAll(
      board,
      shape,
      nextI,
      nextJ,
      limit - traverseCount,
    );
    traverseCount += traverseResult;
    board[i][j] = 0;
  }

  return traverseCount;
}

/** Part 2. Returns a new solved board, or null if there is no solution. Never mutates `board`. */
export function solve(board: Board, shape: BoxShape = STANDARD): Board | null {
  if (!validateBoard(board, shape).valid) {
    return null;
  }
  const _board = board.map((row) => [...row]);
  return traverse(_board, shape, 0, 0) ? _board : null;
}

/** Part 3. Counts solutions, stopping early once `limit` is reached. */
export function countSolutions(
  board: Board,
  shape: BoxShape = STANDARD,
  limit = Infinity,
): number {
  if (!validateBoard(board, shape).valid) {
    return 0;
  }
  const _board = board.map((row) => [...row]);
  return traverseAll(_board, shape, 0, 0, limit);
}

/**
 * 1. The row and column validation are O(1) because we use a map. Even if we didn't, it would
 * O(boardRow + boardCol + shapeCol x shapeRow) and we loop through each cell so that's another
 * O(boardRow x boardCol)
 * If the board is symetrical of size n, the above solution would be O(N^2) else it would be O(N^3)
 * 1.2 Each cell branches out O(n^E) n being possible answers and E would be the total number of empty cells.
 *    Then each one checks for valid answers which is O(n^2) so total is O(n^n * n^2) which is n^n. In reality
 *    it feels faster becauser and invalid branch gets rejected right away.
 *
 * 2. The recursion is at most O(n^2) if we find the correct solution
 * 3. sort the board by number of legal answers in a given cell. This can be done in initial validation.
 *    We can also use a bitmask with each bit representing the column so checking valid answer is O(1)
 *    If the result of cell | mask === mask, then it's illegal.
 * 4. Start with a randomly solved board. Continue to set a random cell to 0 until countSolutions > 1
 */
