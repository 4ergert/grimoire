import { signal } from '@angular/core';
import { tr } from '../../../i18n/i18n';
import { GameSession, GameTurn } from './game-session';

/** Read-only playback state of a saved PGN. */
export class ReplaySession {
  /** FEN of every position, starting with the initial one (one more entry than {@link ReplaySession.moves}). */
  readonly positions = signal<string[]>([]);
  /** Index into {@link ReplaySession.positions} of the position currently shown. */
  readonly index = signal(0);
  /** SAN of each move of the loaded game. */
  readonly moves = signal<string[]>([]);
  /** The moves grouped by full-move number, as in {@link GameSession.history}. */
  readonly history = signal<GameTurn[]>([]);
  /** Per turn, the index into {@link ReplaySession.positions} after each side's move. */
  readonly historyPlys = signal<{ white: number | null; black: number | null }[]>([]);
  /** Saved comments keyed by full-move number. */
  readonly comments = signal<Record<number, string>>({});
  /** Translated load error, or an empty string when there is none. */
  readonly error = signal('');

  /** Loads the PGN and rewinds to the start. On failure the session is cleared and {@link ReplaySession.error} is set instead of throwing. */
  load(pgn: string): void {
    try {
      const game = new GameSession();
      game.loadPgn(pgn);
      this.positions.set(game.positions());
      this.moves.set(game.timelineMoves());
      this.history.set(game.history());
      this.historyPlys.set(game.historyPlys());
      this.comments.set(game.comments());
      this.index.set(0);
      this.error.set('');
    } catch (error) {
      console.error('PGN replay could not be loaded', error);
      this.clear();
      this.error.set(tr('This saved PGN could not be loaded.'));
    }
  }

  /** Removes the loaded game and any error. */
  clear(): void {
    this.positions.set([]);
    this.moves.set([]);
    this.history.set([]);
    this.historyPlys.set([]);
    this.comments.set({});
    this.index.set(0);
    this.error.set('');
  }
}
