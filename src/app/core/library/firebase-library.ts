import { Injectable, inject } from '@angular/core';
import type { DataSnapshot } from 'firebase/database';
import type { Color } from 'chess.js';
import { Firebase } from '../firebase';
import { tr } from '../i18n/i18n';
import { GameFolder, SavedGame } from './game-folder';
import { LibraryBackend } from './library-backend';

/** Stores folders and games in the Realtime Database under `gameLibrary/<uid>/folders`. */
@Injectable()
export class FirebaseLibrary extends LibraryBackend {
  private readonly firebase = inject(Firebase);

  async list(userId: string): Promise<GameFolder[]> {
    const snapshot = await this.firebase.api.get(this.ref(userId));
    const folders: GameFolder[] = [];
    // The braces matter: a truthy return value would stop `forEach`.
    snapshot.forEach((folder) => {
      folders.push(readFolder(folder));
    });
    return folders;
  }

  async createFolder(userId: string, name: string, color: Color): Promise<void> {
    await this.firebase.api.set(this.firebase.api.push(this.ref(userId)), { name, color });
  }

  async setFolderColor(userId: string, folderId: string, color: Color): Promise<void> {
    await this.firebase.api.set(this.ref(userId, `/${folderId}/color`), color);
  }

  async deleteFolder(userId: string, folderId: string): Promise<void> {
    await this.firebase.api.remove(this.ref(userId, `/${folderId}`));
  }

  async hasFolder(userId: string, folderId: string): Promise<boolean> {
    return (await this.firebase.api.get(this.ref(userId, `/${folderId}/name`))).exists();
  }

  async addGame(userId: string, folderId: string, name: string, pgn: string): Promise<void> {
    const games = this.ref(userId, `/${folderId}/games`);
    await this.firebase.api.set(this.firebase.api.push(games), { name, pgn });
  }

  async hasGame(userId: string, folderId: string, gameId: string): Promise<boolean> {
    const name = this.ref(userId, `/${folderId}/games/${gameId}/name`);
    return (await this.firebase.api.get(name)).exists();
  }

  async updateGame(userId: string, folderId: string, gameId: string, pgn: string): Promise<void> {
    await this.firebase.api.set(this.ref(userId, `/${folderId}/games/${gameId}/pgn`), pgn);
  }

  async deleteGame(userId: string, folderId: string, gameId: string): Promise<void> {
    await this.firebase.api.remove(this.ref(userId, `/${folderId}/games/${gameId}`));
  }

  private ref(userId: string, path = '') {
    return this.firebase.api.ref(this.firebase.database, `gameLibrary/${userId}/folders${path}`);
  }
}

/** @throws Error if the folder or one of its games has malformed data. */
function readFolder(folder: DataSnapshot): GameFolder {
  const name: unknown = folder.child('name').val();
  // Folders created before the color setting existed are practised as White.
  const color: unknown = folder.child('color').val() ?? 'w';
  if (typeof name !== 'string' || (color !== 'w' && color !== 'b')) {
    throw new Error(tr('A saved folder has invalid data.'));
  }
  const games: SavedGame[] = [];
  folder.child('games').forEach((game) => {
    games.push(readGame(game));
  });
  return { id: folder.key!, name, color, games };
}

function readGame(game: DataSnapshot): SavedGame {
  const name: unknown = game.child('name').val();
  const pgn: unknown = game.child('pgn').val();
  if (typeof name !== 'string' || typeof pgn !== 'string') {
    throw new Error(tr('A saved game has invalid data.'));
  }
  return { id: game.key!, name, pgn };
}
