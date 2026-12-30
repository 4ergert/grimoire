import { Injectable, inject } from '@angular/core';
import { Chess, Color } from 'chess.js';
import { Auth } from '../auth/auth';
import { tr } from '../i18n/i18n';
import { EXAMPLE_FOLDER } from './example-folder';
import { GameFolder } from './game-folder';
import { LibraryBackend } from './library-backend';

/**
 * The folders and games of the signed-in user.
 * Every operation throws a user-facing error if nobody is signed in, and inputs are validated before any write.
 */
@Injectable({ providedIn: 'root' })
export class GameLibrary {
  private readonly auth = inject(Auth);
  private readonly backend = inject(LibraryBackend);

  /**
   * Loads all folders with their games, preceded by the built-in example.
   *
   * @throws Error if a stored folder or game has malformed data; nothing partial is returned.
   */
  async list(): Promise<GameFolder[]> {
    return [EXAMPLE_FOLDER, ...(await this.backend.list(this.userId()))];
  }

  /**
   * Creates an empty folder.
   *
   * @param name - Trimmed; must be 1 to 100 characters.
   * @param color - The side practised with this folder.
   * @throws Error if the name or color is invalid.
   */
  async createFolder(name: string, color: Color = 'w'): Promise<void> {
    const value = this.validName(name);
    this.validColor(color);
    await this.backend.createFolder(this.userId(), value, color);
  }

  /**
   * Changes the practised side of a folder.
   *
   * @throws Error if the folder id or color is invalid.
   */
  async setFolderColor(folderId: string, color: Color): Promise<void> {
    this.validFolderId(folderId);
    this.validColor(color);
    await this.backend.setFolderColor(this.userId(), folderId, color);
  }

  /**
   * Deletes a folder together with all its games.
   *
   * @throws Error if the folder id is invalid.
   */
  async deleteFolder(folderId: string): Promise<void> {
    this.validFolderId(folderId);
    await this.backend.deleteFolder(this.userId(), folderId);
  }

  /**
   * Deletes a single game from a folder.
   *
   * @throws Error if the folder or game id is invalid.
   */
  async deleteGame(folderId: string, gameId: string): Promise<void> {
    this.validGameIds(folderId, gameId);
    await this.backend.deleteGame(this.userId(), folderId, gameId);
  }

  /**
   * Saves a game into an existing folder.
   *
   * @param name - Trimmed; must be 1 to 100 characters.
   * @param pgn - At most 100000 characters, parsed by chess.js, and must contain at least one move.
   * @throws Error if an input is invalid, or if the folder no longer exists (checked right before writing).
   */
  async save(folderId: string, name: string, pgn: string): Promise<void> {
    this.validFolderId(folderId);
    const value = this.validName(name);
    this.validPgn(pgn);
    const userId = this.userId();
    if (!(await this.backend.hasFolder(userId, folderId))) {
      throw new Error(tr('This folder no longer exists. Please reload your folders.'));
    }
    await this.backend.addGame(userId, folderId, value, pgn);
  }

  /**
   * Replaces the PGN of a saved game; its name stays.
   *
   * @throws Error if an input is invalid, or if the game no longer exists (checked right before writing).
   */
  async update(folderId: string, gameId: string, pgn: string): Promise<void> {
    this.validGameIds(folderId, gameId);
    this.validPgn(pgn);
    const userId = this.userId();
    if (!(await this.backend.hasGame(userId, folderId, gameId))) {
      throw new Error(tr('This game no longer exists. Please reload your folders.'));
    }
    await this.backend.updateGame(userId, folderId, gameId, pgn);
  }

  private userId(): string {
    const user = this.auth.user();
    if (!user) throw new Error(tr('Please sign in to access your saved games.'));
    return user.id;
  }

  private validName(value: string): string {
    const name = value.trim();
    if (!name || name.length > 100) throw new Error(tr('Please enter a name of 1 to 100 characters.'));
    return name;
  }

  private validColor(color: string): void {
    if (color !== 'w' && color !== 'b') throw new Error(tr('Please choose White or Black.'));
  }

  private validFolderId(folderId: string): void {
    if (!isId(folderId)) throw new Error(tr('Please select a valid folder.'));
  }

  private validGameIds(folderId: string, gameId: string): void {
    if (!isId(folderId) || !isId(gameId)) throw new Error(tr('Please select a valid folder and game.'));
  }

  private validPgn(pgn: string): void {
    if (pgn.length > 100000) throw new Error(tr('The PGN is too large.'));
    const game = new Chess();
    game.loadPgn(pgn);
    if (!game.history().length) throw new Error(tr('Make at least one move before saving.'));
  }
}

/** Keeps ids from reaching into other paths of the storage. */
function isId(value: string): boolean {
  return /^[A-Za-z0-9_-]+$/.test(value);
}
