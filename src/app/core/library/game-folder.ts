import type { Color } from 'chess.js';

/** A game stored in a folder; `pgn` is the full game in PGN notation. */
export interface SavedGame {
  id: string;
  name: string;
  pgn: string;
}

/** A named folder of saved games; `color` is the side practised with this folder's games. */
export interface GameFolder {
  id: string;
  name: string;
  color: Color;
  games: SavedGame[];
  /** Built into the app and read-only; its name is translated. */
  example?: boolean;
}

/** A saved game opened on the board, with what is needed to write changes back. */
export interface OpenedGame {
  folderId: string;
  gameId: string;
  pgn: string;
  /** Changes cannot be written back to this game. */
  readOnly?: boolean;
}
