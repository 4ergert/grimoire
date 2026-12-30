import type { Color } from 'chess.js';
import { GameFolder } from './game-folder';

/**
 * What a storage provider has to offer for {@link GameLibrary}, which checks all input beforehand.
 * Failed requests reject.
 */
export abstract class LibraryBackend {
  /** All folders of the user with their games, in the order of their creation. */
  abstract list(userId: string): Promise<GameFolder[]>;

  abstract createFolder(userId: string, name: string, color: Color): Promise<void>;

  abstract setFolderColor(userId: string, folderId: string, color: Color): Promise<void>;

  /** Deletes the folder together with all its games. */
  abstract deleteFolder(userId: string, folderId: string): Promise<void>;

  abstract hasFolder(userId: string, folderId: string): Promise<boolean>;

  abstract addGame(userId: string, folderId: string, name: string, pgn: string): Promise<void>;

  abstract hasGame(userId: string, folderId: string, gameId: string): Promise<boolean>;

  abstract updateGame(userId: string, folderId: string, gameId: string, pgn: string): Promise<void>;

  abstract deleteGame(userId: string, folderId: string, gameId: string): Promise<void>;
}
