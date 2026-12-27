export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

export const FILES = 'abcdefgh';

const WHITE = 'w';
const BLACK = 'b';
const PROMOTIONS = ['q', 'r', 'b', 'n'];
const KNIGHT_STEPS = [[-2, -1], [-2, 1], [-1, -2], [-1, 2], [1, -2], [1, 2], [2, -1], [2, 1]];
const KING_STEPS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const BISHOP_DIRECTIONS = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
const ROOK_DIRECTIONS = [[-1, 0], [1, 0], [0, -1], [0, 1]];

const opposite = color => color === WHITE ? BLACK : WHITE;
const inside = (row, col) => row >= 0 && row < 8 && col >= 0 && col < 8;
const toIndex = (row, col) => row * 8 + col;
const rowOf = index => Math.floor(index / 8);
const colOf = index => index % 8;
const copyBoard = board => board.map(piece => piece ? { ...piece } : null);

export const squareName = index => `${FILES[colOf(index)]}${8 - rowOf(index)}`;

export const parseSquare = square => {
  if (typeof square === 'number') {
    if (!Number.isInteger(square) || square < 0 || square > 63) throw new Error('Invalid square');
    return square;
  }
  if (typeof square !== 'string' || !/^[a-h][1-8]$/.test(square)) throw new Error('Invalid square');
  return toIndex(8 - Number(square[1]), FILES.indexOf(square[0]));
};

const parseFen = fen => {
  if (typeof fen !== 'string') throw new Error('Invalid FEN');
  const parts = fen.trim().split(/\s+/);
  if (parts.length !== 6) throw new Error('Invalid FEN');
  const rows = parts[0].split('/');
  if (rows.length !== 8) throw new Error('Invalid FEN board');
  const board = Array(64).fill(null);
  const pieceTypes = { p: 'p', n: 'n', b: 'b', r: 'r', q: 'q', k: 'k' };
  rows.forEach((rowText, row) => {
    let col = 0;
    for (const char of rowText) {
      if (/^[1-8]$/.test(char)) {
        col += Number(char);
      } else {
        const type = pieceTypes[char.toLowerCase()];
        if (!type || col > 7) throw new Error('Invalid FEN piece');
        board[toIndex(row, col)] = { type, color: char === char.toUpperCase() ? WHITE : BLACK };
        col += 1;
      }
    }
    if (col !== 8) throw new Error('Invalid FEN board');
  });
  if (!['w', 'b'].includes(parts[1])) throw new Error('Invalid FEN turn');
  const castling = { K: false, Q: false, k: false, q: false };
  if (parts[2] !== '-') {
    for (const right of parts[2]) {
      if (!(right in castling)) throw new Error('Invalid FEN castling');
      castling[right] = true;
    }
  }
  const enPassant = parts[3] === '-' ? null : parseSquare(parts[3]);
  const halfmove = Number(parts[4]);
  const fullmove = Number(parts[5]);
  if (!Number.isInteger(halfmove) || halfmove < 0 || !Number.isInteger(fullmove) || fullmove < 1) throw new Error('Invalid FEN clocks');
  return { board, turn: parts[1], castling, enPassant, halfmove, fullmove };
};

export class ChessGame {
  constructor(fen = START_FEN) {
    this.history = [];
    this.loadFen(fen);
  }

  loadFen(fen) {
    const state = parseFen(fen);
    this.board = state.board;
    this.turn = state.turn;
    this.castling = state.castling;
    this.enPassant = state.enPassant;
    this.halfmove = state.halfmove;
    this.fullmove = state.fullmove;
    this.history = [];
  }

  reset() {
    this.loadFen(START_FEN);
  }

  getFen() {
    const normalizedPlacement = this.board.reduce((rows, piece, index) => {
      const row = rowOf(index);
      if (colOf(index) === 0) rows.push({ text: '', empty: 0 });
      if (!piece) {
        rows[row].empty += 1;
        return rows;
      }
      if (rows[row].empty) {
        rows[row].text += String(rows[row].empty);
        rows[row].empty = 0;
      }
      rows[row].text += piece.color === WHITE ? piece.type.toUpperCase() : piece.type;
      return rows;
    }, []).map(row => row.text + (row.empty ? String(row.empty) : '')).join('/');
    const rights = ['K', 'Q', 'k', 'q'].filter(right => this.castling[right]).join('') || '-';
    return `${normalizedPlacement} ${this.turn} ${rights} ${this.enPassant === null ? '-' : squareName(this.enPassant)} ${this.halfmove} ${this.fullmove}`;
  }

