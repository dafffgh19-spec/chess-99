import { ChessGame, squareName } from './chess.js';

const symbols = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' }
};

const names = {
  k: 'raja',
  q: 'menteri',
  r: 'rok',
  b: 'gajah',
  n: 'kuda',
  p: 'bidak'
};

const boardElement = document.querySelector('#board');
const turnBadge = document.querySelector('#turn-badge');
const turnLabel = document.querySelector('#turn-label');
const statusKicker = document.querySelector('#status-kicker');
const statusLight = document.querySelector('#status-light');
const gameStatus = document.querySelector('#game-status');
const statusDescription = document.querySelector('#status-description');
const lastMoveLabel = document.querySelector('#last-move');
const moveList = document.querySelector('#move-list');
const moveCount = document.querySelector('#move-count');
const undoButton = document.querySelector('#undo-button');
const resetButton = document.querySelector('#reset-button');
const flipButton = document.querySelector('#flip-button');
const promotionDialog = document.querySelector('#promotion-dialog');
const promotionCancel = document.querySelector('#promotion-cancel');

const game = new ChessGame();
let selected = null;
let orientation = 'w';
let lastMove = null;
let moveHistory = [];
let promotionMoves = [];

const colorName = color => color === 'w' ? 'Putih' : 'Hitam';

const formatMove = (move, statusAfter) => {
  if (move.isCastle) return move.to > move.from ? 'O-O' : 'O-O-O';
  const letters = { n: 'N', b: 'B', r: 'R', q: 'Q', k: 'K' };
  const letter = letters[move.piece.type] || '';
  const origin = move.piece.type === 'p' && move.captured ? squareName(move.from)[0] : '';
  const capture = move.captured ? 'x' : '';
  let notation = `${letter}${origin}${capture}${squareName(move.to)}`;
  if (move.promotion) notation += `=${move.promotion.toUpperCase()}`;
  if (statusAfter.reason === 'checkmate') notation += '#';
  else if (statusAfter.check) notation += '+';
  return notation;
};

const makeCoordinate = (text, className) => {
  const coordinate = document.createElement('span');
  coordinate.className = `coordinate ${className}`;
  coordinate.textContent = text;
  coordinate.setAttribute('aria-hidden', 'true');
  return coordinate;
};

const renderBoard = status => {
  const legalMoves = selected === null ? [] : game.getLegalMoves(selected);
  const targets = new Map();
  for (const move of legalMoves) {
    if (!targets.has(move.to)) targets.set(move.to, []);
    targets.get(move.to).push(move);
  }
  const checkedKing = status.check ? game.findKing(game.turn) : -1;
  const fragment = document.createDocumentFragment();
  for (let displayRow = 0; displayRow < 8; displayRow += 1) {
    for (let displayCol = 0; displayCol < 8; displayCol += 1) {
      const row = orientation === 'w' ? displayRow : 7 - displayRow;
      const col = orientation === 'w' ? displayCol : 7 - displayCol;
      const index = row * 8 + col;
      const piece = game.board[index];
      const targetMoves = targets.get(index) || [];
      const square = document.createElement('button');
      square.type = 'button';
      square.className = `square ${(row + col) % 2 === 0 ? 'light' : 'dark'}`;
      square.setAttribute('role', 'gridcell');
      square.setAttribute('aria-label', `${squareName(index)}${piece ? `, ${piece.color === 'w' ? 'putih' : 'hitam'} ${names[piece.type]}` : ''}${targetMoves.length ? ', gerakan legal' : ''}`);
      square.setAttribute('aria-pressed', selected === index ? 'true' : 'false');
      if (lastMove?.from === index || lastMove?.to === index) square.classList.add('last-move');
      if (selected === index) square.classList.add('selected');
      if (checkedKing === index) square.classList.add('in-check');
      if (targetMoves.length) {
        square.classList.add('legal-target');
        if (targetMoves.some(move => move.captured)) square.classList.add('capture');
      }
      if (displayCol === 0) square.append(makeCoordinate(String(8 - row), 'coordinate-rank'));
      if (displayRow === 7) square.append(makeCoordinate(squareName(index)[0], 'coordinate-file'));
      if (piece) {
        const pieceElement = document.createElement('span');
        pieceElement.className = `piece ${piece.color}`;
        pieceElement.textContent = symbols[piece.color][piece.type];
        pieceElement.setAttribute('aria-hidden', 'true');
        square.append(pieceElement);
      }
      square.addEventListener('click', () => selectSquare(index));
      fragment.append(square);
    }
  }
  boardElement.replaceChildren(fragment);
};

