import { computed, signal } from '@angular/core';
import { Chess, Color, Square } from 'chess.js';
import { tr } from '../../../i18n/i18n';
import { MoveNode, MoveTree, normalizeComment, parsePgn, writePgn } from './move-tree';

/** One full move of the current line; a side's SAN is an empty string if it has not moved yet. */
export interface GameTurn {
  /** Full-move number as it appears in the FEN of the position before the move. */
  number: number;
  /** SAN of White's move. */
  white: string;
  /** SAN of Black's move. */
  black: string;
}

/** A move of the history; `id` can be passed to {@link GameSession.select}. */
export interface HistoryMove {
  id: number;
  san: string;
  /** SAN with its move number, e.g. `2... Nc6`. */
  name: string;
  comment: string;
}

/** A full move of the main line. A side is `null` if it has no move in this row. */
export interface TurnRow {
  type: 'turn';
  number: number;
  white: HistoryMove | null;
  black: HistoryMove | null;
}

/** A piece of a variation; `depth` is 1 for variations of the main line. */
export interface VariationRow {
  type: 'variation';
  depth: number;
  /** `label` is the move number to print in front of the move, or an empty string. */
  moves: (HistoryMove & { label: string })[];
}

export type HistoryRow = TurnRow | VariationRow;

/** Result of a finished game. */
export interface GameOutcome {
  /** The winning color, or `null` for a draw. */
  winner: Color | null;
  /** Translated, human-readable reason such as checkmate or stalemate. */
  reason: string;
}

function turnNumber(node: MoveNode): number {
  return Number(node.move!.before.split(' ')[5]);
}

function historyMove(node: MoveNode): HistoryMove {
  const { id, move, comment } = node;
  const dots = move!.color === 'w' ? '.' : '...';
  return { id, san: move!.san, name: `${turnNumber(node)}${dots} ${move!.san}`, comment };
}

function addVariation(rows: HistoryRow[], first: MoveNode, depth: number): void {
  const variationMove = (node: MoveNode, resumed: boolean) => {
    const white = node.move!.color === 'w';
    const label = white ? `${turnNumber(node)}.` : resumed ? `${turnNumber(node)}...` : '';
    return { ...historyMove(node), label };
  };
  let row: VariationRow = { type: 'variation', depth, moves: [variationMove(first, true)] };
  rows.push(row);
  let interrupted = false;
  for (let node = first; node.children.length; node = node.children[0]) {
    const [main, ...variations] = node.children;
    // Sub-variations end the row, so the line continues in a new one below them.
    if (interrupted) {
      row = { type: 'variation', depth, moves: [] };
      rows.push(row);
    }
    row.moves.push(variationMove(main, interrupted));
    interrupted = variations.length > 0;
    for (const variation of variations) addVariation(rows, variation, depth + 1);
  }
}

/** The main line as a table of turns, with each variation below the move it replaces. */
function historyRows(root: MoveNode): HistoryRow[] {
  const rows: HistoryRow[] = [];
  let turn: TurnRow | null = null;
  for (let parent = root; parent.children.length; parent = parent.children[0]) {
    const [main, ...variations] = parent.children;
    const white = main.move!.color === 'w';
    if (!turn || white) {
      turn = { type: 'turn', number: turnNumber(main), white: null, black: null };
      rows.push(turn);
    }
    turn[white ? 'white' : 'black'] = historyMove(main);
    if (variations.length) {
      for (const variation of variations) addVariation(rows, variation, 1);
      turn = null;
    }
  }
  return rows;
}

/**
 * A local chess game with variations and per-move comments.
 *
 * Playing a move that differs from the recorded one adds a variation instead of replacing it.
 * The current line leads from the start through the current move and then follows the variation
 * visited last. All derived state is exposed as signals.
 */
export class GameSession {
  private tree = new MoveTree();
  private current = this.tree.root;
  /** The continuation visited last per node, so stepping forward stays in the same variation. */
  private readonly preferred = new Map<MoveNode, MoveNode>();
  /** Position of the current node, including the history needed to detect repetitions. */
  private game = new Chess();
  private readonly revision = signal(0);
  /** FEN of the current position. */
  readonly position = computed(() => {
    this.revision();
    return this.game.fen();
  });
  /** Id of the current move; `0` at the start position. */
  readonly currentId = computed(() => {
    this.revision();
    return this.current.id;
  });
  /** Number of moves currently applied, i.e. the current index on the line. */
  readonly cursor = computed(() => {
    this.revision();
    return this.tree.path(this.current).length;
  });
  private readonly line = computed(() => {
    this.revision();
    const line = this.tree.path(this.current);
    for (let node = this.current; node.children.length; ) {
      node = this.preferred.get(node) ?? node.children[0];
      line.push(node);
    }
    return line;
  });
  /** SAN of every move of the current line. */
  readonly timelineMoves = computed(() => this.line().map((node) => node.move!.san));
  /** FEN after each index of the current line, starting with the initial position. */
  readonly positions = computed(() => [
    this.tree.startFen,
    ...this.line().map((node) => node.move!.after),
  ]);
  /** Position of the current move as an engine command fragment: `fen <start> [moves <uci...>]`. */
  readonly enginePosition = computed(() => {
    this.revision();
    const moves = this.tree
      .path(this.current)
      .map((node) => node.move!.lan)
      .join(' ');
    return `fen ${this.tree.startFen}${moves ? ` moves ${moves}` : ''}`;
  });
  /** The current line grouped by full-move number. */
  readonly history = computed(() => {
    const turns: GameTurn[] = [];
    for (const node of this.line()) {
      const number = turnNumber(node);
      let turn = turns[turns.length - 1];
      if (!turn || turn.number !== number) {
        turn = { number, white: '', black: '' };
        turns.push(turn);
      }
      turn[node.move!.color === 'w' ? 'white' : 'black'] = node.move!.san;
    }
    return turns;
  });
  /** All moves including variations, for the history table. */
  readonly rows = computed(() => {
    this.revision();
    return historyRows(this.tree.root);
  });
  /** Reactive PGN of all variations, also refreshed when comments change. */
  readonly pgnText = computed(() => {
    this.revision();
    return this.pgn();
  });
  /** Result of the current position, or `null` while the game is still running. */
  readonly outcome = computed<GameOutcome | null>(() => {
    this.revision();
    if (!this.game.isGameOver()) return null;
    if (this.game.isCheckmate()) {
      return { winner: this.game.turn() === 'w' ? 'b' : 'w', reason: tr('Checkmate') };
    }
    if (this.game.isStalemate()) return { winner: null, reason: tr('Stalemate') };
    if (this.game.isInsufficientMaterial()) {
      return { winner: null, reason: tr('Insufficient material') };
    }
    if (this.game.isThreefoldRepetition()) {
      return { winner: null, reason: tr('Threefold repetition') };
    }
    return { winner: null, reason: tr('Fifty-move rule') };
  });
  /** Translated status line: side to move, check, or the final result. */
  readonly status = computed(() => {
    this.revision();
    const white = this.game.turn() === 'w';
    if (this.game.isCheckmate()) {
      return white ? tr('Checkmate! Black wins.') : tr('Checkmate! White wins.');
    }
    if (this.game.isStalemate()) return tr('Draw by stalemate.');
    if (this.game.isInsufficientMaterial()) return tr('Draw by insufficient material.');
    if (this.game.isThreefoldRepetition()) return tr('Draw by threefold repetition.');
    if (this.game.isDrawByFiftyMoves()) return tr('Draw by the fifty-move rule.');
    if (this.game.isCheck()) return white ? tr('White to move - Check!') : tr('Black to move - Check!');
    return white ? tr('White to move.') : tr('Black to move.');
  });

