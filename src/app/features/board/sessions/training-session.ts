import { computed, signal } from '@angular/core';
import { Chess, Color, Move, Square } from 'chess.js';
import { SavedGame } from '../../../core/services/game-library';
import { tr } from '../../../core/i18n/i18n';
import { parsePgn } from './move-tree';

/** One variation of a saved game prepared for practice. */
interface TrainingLine {
  /** Index of the saved game the variation belongs to. */
  game: number;
  initial: string;
  moves: Move[];
}

/** Whether `line` belongs to the same game as `other` and shares its first `ply` moves. */
function sharesStart(line: TrainingLine, other: TrainingLine, ply: number): boolean {
  return (
    line.game === other.game &&
    line.moves.length > ply &&
    other.moves.slice(0, ply).every((move, index) => line.moves[index].lan === move.lan)
  );
}

/**
 * Practice mode in which the user replays the moves of one color from saved games.
 *
 * The opponent's moves are played automatically; the user must find a saved move for their own
 * color. Every variation of every game is one line; the lines of a round are shuffled and played
 * one after another. Where the user has several saved moves, any of them is accepted and the
 * round continues with that variation.
 */
export class TrainingSession {
  private readonly game = new Chess();
  private lines: TrainingLine[] = [];
  /** FEN of the current position. */
  readonly position = signal(this.game.fen());
  /** FEN of every position played so far in the current line, starting with the initial one. */
  readonly positions = computed(() => {
    this.position();
    this.ply();
    this.lineIndex();
    const moves = this.game.history({ verbose: true });
    return [moves[0]?.before ?? this.game.fen(), ...moves.map((move) => move.after)];
  });
  /** The color the user practises. */
  readonly color = signal<Color>('w');
  /** Zero-based index of the current line within the shuffled round. */
  readonly lineIndex = signal(0);
  /** Number of lines (variations of all games) in the round. */
  readonly lineCount = signal(0);
  /** Number of moves of the current line already played, including the opponent's. */
  readonly ply = signal(0);
  /** Total number of moves in the current line. */
  readonly moveCount = signal(0);
  /** Wrong move attempts in the round. */
  readonly mistakes = signal(0);
  /** Number of moves for which a hint was used (each move counts once). */
  readonly hints = signal(0);
  /** Number of moves that were revealed (each move counts once). */
  readonly shownMoves = signal(0);
  /** Translated feedback about the last attempt, or an empty string. */
  readonly feedback = signal('');
  /** Whether the move asked for now differs from the one already practised in this position. */
  readonly otherVariation = signal(false);
  /** Origin square of the expected move while a hint is active, otherwise `null`. */
  readonly hintSquare = signal<Square | null>(null);
  /** SAN of the expected move once revealed, otherwise an empty string. */
  readonly revealedMove = signal('');
  /** Whether all moves of the current line have been played. */
  readonly complete = computed(() => this.ply() === this.moveCount());
  /** Whether the current line is complete and is the last one of the round. */
  readonly roundComplete = computed(
    () => this.complete() && this.lineIndex() === this.lineCount() - 1,
  );
  private line(): TrainingLine {
    return this.lines[this.lineIndex()];
  }

  /**
   * Starts a new round with the variations in random order and resets the statistics.
   *
   * @param color - The color the user plays.
   * @throws If there are no games or a game has no move for the chosen color. Invalid PGNs also throw.
   */
  start(games: readonly SavedGame[], color: Color): void {
    if (!games.length) throw new Error(tr('This folder has no games to practise.'));
    const lines = games.flatMap((saved, game) => {
      const tree = parsePgn(saved.pgn);
      const variations = tree.lines().filter((moves) => moves.some((move) => move.color === color));
      if (!variations.length) {
        throw new Error(tr('Each game must contain at least one move for your chosen color.'));
      }
      return variations.map((moves) => ({ game, initial: tree.startFen, moves }));
    });
    for (let i = lines.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [lines[i], lines[j]] = [lines[j], lines[i]];
    }
    this.lines = lines;
    this.color.set(color);
    this.lineCount.set(lines.length);
    this.lineIndex.set(0);
    this.mistakes.set(0);
    this.hints.set(0);
    this.shownMoves.set(0);
    this.loadLine();
  }

