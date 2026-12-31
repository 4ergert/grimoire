import { Injectable, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import type { Color } from 'chess.js';
import { AppError } from '../app-error';
import { Auth } from '../auth/auth';
import { OpenedGame, GameFolder } from '../library/game-folder';
import { GameLibrary } from '../library/game-library';
import { tr } from '../i18n/i18n';

/** Settings chosen for a game against the engine. */
export interface EngineGameOptions {
  /** Side the user plays. */
  color: Color;
  /** Engine level, 1 (weakest) to 10 (strongest). */
  strength: number;
}

/** What the board was opened for. */
export interface Board {
  /** Changes with every start, so that the board component is created anew. */
  id: number;
  /** Side and level of a game against the engine; `null` for any other board. */
  engineGame: EngineGameOptions | null;
  openedGame: OpenedGame | null;
  trainingFolder: GameFolder | null;
}

/** Maps an error to a user-facing message; unknown errors are logged and replaced by a generic one. */
export function authErrorMessage(error: unknown): string {
  if (error instanceof AggregateError) {
    return error.message;
  }
  if (error instanceof AppError) {
    switch (error.code) {
      case 'wrong-credentials':
        return tr('The email or password is incorrect.');
      case 'email-taken':
        return tr('An account with this email already exists.');
      case 'weak-password':
        return tr('Please choose a stronger password with at least 8 characters.');
      case 'password-rules':
        return tr('The password does not meet the password requirements. Please use at least 8 characters.');
      case 'invalid-email':
        return tr('Please enter a valid email address.');
      case 'too-many-requests':
        return tr('Too many attempts. Please try again later.');
      case 'offline':
        return tr('Connection failed. Please check your internet connection.');
      case 'sign-in-disabled':
        return tr('Email/password sign-in is not enabled in Firebase.');
      case 'permission-denied':
        return tr('The profile could not be saved. Check the Firebase database rules and try registering again.');
    }
  }
  console.error('Authentication failed', error);
  return tr('Authentication failed. Please try again.');
}

/**
 * State shared by the pages of the signed-in app: the open board, pending account requests and
 * their messages. The board lives here rather than in a route, so that it survives navigation.
 */
@Injectable({ providedIn: 'root' })
export class Workspace {
  private readonly auth = inject(Auth);
  private readonly library = inject(GameLibrary);
  private readonly router = inject(Router);
  private boardId = 0;
  /** The open board, or `null`. */
  readonly board = signal<Board | null>(null);
  /** PGN of the opened saved game as last written; the board keeps its state while this changes. */
  readonly storedPgn = signal('');
  /** PGN handed to the library for saving. */
  readonly savePgn = signal('');
  /** Whether an auth or account request is in flight; guards against duplicate submissions. */
  readonly pending = signal(false);
  readonly error = signal('');
  readonly verificationNotice = signal('');
  /** Whether the login form registers a new account. */
  readonly isSignUp = signal(false);

  /** Starts a fresh local game; requires a verified email. */
  startPlaying(): void {
    this.openBoard({});
  }

  /** Starts a game against the computer; requires a verified email. */
  startEngineGame(game: EngineGameOptions): void {
    this.openBoard({ engineGame: game });
  }

  /** Drops the board and goes to the page for choosing the next game against the computer. */
  chooseEngineGame(): void {
    this.closeBoard();
    this.router.navigateByUrl('/stockfish');
  }

  /** Starts practising a folder; requires a verified email. */
  startTraining(folder: GameFolder): void {
    this.openBoard({ trainingFolder: folder });
  }

  /** Opens a saved game on the board; requires a verified email. */
  openSavedGame(game: OpenedGame): void {
    if (this.openBoard({ openedGame: game })) this.storedPgn.set(game.pgn);
  }

  private openBoard(board: Partial<Omit<Board, 'id'>>): boolean {
    if (!this.requireVerifiedEmail()) return false;
    this.error.set('');
    this.storedPgn.set('');
    this.board.set({
      id: ++this.boardId,
      engineGame: null,
      openedGame: null,
      trainingFolder: null,
      ...board,
    });
    this.router.navigateByUrl('/play');
    return true;
  }

  /**
   * Opens the game library; requires a verified email.
   *
   * @param pgn - Game to offer for saving; empty to just browse.
   */
  openLibrary(pgn = ''): void {
    if (!this.requireVerifiedEmail()) return;
    this.savePgn.set(pgn);
    this.router.navigateByUrl('/repertoire');
  }

  /** Drops the board and everything that belongs to it. */
  closeBoard(): void {
    this.board.set(null);
    this.storedPgn.set('');
    this.savePgn.set('');
  }

  /** Leaves any running game and training and goes back to the home page. */
  returnToMenu(): void {
    this.closeBoard();
    this.router.navigateByUrl('/');
  }

  /** Writes the changed PGN back to the opened saved game; ignored while a request is pending. */
  async updateSavedGame(pgn: string): Promise<void> {
    const game = this.board()?.openedGame;
    if (!game || this.pending() || !this.requireVerifiedEmail()) return;
    this.error.set('');
    this.pending.set(true);
    try {
      await this.library.update(game.folderId, game.gameId, pgn);
      this.storedPgn.set(pgn);
    } catch (error) {
      console.error('Saved game could not be updated', error);
      this.error.set(
        error instanceof Error
          ? error.message
          : tr('The game library could not be accessed. Please try again.'),
      );
    } finally {
      this.pending.set(false);
    }
  }

  /** Requests another verification email; ignored while a request is pending. */
  async resendVerificationEmail(): Promise<void> {
    if (this.pending()) return;
    this.error.set('');
    this.verificationNotice.set('');
    this.pending.set(true);
    try {
      await this.auth.sendVerificationEmail();
      this.verificationNotice.set(tr('Verification email sent. Please check your inbox and spam folder.'));
    } catch (error) {
      console.error('Verification email could not be sent', error);
      this.error.set(
        error instanceof AppError && error.code === 'too-many-requests'
          ? tr('Too many requests. Please wait before requesting another verification email.')
          : tr('The verification email could not be sent. Please try again later.'),
      );
    } finally {
      this.pending.set(false);
    }
  }

  /** Rechecks whether the email is verified and shows a notice if it is not; ignored while a request is pending. */
  async checkVerification(): Promise<void> {
    if (this.pending()) return;
    this.error.set('');
    this.verificationNotice.set('');
    this.pending.set(true);
    try {
      if (!(await this.auth.refreshVerification())) {
        this.verificationNotice.set(
          tr('Your email is not verified yet. Open the link in your email, then check again.'),
        );
      }
    } catch (error) {
      console.error('Email verification check failed', error);
      this.error.set(tr('Verification could not be checked. Please try again or sign in again.'));
    } finally {
      this.pending.set(false);
    }
  }

  /** Signs out and, on success, closes the board and returns to the root page. */
  async logout(): Promise<void> {
    this.error.set('');
    this.verificationNotice.set('');
    this.pending.set(true);
    try {
      await this.auth.logout();
      this.returnToMenu();
    } catch (error) {
      this.error.set(authErrorMessage(error));
    } finally {
      this.pending.set(false);
    }
  }

  /**
   * Deletes the account after password confirmation and returns to the sign-in screen on success.
   *
   * @param password - The current password.
   */
  async deleteAccount(password: string): Promise<void> {
    if (this.pending()) return;
    this.error.set('');
    this.pending.set(true);
    try {
      await this.auth.deleteAccount(password);
      this.returnToMenu();
      this.isSignUp.set(false);
    } catch (error) {
      console.error('Account deletion failed', error);
      this.error.set(
        error instanceof AggregateError
          ? error.message
          : error instanceof AppError && error.code === 'wrong-credentials'
            ? tr('The password is incorrect. Your account was not deleted.')
            : tr('Account deletion could not be completed. Please retry or contact support.'),
      );
    } finally {
      this.pending.set(false);
    }
  }

  /** Whether the user is signed in with a verified email; otherwise sets an error. */
  private requireVerifiedEmail(): boolean {
    if (this.auth.user() && this.auth.emailVerified()) return true;
    this.error.set(tr('Please verify your email address before using this feature.'));
    return false;
  }
}
