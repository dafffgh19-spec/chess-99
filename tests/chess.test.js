import test from 'node:test';
import assert from 'node:assert/strict';
import { ChessGame, START_FEN, parseSquare, squareName } from '../src/chess.js';

const index = square => parseSquare(square);

const perft = (game, depth) => {
  if (depth === 0) return 1;
  let count = 0;
  for (const move of game.getLegalMoves()) {
    game.move(move.from, move.to, move.promotion);
    count += perft(game, depth - 1);
    game.undo();
  }
  return count;
};

test('initial position has twenty legal moves and a stable FEN', () => {
  const game = new ChessGame();
  assert.equal(game.getLegalMoves().length, 20);
  assert.equal(game.getFen(), START_FEN);
  assert.equal(squareName(index('e4')), 'e4');
});

test('illegal moves do not change the turn', () => {
  const game = new ChessGame();
  assert.throws(() => game.move('e2', 'e5'), /Illegal move/);
  assert.equal(game.turn, 'w');
  assert.equal(game.getFen(), START_FEN);
});

test('double pawn moves set an en passant target', () => {
  const game = new ChessGame();
  game.move('e2', 'e4');
  assert.equal(game.turn, 'b');
  assert.equal(game.enPassant, index('e3'));
  assert.match(game.getFen(), / b KQkq e3 0 1$/);
});

test('fools mate ends the game with checkmate', () => {
  const game = new ChessGame();
  game.move('f2', 'f3');
  game.move('e7', 'e5');
  game.move('g2', 'g4');
  game.move('d8', 'h4');
  const status = game.getStatus();
  assert.equal(status.over, true);
  assert.equal(status.reason, 'checkmate');
  assert.equal(status.winner, 'b');
  assert.equal(status.check, true);
});

test('undo restores the complete previous position', () => {
  const game = new ChessGame();
  const initial = game.getFen();
  game.move('e2', 'e4');
  game.move('e7', 'e5');
  assert.equal(game.undo(), true);
  assert.equal(game.getFen(), 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq e3 0 1');
  assert.equal(game.undo(), true);
  assert.equal(game.getFen(), initial);
  assert.equal(game.undo(), false);
});

test('castling moves both the king and rook and removes rights', () => {
  const game = new ChessGame('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
  assert.ok(game.getLegalMoves('e1').some(move => move.to === index('g1') && move.isCastle));
  game.move('e1', 'g1');
  assert.equal(game.board[index('g1')].type, 'k');
  assert.equal(game.board[index('f1')].type, 'r');
  assert.equal(game.board[index('h1')], null);
  assert.equal(game.castling.K, false);
  assert.equal(game.castling.Q, false);
});

test('castling through an attacked square is not legal', () => {
  const game = new ChessGame('4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
  assert.equal(game.getLegalMoves('e1').some(move => move.to === index('g1')), false);
  assert.equal(game.getLegalMoves('e1').some(move => move.to === index('c1')), true);
});

test('en passant removes the captured pawn', () => {
  const game = new ChessGame('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1');
  const move = game.move('e5', 'd6');
  assert.equal(move.isEnPassant, true);
  assert.equal(game.board[index('d5')], null);
  assert.equal(game.board[index('d6')].color, 'w');
});

test('promotion supports choosing a knight', () => {
  const game = new ChessGame('4k3/P7/8/8/8/8/8/4K3 w - - 0 1');
  const move = game.move('a7', 'a8', 'n');
  assert.equal(move.promotion, 'n');
  assert.deepEqual(game.board[index('a8')], { type: 'n', color: 'w' });
});

test('stalemate is detected without check', () => {
  const game = new ChessGame('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1');
  const status = game.getStatus();
  assert.equal(status.over, true);
  assert.equal(status.reason, 'stalemate');
  assert.equal(status.check, false);
});

test('insufficient material is a draw', () => {
  const game = new ChessGame('4k3/8/8/8/8/8/8/4K3 w - - 0 1');
  assert.equal(game.getStatus().reason, 'insufficient-material');
});

test('a pinned piece cannot expose its king', () => {
  const game = new ChessGame('4r1k1/8/8/8/8/8/4R3/4K3 w - - 0 1');
  assert.equal(game.getLegalMoves('e2').some(move => move.to === index('a2')), false);
  assert.equal(game.getLegalMoves('e2').some(move => move.to === index('e8')), true);
});

test('initial position matches the perft reference', () => {
  assert.equal(perft(new ChessGame(), 3), 8902);
});

test('complex castling position matches the perft reference', () => {
  const game = new ChessGame('r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1');
  assert.equal(perft(game, 2), 2039);
});