  snapshot() {
    return {
      board: copyBoard(this.board),
      turn: this.turn,
      castling: { ...this.castling },
      enPassant: this.enPassant,
      halfmove: this.halfmove,
      fullmove: this.fullmove
    };
  }

  restore(snapshot) {
    this.board = copyBoard(snapshot.board);
    this.turn = snapshot.turn;
    this.castling = { ...snapshot.castling };
    this.enPassant = snapshot.enPassant;
    this.halfmove = snapshot.halfmove;
    this.fullmove = snapshot.fullmove;
  }

  undo() {
    const previous = this.history.pop();
    if (!previous) return false;
    this.restore(previous);
    return true;
  }

  findKing(color, board = this.board) {
    return board.findIndex(piece => piece?.type === 'k' && piece.color === color);
  }

  isSquareAttacked(target, byColor, board = this.board) {
    const row = rowOf(target);
    const col = colOf(target);
    const pawnRow = row - (byColor === WHITE ? -1 : 1);
    for (const colOffset of [-1, 1]) {
      const pawnCol = col + colOffset;
      if (inside(pawnRow, pawnCol)) {
        const piece = board[toIndex(pawnRow, pawnCol)];
        if (piece?.color === byColor && piece.type === 'p') return true;
      }
    }
    for (const [rowOffset, colOffset] of KNIGHT_STEPS) {
      const sourceRow = row + rowOffset;
      const sourceCol = col + colOffset;
      if (!inside(sourceRow, sourceCol)) continue;
      const piece = board[toIndex(sourceRow, sourceCol)];
      if (piece?.color === byColor && piece.type === 'n') return true;
    }
    for (const [rowOffset, colOffset] of KING_STEPS) {
      const sourceRow = row + rowOffset;
      const sourceCol = col + colOffset;
      if (!inside(sourceRow, sourceCol)) continue;
      const piece = board[toIndex(sourceRow, sourceCol)];
      if (piece?.color === byColor && piece.type === 'k') return true;
    }
    const scan = (directions, types) => {
      for (const [rowOffset, colOffset] of directions) {
        let sourceRow = row + rowOffset;
        let sourceCol = col + colOffset;
        while (inside(sourceRow, sourceCol)) {
          const piece = board[toIndex(sourceRow, sourceCol)];
          if (piece) {
            if (piece.color === byColor && types.includes(piece.type)) return true;
            break;
          }
          sourceRow += rowOffset;
          sourceCol += colOffset;
        }
      }
      return false;
    };
    return scan(ROOK_DIRECTIONS, ['r', 'q']) || scan(BISHOP_DIRECTIONS, ['b', 'q']);
  }

  isInCheck(color, board = this.board) {
    const king = this.findKing(color, board);
    return king !== -1 && this.isSquareAttacked(king, opposite(color), board);
  }

  addMove(moves, board, from, to, extra = {}) {
    const piece = board[from];
    const target = board[to];
    if (!piece || target?.color === piece.color || target?.type === 'k') return;
    moves.push({
      from,
      to,
      piece: { ...piece },
      captured: target ? { ...target } : null,
      ...extra
    });
  }

  addPawnMove(moves, board, from, to, extra = {}) {
    const piece = board[from];
    const promotionRow = piece.color === WHITE ? 0 : 7;
    if (rowOf(to) !== promotionRow) {
      this.addMove(moves, board, from, to, extra);
      return;
    }
    for (const promotion of PROMOTIONS) {
      this.addMove(moves, board, from, to, { ...extra, promotion });
    }
  }

  generatePawnMoves(moves, board, from) {
    const piece = board[from];
    const row = rowOf(from);
    const col = colOf(from);
    const direction = piece.color === WHITE ? -1 : 1;
    const startRow = piece.color === WHITE ? 6 : 1;
    const oneRow = row + direction;
    if (inside(oneRow, col) && !board[toIndex(oneRow, col)]) {
      const one = toIndex(oneRow, col);
      this.addPawnMove(moves, board, from, one);
      const twoRow = row + direction * 2;
      if (row === startRow && inside(twoRow, col) && !board[toIndex(twoRow, col)]) {
        this.addPawnMove(moves, board, from, toIndex(twoRow, col), { double: true });
      }
    }
    for (const colOffset of [-1, 1]) {
      const targetRow = row + direction;
      const targetCol = col + colOffset;
      if (!inside(targetRow, targetCol)) continue;
      const to = toIndex(targetRow, targetCol);
      const target = board[to];
      if (target && target.color !== piece.color) {
        this.addPawnMove(moves, board, from, to);
        continue;
      }
      if (this.enPassant === to && !target) {
        const captureSquare = toIndex(row, targetCol);
        const captured = board[captureSquare];
        if (captured?.type === 'p' && captured.color !== piece.color) {
          this.addMove(moves, board, from, to, { isEnPassant: true, captureSquare, captured: { ...captured } });
        }
      }
    }
  }