const renderMoves = () => {
  moveCount.textContent = String(moveHistory.length);
  if (!moveHistory.length) {
    const empty = document.createElement('li');
    empty.className = 'empty-state';
    empty.textContent = 'Belum ada gerakan';
    moveList.replaceChildren(empty);
    return;
  }
  const fragment = document.createDocumentFragment();
  moveHistory.forEach((entry, index) => {
    const item = document.createElement('li');
    const number = document.createElement('span');
    number.className = 'move-number';
    number.textContent = `${Math.floor(index / 2) + 1}${entry.piece.color === 'w' ? '.' : '…'}`;
    const notation = document.createElement('span');
    notation.className = 'move-notation';
    notation.textContent = entry.notation;
    item.append(number, notation);
    fragment.append(item);
  });
  moveList.replaceChildren(fragment);
  moveList.scrollTop = moveList.scrollHeight;
};

const renderStatus = status => {
  const turnName = colorName(status.turn);
  turnBadge.className = `turn-badge ${status.turn}${status.over ? ' is-over' : ''}`;
  turnLabel.textContent = status.over ? 'Selesai' : turnName;
  statusLight.classList.toggle('check', status.check || status.over);
  undoButton.disabled = game.history.length === 0;
  lastMoveLabel.textContent = lastMove ? `Terakhir: ${lastMove.notation}` : 'Putih mulai lebih dulu';
  if (status.over) {
    statusKicker.textContent = 'PERMAINAN SELESAI';
    const outcomes = {
      checkmate: ['Skakmat!', `${colorName(status.winner)} memenangkan permainan.`],
      stalemate: ['Seri — pat', 'Raja tidak terancam, tetapi tidak ada gerakan legal.'],
      'fifty-move': ['Seri — 50 langkah', 'Aturan 50 langkah telah terpenuhi.'],
      'insufficient-material': ['Seri — materi kurang', 'Materi yang tersisa tidak cukup untuk melakukan skakmat.']
    };
    const [title, description] = outcomes[status.reason] || ['Permainan selesai', 'Reset untuk bermain lagi.'];
    gameStatus.textContent = title;
    statusDescription.textContent = description;
    return;
  }
  statusKicker.textContent = status.check ? 'PERHATIAN: SKAK' : `GILIRAN ${turnName.toUpperCase()}`;
  gameStatus.textContent = status.check ? `${turnName} sedang skak` : `${turnName} untuk bergerak`;
  statusDescription.textContent = status.check
    ? 'Raja sedang terancam. Lindungi raja atau balaskan serangannya.'
    : `Pilih bidak ${turnName.toLowerCase()} untuk melihat gerakan yang tersedia.`;
};

const render = () => {
  const status = game.getStatus();
  renderStatus(status);
  renderBoard(status);
  renderMoves();
};

const makeMove = (from, to, promotion) => {
  try {
    const move = game.move(from, to, promotion);
    const statusAfter = game.getStatus();
    const entry = { ...move, notation: formatMove(move, statusAfter) };
    moveHistory.push(entry);
    lastMove = entry;
    selected = null;
    render();
  } catch (error) {
    statusDescription.textContent = error.message;
  }
};

function selectSquare(index) {
  if (game.getStatus().over) return;
  const piece = game.board[index];
  if (selected !== null) {
    const candidates = game.getLegalMoves(selected).filter(move => move.to === index);
    if (candidates.length) {
      if (candidates.some(move => move.promotion)) {
        promotionMoves = candidates;
        promotionDialog.showModal();
      } else {
        makeMove(selected, index);
      }
      return;
    }
  }
  selected = piece?.color === game.turn ? index : null;
  render();
}

undoButton.addEventListener('click', () => {
  if (!game.undo()) return;
  moveHistory.pop();
  lastMove = moveHistory.at(-1) || null;
  selected = null;
  render();
});

resetButton.addEventListener('click', () => {
  game.reset();
  selected = null;
  lastMove = null;
  moveHistory = [];
  promotionMoves = [];
  render();
});

flipButton.addEventListener('click', () => {
  orientation = orientation === 'w' ? 'b' : 'w';
  render();
});

for (const button of document.querySelectorAll('[data-promotion]')) {
  button.addEventListener('click', () => {
    const from = selected;
    const to = promotionMoves[0]?.to;
    const promotion = button.dataset.promotion;
    promotionDialog.close();
    promotionMoves = [];
    if (from !== null && to !== undefined) makeMove(from, to, promotion);
  });
}

promotionCancel.addEventListener('click', () => {
  promotionMoves = [];
  promotionDialog.close();
});

promotionDialog.addEventListener('cancel', () => {
  promotionMoves = [];
});

render();
