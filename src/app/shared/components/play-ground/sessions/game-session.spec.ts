import { Chess } from 'chess.js';
import { GameSession, HistoryMove, Variation } from './game-session';

describe('GameSession outcome', () => {
  it('has no outcome while the game is running', () => {
    expect(new GameSession().outcome()).toBeNull();
  });

  it('reports the winner of a checkmate', () => {
    const session = new GameSession();
    session.move('f2', 'f3');
    session.move('e7', 'e5');
    session.move('g2', 'g4');
    session.move('d8', 'h4');

    expect(session.outcome()).toEqual({ winner: 'b', reason: 'Checkmate' });
  });

  it('reports a draw without a winner', () => {
    const session = new GameSession();
    session.loadPgn('[SetUp "1"]\n[FEN "7k/5Q2/6K1/8/8/8/8/8 b - - 0 1"]\n\n*');

    expect(session.outcome()).toEqual({ winner: null, reason: 'Stalemate' });
  });
});

describe('GameSession comments and variations', () => {
  let session: GameSession;
  const comments = (game: GameSession) => {
    const lines = (variations: Variation[]): HistoryMove[] =>
      variations.flatMap((line) => [...line.moves, ...lines(line.variations)]);
    return game.rows()
      .flatMap((row) => [row.white, row.black, ...lines(row.variations)])
      .filter((move) => move?.comment)
      .map((move) => [move!.name, move!.comment]);
  };
  const id = (index: number) => {
    session.navigate(index);
    return session.currentId();
  };

  beforeEach(() => {
    session = new GameSession();
    session.move('e2', 'e4');
    session.move('e7', 'e5');
    session.move('g1', 'f3');
  });

  it('stores a comment per move and removes it when emptied', () => {
    session.setComment(id(1), ' Open game ');
    expect(comments(session)).toEqual([['1. e4', 'Open game']]);

    session.setComment(id(1), '   ');
    expect(comments(session)).toEqual([]);
  });

  it('writes comments into the PGN after their move', () => {
    session.setComment(id(2), 'Open game');
    session.setComment(id(3), 'Developing {a} knight');

    const pgn = session.pgn();
    expect(pgn).toContain('1. e4 e5 {Open game}');
    expect(pgn).toContain('2. Nf3 {Developing (a) knight}');
  });

  it('keeps comments written in an imported PGN', () => {
    const imported = new GameSession();
    imported.loadPgn('1. e4 {King pawn} e5 {Mirrored} 2. Nf3 {Attack} *');

    expect(comments(imported)).toEqual([
      ['1. e4', 'King pawn'],
      ['1... e5', 'Mirrored'],
      ['2. Nf3', 'Attack'],
    ]);
    const reloaded = new Chess();
    reloaded.loadPgn(imported.pgn());
    expect(reloaded.getComments().map((entry) => entry.comment)).toEqual([
      'King pawn',
      'Mirrored',
      'Attack',
    ]);
  });

  it('keeps the earlier continuation when a different move is played', () => {
    session.setComment(id(3), 'Main');
    session.navigate(1);
    session.move('c7', 'c5');

    expect(session.pgn()).toContain('1. e4 e5 (1... c5) 2. Nf3 {Main} *');
    expect(session.timelineMoves()).toEqual(['e4', 'c5']);
    session.move('b1', 'c3');
    session.navigate(1);
    session.navigate(3);
    expect(session.timelineMoves()).toEqual(['e4', 'c5', 'Nc3']);
  });

  it('round-trips nested variations, setup positions and annotations', () => {
    const pgn = '1. e4 e5 (1... c5 2. Nf3 (2. Nc3 Nc6) 2... d6) (1... e6) 2. Nf3 *';
    const imported = new GameSession();
    imported.loadPgn(pgn);

    expect(imported.pgn()).toContain(pgn);
    expect(imported.timelineMoves()).toEqual(['e4', 'e5', 'Nf3']);
    imported.loadPgn('[FEN "r3k2r/8/8/8/8/8/8/R3K2R b KQkq - 0 7"]\n\n7... 0-0!? (7... Kd7) *');
    expect(imported.pgn()).toContain('7... O-O (7... Kd7) *');
  });

  it('keeps full turns in the main line and nests variations below them', () => {
    session.loadPgn('1. e4 (1. d4 d5 2. c4 (2. Nf3 Nf6)) 1... e5 (1... c5) 2. Nf3 *');
    const [first, second] = session.rows();
    const text = (line: Variation): unknown[] => [
      line.moves.map((move) => `${move.label}${move.san}`).join(' '),
      ...line.variations.map(text),
    ];

    expect([first.white?.san, first.black?.san, second.white?.san]).toEqual(['e4', 'e5', 'Nf3']);
    expect(first.variations.map(text)).toEqual([['1.d4 d5 2.c4', ['2.Nf3 Nf6']], ['1...c5']]);
    expect(second.variations).toEqual([]);
  });

  it('rejects broken PGN and keeps the current game', () => {
    for (const pgn of ['1. e4 (1. e5) *', '1. e4 (1. d4 *', '1. e4 ) *', '(1. e4) *', '1. e4 {open']) {
      expect(() => session.loadPgn(pgn)).toThrow();
    }
    expect(session.timelineMoves()).toEqual(['e4', 'e5', 'Nf3']);
  });

  it('removes a move with its continuations and promotes the next variation', () => {
    session.navigate(1);
    session.move('c7', 'c5');
    const turn = session.rows()[0];
    session.remove(turn.black!.id);

    expect(session.pgn()).toContain('1. e4 c5 *');
    expect(session.timelineMoves()).toEqual(['e4', 'c5']);
    session.remove(session.currentId());
    expect(session.cursor()).toBe(1);
    expect(session.timelineMoves()).toEqual(['e4']);
  });

  it('exports the whole line, including moves stepped back over', () => {
    session.setComment(id(3), 'Developing');
    session.navigate(1);

    const pgn = session.pgn();
    expect(pgn).toContain('1. e4 e5');
    expect(pgn).toContain('2. Nf3 {Developing}');
    expect(session.pgnText()).toBe(pgn);
    expect(session.cursor()).toBe(1);
  });

  it('records the result of the full game even when stepped back', () => {
    const mate = new GameSession();
    mate.move('f2', 'f3');
    mate.move('e7', 'e5');
    mate.move('g2', 'g4');
    mate.move('d8', 'h4');
    mate.navigate(0);

    expect(mate.pgn()).toContain('[Result "0-1"]');
  });

  it('clears all moves and comments on reset', () => {
    session.setComment(id(1), 'Gone');
    session.reset();

    expect(session.rows()).toEqual([]);
  });
});