  generateStepMoves(moves, board, from, steps) {
    const row = rowOf(from);
    const col = colOf(from);
    for (const [rowOffset, colOffset] of steps) {
      const targetRow = row + rowOffset;
      const targetCol = col + colOffset;
      if (inside(targetRow, targetCol)) this.addMove(moves, board, from, toIndex(targetRow, targetCol));
    }
  }

  generateSliderMoves(moves, board, from, directions) {
    const row = rowOf(from);
    const col = colOf(from);
    const piece = board[from];
    for (const [rowOffset, colOffset] of directions) {
      let targetRow = row + rowOffset;
      let targetCol = col + colOffset;
      while (inside(targetRow, targetCol)) {
        const to = toIndex(targetRow, targetCol);
        const target = board[to];
        if (target?.color === piece.color) break;
        if (target?.type === 'k') break;
        this.addMove(moves, board, from, to);
        if (target) break;
        targetRow += rowOffset;
        targetCol += colOffset;
      }
    }
  }

  generateCastlingMoves(moves, board, from, color) {
    const enemy = opposite(color);
    const homeRow = color === WHITE ? 7 : 0;
    const kingFrom = toIndex(homeRow, 4);
    if (from !== kingFrom || board[from]?.type !== 'k' || this.isSquareAttacked(from, enemy, board)) return;
    const kingSideRook = toIndex(homeRow, 7);
    const queenSideRook = toIndex(homeRow, 0);
    const kingRight = color === WHITE ? 'K' : 'k';
    const queenRight = color === WHITE ? 'Q' : 'q';
    if (this.castling[kingRight] && board[kingSideRook]?.type === 'r' && board[kingSideRook]?.color === color &&
        !board[toIndex(homeRow, 5)] && !board[toIndex(homeRow, 6)] &&
        !this.isSquareAttacked(toIndex(homeRow, 5), enemy, board) &&
        !this.isSquareAttacked(toIndex(homeRow, 6), enemy, board)) {
      this.addMove(moves, board, from, toIndex(homeRow, 6), {
        isCastle: true,
        rookFrom: kingSideRook,
        rookTo: toIndex(homeRow, 5)
      });
    }
    if (this.castling[queenRight] && board[queenSideRook]?.type === 'r' && board[queenSideRook]?.color === color &&
        !board[toIndex(homeRow, 1)] && !board[toIndex(homeRow, 2)] && !board[toIndex(homeRow, 3)] &&
        !this.isSquareAttacked(toIndex(homeRow, 3), enemy, board) &&
        !this.isSquareAttacked(toIndex(homeRow, 2), enemy, board)) {
      this.addMove(moves, board, from, toIndex(homeRow, 2), {
        isCastle: true,
        rookFrom: queenSideRook,
        rookTo: toIndex(homeRow, 3)
      });
    }
  }

  generatePseudoMoves(color = this.turn) {
    const moves = [];
    for (let from = 0; from < 64; from += 1) {
      const piece = this.board[from];
      if (!piece || piece.color !== color) continue;
      if (piece.type === 'p') this.generatePawnMoves(moves, this.board, from);
      if (piece.type === 'n') this.generateStepMoves(moves, this.board, from, KNIGHT_STEPS);
      if (piece.type === 'b') this.generateSliderMoves(moves, this.board, from, BISHOP_DIRECTIONS);
      if (piece.type === 'r') this.generateSliderMoves(moves, this.board, from, ROOK_DIRECTIONS);
      if (piece.type === 'q') this.generateSliderMoves(moves, this.board, from, [...BISHOP_DIRECTIONS, ...ROOK_DIRECTIONS]);
      if (piece.type === 'k') {
        this.generateStepMoves(moves, this.board, from, KING_STEPS);
        this.generateCastlingMoves(moves, this.board, from, color);
      }
    }
    return moves;
  }