  /** Returns the piece on the square in the current position, or `undefined` if it is empty. */
  get(square: Square) {
    return this.game.get(square);
  }
  /** Returns the side to move in the current position. */
  turn() {
    return this.game.turn();
  }
  /** Returns whether the current position is final (checkmate or any kind of draw). */
  isGameOver() {
    return this.game.isGameOver();
  }
  /** Returns the legal moves of the piece on the given square. */
  moves(square: Square) {
    return this.game.moves({ square, verbose: true });
  }
  /**
   * Plays a move from the current position. A move that was not recorded yet starts a variation
   * if the position already has a continuation.
   *
   * @param promotion - Piece to promote to, required for promoting pawn moves.
   * @throws If the move is illegal (propagated from chess.js).
   */
  move(from: Square, to: Square, promotion?: string): void {
    const node = this.tree.add(this.current, this.game.move({ from, to, promotion }));
    this.preferred.set(this.current, node);
    this.current = node;
    this.changed();
  }
  /**
   * Replaces the game with the one described by the PGN, including variations and comments, and
   * goes to the end of the main line. The session is left unchanged if parsing fails.
   *
   * @throws If the PGN cannot be parsed.
   */
  loadPgn(pgn: string): void {
    this.tree = parsePgn(pgn);
    this.preferred.clear();
    let end = this.tree.root;
    while (end.children.length) end = end.children[0];
    this.goTo(end);
  }
  /**
   * Records moves from the current position without leaving it, as a variation if the position
   * already continues differently. Moves that are recorded already are not added twice.
   *
   * @param moves - Moves in UCI notation, e.g. `e2e4`.
   * @throws If a move is illegal (propagated from chess.js); nothing is added then.
   */
  addLine(moves: string[]): void {
    const chess = new Chess(this.position());
    const line = moves.map((move) => chess.move(move));
    let node = this.current;
    for (const move of line) node = this.tree.add(node, move);
    this.changed();
  }
  /** Sets the comment of a move; text that is empty after normalization removes it. */
  setComment(id: number, text: string): void {
    const node = this.tree.find(id);
    if (!node?.parent) return;
    node.comment = normalizeComment(text);
    this.changed();
  }
  /** Goes to the position after the move with this id. */
  select(id: number): void {
    const node = this.tree.find(id);
    if (node) this.goTo(node);
  }
  /**
   * Moves the cursor along the current line.
   *
   * @param index - Number of moves to be applied; clamped to the line and truncated to an integer.
   */
  navigate(index: number): void {
    const line = this.line();
    const target = Math.max(0, Math.min(line.length, Math.trunc(index)));
    this.goTo(target ? line[target - 1] : this.tree.root);
  }
  /** Removes a move together with all moves that follow it. */
  remove(id: number): void {
    const node = this.tree.find(id);
    const parent = node?.parent;
    if (!node || !parent) return;
    const onPath = this.tree.path(this.current).includes(node);
    parent.children.splice(parent.children.indexOf(node), 1);
    if (this.preferred.get(parent) === node) this.preferred.delete(parent);
    if (onPath) this.goTo(parent);
    else this.changed();
  }
  /** Restarts from the initial position, dropping all moves and comments. */
  reset(): void {
    this.tree = new MoveTree();
    this.preferred.clear();
    this.goTo(this.tree.root);
  }
  /** Exports all variations as PGN with comments and a computed result header. */
  pgn(): string {
    return writePgn(this.tree);
  }

  private goTo(node: MoveNode): void {
    const path = this.tree.path(node);
    const game = new Chess(this.tree.startFen);
    for (const step of path) {
      this.preferred.set(step.parent!, step);
      game.move(step.move!.san);
    }
    this.game = game;
    this.current = node;
    this.changed();
  }

  private changed(): void {
    this.revision.update((value) => value + 1);
  }
}