  private loadLine(): void {
    this.game.load(this.line().initial);
    this.ply.set(0);
    this.moveCount.set(this.line().moves.length);
    this.clearHelp();
    this.feedback.set('');
    this.playOpponent();
  }

  private clearHelp(): void {
    this.hintSquare.set(null);
    this.revealedMove.set('');
  }

  /** Plays the opponent's moves until it is the user's turn or the line ends. */
  private playOpponent(): void {
    while (!this.complete() && this.game.turn() !== this.color()) {
      this.game.move(this.line().moves[this.ply()].san);
      this.ply.update((value) => value + 1);
    }
    this.position.set(this.game.fen());
    this.otherVariation.set(this.expectsOtherVariation());
  }

  /** The moves already practised from the current position in earlier lines of this round. */
  private practisedMoves(): string[] {
    const ply = this.ply();
    return this.lines
      .slice(0, this.lineIndex())
      .filter((line) => sharesStart(line, this.line(), ply))
      .map((line) => line.moves[ply].lan);
  }

  private expectsOtherVariation(): boolean {
    if (this.complete()) return false;
    const practised = this.practisedMoves();
    return practised.length > 0 && !practised.includes(this.line().moves[this.ply()].lan);
  }

  /**
   * Makes a line that is still open and continues with this move the current one.
   *
   * @returns Whether there is such a line.
   */
  private switchLine(from: Square, to: Square, promotion?: string): boolean {
    const index = this.lineIndex();
    const ply = this.ply();
    const other = this.lines.findIndex(
      (line, i) =>
        i > index &&
        sharesStart(line, this.line(), ply) &&
        line.moves[ply].lan === `${from}${to}${promotion ?? ''}`,
    );
    if (other < 0) return false;
    [this.lines[index], this.lines[other]] = [this.lines[other], this.lines[index]];
    this.moveCount.set(this.line().moves.length);
    return true;
  }

  /**
   * Checks the user's move against the saved ones. A saved move is played, followed by the opponent's replies;
   * a wrong one counts as a mistake and leaves the position unchanged.
   *
   * @returns Whether the move was accepted.
   */
  tryMove(from: Square, to: Square, promotion?: string): boolean {
    if (this.complete()) return false;
    const uci = `${from}${to}${promotion ?? ''}`;
    if (this.line().moves[this.ply()].lan !== uci && !this.switchLine(from, to, promotion)) {
      if (this.practisedMoves().includes(uci)) {
        this.feedback.set(tr('You already practised this variation. Play another one.'));
      } else {
        this.mistakes.update((value) => value + 1);
        this.feedback.set(tr('Not the saved move. Try again; your position has not changed.'));
      }
      return false;
    }
    this.game.move(this.line().moves[this.ply()].san);
    this.ply.update((value) => value + 1);
    this.clearHelp();
    this.feedback.set(tr('Correct!'));
    this.playOpponent();
    return true;
  }

  /** Highlights the origin square of the expected move; counted once per move. */
  hint(): void {
    if (this.complete()) return;
    if (!this.hintSquare()) this.hints.update((value) => value + 1);
    this.hintSquare.set(this.line().moves[this.ply()].from);
  }

  /** Shows the SAN of the expected move without playing it; counted once per move. */
  reveal(): void {
    if (this.complete()) return;
    if (!this.revealedMove()) this.shownMoves.update((value) => value + 1);
    this.revealedMove.set(this.line().moves[this.ply()].san);
  }

  /** Plays the expected move after it has been revealed; does nothing otherwise. */
  playRevealed(): void {
    if (this.complete() || !this.revealedMove()) return;
    const expected = this.line().moves[this.ply()];
    this.tryMove(expected.from, expected.to, expected.promotion);
  }

  /** Advances to the next line of the round once the current one is complete; does nothing on the last line. */
  next(): void {
    if (!this.complete() || this.roundComplete()) return;
    this.lineIndex.update((value) => value + 1);
    this.loadLine();
  }
}