  boardAfter(move) {
    const board = copyBoard(this.board);
    const piece = board[move.from];
    board[move.from] = null;
    if (move.isEnPassant) board[move.captureSquare] = null;
    board[move.to] = move.promotion ? { ...piece, type: move.promotion } : piece;
    if (move.isCastle) {
      board[move.rookFrom] = null;
      board[move.rookTo] = { type: 'r', color: piece.color };
    }
    return board;
  }

  getLegalMoves(from = null) {
    const fromIndex = from === null ? null : parseSquare(from);
    const legal = this.generatePseudoMoves().filter(move => {
      const board = this.boardAfter(move);
      const king = this.findKing(this.turn, board);
      return king !== -1 && !this.isSquareAttacked(king, opposite(this.turn), board);
    });
    return fromIndex === null ? legal : legal.filter(move => move.from === fromIndex);
  }

  updateCastlingRights(piece, from, captured, captureSquare) {
    if (piece.type === 'k') {
      if (piece.color === WHITE) {
        this.castling.K = false;
        this.castling.Q = false;
      } else {
        this.castling.k = false;
        this.castling.q = false;
      }
    }
    if (piece.type === 'r') {
      if (from === 63) this.castling.K = false;
      if (from === 56) this.castling.Q = false;
      if (from === 7) this.castling.k = false;
      if (from === 0) this.castling.q = false;
    }
    if (captured?.type === 'r') {
      if (captureSquare === 63) this.castling.K = false;
      if (captureSquare === 56) this.castling.Q = false;
      if (captureSquare === 7) this.castling.k = false;
      if (captureSquare === 0) this.castling.q = false;
    }
  }

  applyMove(move) {
    const piece = this.board[move.from];
    const captured = move.isEnPassant ? this.board[move.captureSquare] : this.board[move.to];
    const captureSquare = move.isEnPassant ? move.captureSquare : move.to;
    this.updateCastlingRights(piece, move.from, captured, captureSquare);
    this.board[move.from] = null;
    if (move.isEnPassant) this.board[move.captureSquare] = null;
    this.board[move.to] = move.promotion ? { ...piece, type: move.promotion } : piece;
    if (move.isCastle) {
      this.board[move.rookFrom] = null;
      this.board[move.rookTo] = { type: 'r', color: piece.color };
    }
    this.enPassant = move.double ? Math.floor((move.from + move.to) / 2) : null;
    this.halfmove = piece.type === 'p' || captured ? 0 : this.halfmove + 1;
    if (piece.color === BLACK) this.fullmove += 1;
    this.turn = opposite(this.turn);
  }

  move(from, to, promotion = 'q') {
    const fromIndex = parseSquare(from);
    const toIndexValue = parseSquare(to);
    const candidates = this.getLegalMoves(fromIndex).filter(move => move.to === toIndexValue);
    if (!candidates.length) throw new Error(`Illegal move: ${squareName(fromIndex)}–${squareName(toIndexValue)}`);
    const selected = candidates.find(move => move.promotion ? move.promotion === promotion : !promotion) ||
      candidates.find(move => !move.promotion);
    if (!selected) throw new Error('Choose a promotion piece');
    this.history.push(this.snapshot());
    this.applyMove(selected);
    return selected;
  }

  hasInsufficientMaterial() {
    const pieces = this.board.filter(piece => piece && piece.type !== 'k');
    if (!pieces.length) return true;
    if (pieces.length === 1 && ['b', 'n'].includes(pieces[0].type)) return true;
    if (pieces.every(piece => piece.type === 'b')) {
      const colors = new Set(pieces.map(piece => {
        const index = this.board.findIndex(candidate => candidate === piece);
        return (rowOf(index) + colOf(index)) % 2;
      }));
      return colors.size === 1;
    }
    return false;
  }

  getStatus() {
    const legalMoves = this.getLegalMoves();
    const check = this.isInCheck(this.turn);
    let over = false;
    let reason = null;
    let winner = null;
    if (!legalMoves.length) {
      over = true;
      if (check) {
        reason = 'checkmate';
        winner = opposite(this.turn);
      } else {
        reason = 'stalemate';
      }
    } else if (this.halfmove >= 100) {
      over = true;
      reason = 'fifty-move';
    } else if (this.hasInsufficientMaterial()) {
      over = true;
      reason = 'insufficient-material';
    }
    return { over, reason, winner, check, turn: this.turn, legalMoves };
  }
}
