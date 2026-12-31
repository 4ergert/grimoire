import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Chess, Color, Square } from 'chess.js';
import { I18n, tr } from '../../../core/i18n/i18n';
import { TranslatePipe } from '../../../core/i18n/translate-pipe';
import { GameFolder } from '../../../core/library/game-folder';
import { EngineGameOptions } from '../../../core/services/workspace';
import { TrainingSession } from '../sessions/training-session';
import { ChessBoard } from '../chess-board/chess-board';
import { GameSession } from '../sessions/game-session';
import { parsePgn, writePgn } from '../sessions/move-tree';
import { GameControls } from '../game-controls/game-controls';
import { MoveNavigation } from '../move-navigation/move-navigation';
import { Promotion, PromotionControls } from '../promotion-controls/promotion-controls';
import { TrainingPanel } from '../training-panel/training-panel';
import { MoveHistory } from '../move-history/move-history';
import { EngineSideDialog } from '../engine-side-dialog/engine-side-dialog';
import { BoardColorsDialog } from '../board-colors-dialog/board-colors-dialog';
import { GameOverDialog } from '../game-over-dialog/game-over-dialog';
import { OpeningName } from '../opening-name/opening-name';
import {
  EngineMode,
  EngineMove,
  StockfishPanel,
} from '../stockfish-panel/stockfish-panel';

/**
 * Chessboard workspace that hosts two modes: free play (local, against Stockfish or on an opened
 * saved game) and opening training. It owns the sessions and engine state, and delegates
 * rendering of the board, controls and dialogs to child components.
 */
@Component({
  selector: 'app-play-ground',
  imports: [
    NgTemplateOutlet,
    ChessBoard,
    GameControls,
    MoveNavigation,
    PromotionControls,
    TrainingPanel,
    MoveHistory,
    StockfishPanel,
    EngineSideDialog,
    BoardColorsDialog,
    GameOverDialog,
    OpeningName,
    TranslatePipe,
  ],
  templateUrl: './play-ground.html',
  styleUrl: './play-ground.scss',
  host: { '(document:keydown)': 'navigateByKey($event)' },
})
export class PlayGround {
  private readonly i18n = inject(I18n);
  /** Child engine panel; this component renders its analysis template and reads the evaluation bar values from it. */
  readonly stockfishPanel = viewChild(StockfishPanel);
  /** Whether the game is played against the engine instead of locally. */
  readonly computerGame = input(false);
  /** Whether the user is a guest (not signed in); guests cannot save games. */
  readonly guest = input(false);
  /** Whether the board sits inside the app frame, which already offers leaving and logging out. */
  readonly framed = input(false);
  /** Whether the board is visible; dialogs are only open while it is. */
  readonly active = input(true);
  /** Whether the user has picked a side for the current engine game. */
  readonly engineSideChosen = signal(false);
  /** Whether the board color dialog is open. */
  readonly boardColorsOpen = signal(false);
  /** True while the side-selection dialog must be shown before an engine game starts. */
  readonly choosingEngineSide = computed(
    () => this.computerGame() && this.mode() === 'play' && !this.engineSideChosen() && !this.engineGame(),
  );
  /** A saved game to open for viewing and editing; each new object loads it again. */
  readonly openedGame = input<{ pgn: string; readOnly?: boolean } | null>(null);
  /** The PGN currently stored for the opened game; empty if it was not saved since opening. */
  readonly storedPgn = input('');
  /** Side and level chosen before the board was opened; the game starts right away. */
  readonly engineGame = input<EngineGameOptions | null>(null);
  /** Emits when a new engine game is wanted and the app frame has a page for choosing it. */
  readonly newEngineGame = output<void>();
  /** Folder whose games are practised; when set, the component is in training mode. */
  readonly trainingFolder = input<GameFolder | null>(null);
  /** Active training round; `null` until one has started successfully. */
  readonly training = signal<TrainingSession | null>(null);
  /** Translated message of the last failed training start; empty otherwise. */
  readonly trainingError = signal('');
  /** Translated message of the last failed PGN import; empty otherwise. */
  readonly pgnImportError = signal('');
  /** Emits the PGN of the current game when the user saves it. */
  readonly saveGame = output<string>();
  /** Emits the PGN of the opened game when the user saves its changes. */
  readonly updateGame = output<string>();
  /** Emits when the user leaves for the menu. */
  readonly back = output<void>();
  /** Emits when the user asks to log out. */
  readonly logout = output<void>();
  /** Emits when a guest wants to practise the example repertoire. */
  readonly practiseExample = output<void>();
  /** Whether a save request is in flight. */
  readonly pending = input(false);
  /** Translated message if the opened game could not be loaded; empty otherwise. */
  readonly loadError = signal('');
  /** Whether the board shows an opened saved game whose changes can be written back. */
  readonly editingSaved = signal(false);
  /** Whether the board is shown from Black's side. */
  readonly flipped = signal(false);
  /** Session of the free-play / engine game being played. */
  readonly game = new GameSession();
  /** The stored PGN in the form the session would export it, to detect changes. */
  private readonly savedPgn = computed(() => {
    const pgn = this.storedPgn() || this.openedGame()?.pgn;
    if (!pgn) return '';
    try {
      return writePgn(parsePgn(pgn));
    } catch {
      return '';
    }
  });
  readonly hasChanges = computed(() => this.editingSaved() && this.game.pgnText() !== this.savedPgn());
  /** `opponent` is only valid in an engine game in play mode; changed through `setEngineMode()`. */
  readonly engineMode = signal<EngineMode>('off');
  /** Whether engine analysis is shown; while the engine is the opponent it can be toggled on top. */
  readonly engineAnalysis = signal(false);
  /** Side played by the user in an engine game. */
  readonly playerColor = signal<Color>('w');
  /** Engine level (1-10) chosen for the current engine game. */
  readonly engineStrength = signal(5);
  /** Translated message of an engine move that could not be played; empty otherwise. */
  readonly engineError = signal('');
  /** Active mode: training wins over free play. */
  readonly mode = computed<'play' | 'training'>(() => (this.trainingFolder() ? 'training' : 'play'));
  /** Local free play keeps the engine in analysis mode permanently. */
  readonly alwaysAnalyse = computed(() => !this.computerGame() && this.mode() === 'play');
  /** True after a finished engine game was opened for analysis. */
  readonly reviewing = signal(false);
  /** True once the user closed the result dialog of the current engine game. */
  readonly resultDismissed = signal(false);
  /** Whether the move timeline may be navigated (not during an active engine game). */
  readonly canNavigate = computed(
    () => this.mode() === 'play' && (!this.computerGame() || this.reviewing()),
  );
  /** Translated result summary of a finished engine game, or null while it should not be shown. */
  readonly gameResult = computed(() => {
    const outcome = this.game.outcome();
    if (
      !outcome ||
      !this.computerGame() ||
      this.mode() !== 'play' ||
      !this.engineSideChosen() ||
      this.reviewing()
    ) {
      return null;
    }
    const title = !outcome.winner
      ? tr('Draw')
      : outcome.winner === this.playerColor()
        ? tr('You win!')
        : tr('Stockfish wins');
    return {
      title: this.i18n.t(title),
      detail: this.i18n.t('{reason} · Level {level}', {
        reason: this.i18n.t(outcome.reason),
        level: this.engineStrength(),
      }),
    };
  });
  /** Whether the result dialog is visible: a result exists and was not dismissed. */
  readonly showResult = computed(() => !!this.gameResult() && !this.resultDismissed());
  /** Currently selected square, if any. */
  readonly selected = signal<Square | null>(null);
  /** Pending promotion move awaiting the choice of a piece. */
  readonly promotion = signal<{ from: Square; to: Square } | null>(null);
  /** FEN shown on the board for the active mode. */
  readonly displayPosition = computed(() => {
    const training = this.training();
    if (training) return training.position();
    if (this.trainingFolder()) return new Chess().fen();
    return this.game.position();
  });
  /** Positions from the start up to the one on display, used to detect the opening name. */
  readonly openingPositions = computed(() => {
    const training = this.training();
    if (training) return training.positions();
    if (this.trainingFolder()) return [this.displayPosition()];
    return this.game.positions().slice(0, this.game.cursor() + 1);
  });
  /** Piece grid of the displayed position, as returned by chess.js. */
  readonly board = computed(() => new Chess(this.displayPosition()).board());
  /** True when the engine, as the user's opponent, has to move now. */
  readonly engineTurn = computed(() => {
    this.game.position();
    return (
      this.mode() === 'play' &&
      this.computerGame() &&
      this.engineMode() === 'opponent' &&
      this.game.turn() !== this.playerColor() &&
      !this.game.isGameOver()
    );
  });
  /** Argument of the UCI `position` command for the active mode: the game's move history in play mode, else the displayed FEN. */
  readonly enginePosition = computed(() =>
    this.mode() === 'play' ? this.game.enginePosition() : `fen ${this.displayPosition()}`,
  );
  /** Whether the displayed position is terminal (mate or draw). */
  readonly gameOver = computed(() => {
    this.game.position();
    return this.mode() === 'play'
      ? this.game.isGameOver()
      : new Chess(this.displayPosition()).isGameOver();
  });
  constructor() {
    effect(() => {
      if (this.alwaysAnalyse()) {
        if (this.engineMode() !== 'analysis') this.setEngineMode('analysis');
      } else if (!this.computerGame() && this.engineMode() === 'opponent') {
        this.setEngineMode('off');
      }
    });
    effect(() => {
      const folder = this.trainingFolder();
      if (folder) this.setEngineMode('off');
      this.training.set(null);
      this.trainingError.set('');
      this.selected.set(null);
      this.promotion.set(null);
      if (folder) untracked(() => this.startTraining(folder.color));
    });
    effect(() => {
      const opened = this.openedGame();
      untracked(() => {
        if (opened) this.openSavedGame(opened.pgn, opened.readOnly);
        else if (this.editingSaved()) this.restart();
      });
    });
    effect(() => {
      const game = this.engineGame();
      if (game) untracked(() => this.startEngineGame(game.color, game.strength));
    });
  }

  /** Loads a saved game at its start position, ready to add variations. */
  private openSavedGame(pgn: string, readOnly = false): void {
    this.restart();
    try {
      this.game.loadPgn(pgn);
      this.game.navigate(0);
      this.editingSaved.set(!readOnly);
    } catch (error) {
      console.error('Saved PGN could not be loaded', error);
      this.loadError.set(tr('This saved PGN could not be loaded.'));
    }
  }

  /**
   * Switches the engine mode. Requests that conflict with the current context are ignored:
   * local play is always analysis, and opponent mode needs an engine game in play mode.
   * Requesting analysis while the engine is the opponent only toggles the analysis overlay.
   */
  setEngineMode(mode: EngineMode): void {
    if (this.alwaysAnalyse() && mode !== 'analysis') return;
    if (mode === 'opponent' && (!this.computerGame() || this.mode() !== 'play')) return;
    if (mode === 'analysis' && this.engineMode() === 'opponent') {
      this.engineAnalysis.update((enabled) => !enabled);
      return;
    }
    this.engineMode.set(mode);
    this.engineAnalysis.set(mode === 'analysis');
    this.engineError.set('');
    this.clearSelection();
  }

  /**
   * Restarts the game and starts playing against the engine; ignored outside an engine game in play mode.
   * @param color - Side played by the user.
   * @param strength - Engine level; defaults to the current one.
   */
  startEngineGame(color: Color, strength = this.engineStrength()): void {
    if (!this.computerGame() || this.mode() !== 'play') return;
    const analyse = this.engineAnalysis();
    this.restart();
    this.engineSideChosen.set(true);
    this.playerColor.set(color);
    this.engineStrength.set(strength);
    this.flipped.set(color === 'b');
    this.setEngineMode('opponent');
    this.engineAnalysis.set(analyse);
  }

  /**
   * Discards the current engine game to choose side and level again: in the app frame on its own
   * page, otherwise in the side-selection dialog.
   */
  chooseNewEngineGame(): void {
    if (this.framed()) {
      this.newEngineGame.emit();
      return;
    }
    this.setEngineMode('off');
    this.restart();
    this.engineSideChosen.set(false);
  }

  /** Closes the result dialog and opens the finished engine game in analysis mode. */
  analyseFinishedGame(): void {
    this.resultDismissed.set(true);
    this.reviewing.set(true);
    this.engineMode.set('analysis');
    this.engineAnalysis.set(true);
    this.engineError.set('');
    this.clearSelection();
  }

  /** Closes the result dialog and saves the finished game. */
  saveFinishedGame(): void {
    this.resultDismissed.set(true);
    this.save();
  }

  /**
   * Plays the engine's reply on the board. The result is dropped if it is no longer the
   * engine's turn or was computed for a different position; an unplayable move sets an error.
   */
  playEngineMove(result: EngineMove): void {
    if (!this.engineTurn() || result.fen !== this.game.position()) return;
    try {
      const move = new Chess(result.fen).move(result.move);
      this.game.move(move.from, move.to, move.promotion);
      this.clearSelection();
    } catch (error) {
      console.error('Stockfish move could not be played', error);
      this.engineError.set(
        tr('Stockfish returned an invalid move. Return to the menu and start a new game.'),
      );
    }
  }

  /**
   * Starts a training round over the games of the current folder.
   * @param color - Side the user practises; failures are reported through `trainingError`.
   */
  startTraining(color: Color): void {
    const folder = this.trainingFolder();
    if (!folder) return;
    try {
      const session = new TrainingSession();
      session.start(folder.games, color);
      this.training.set(session);
      this.flipped.set(color === 'b');
      this.trainingError.set('');
      this.selected.set(null);
      this.promotion.set(null);
    } catch (error) {
      console.error('Training could not be started', error);
      this.trainingError.set(
        error instanceof Error ? error.message : tr('Training could not be started.'),
      );
    }
  }

  /** Advances training to the next game of the round. */
  nextTrainingGame(): void {
    this.training()?.next();
    this.selected.set(null);
    this.promotion.set(null);
  }

  /** Plays the move the user asked to have revealed. */
  playTrainingSolution(): void {
    this.training()?.playRevealed();
    this.selected.set(null);
    this.promotion.set(null);
  }

  /** Emits the current game as PGN through `saveGame`. */
  save(): void {
    this.saveGame.emit(this.game.pgn());
  }
  /** Emits the opened game with all its variations through `updateGame`. */
  update(): void {
    this.updateGame.emit(this.game.pgn());
  }
  /** Replaces the current game with the given PGN; invalid input sets `pgnImportError`. */
  importPgn(pgn: string): void {
    try {
      this.game.loadPgn(pgn);
      this.editingSaved.set(false);
      this.pgnImportError.set('');
      this.clearSelection();
    } catch (error) {
      console.error('PGN could not be imported', error);
      this.pgnImportError.set(tr('This PGN could not be loaded.'));
    }
  }
  readonly moveHistory = this.game.history;
  /** Deletes a move and its continuations from the current game. */
  removeMove(id: number): void {
    this.game.remove(id);
    this.clearSelection();
  }
  /** Destination squares of the legal moves from the selected square. */
  readonly legalTargets = computed(() => {
    const square = this.selected();
    const position = this.training()?.position() ?? this.game.position();
    return square
      ? new Chess(position).moves({ square, verbose: true }).map((move) => move.to)
      : [];
  });
  readonly status = this.game.status;

  /**
   * Handles a click on a square: selects a piece, or moves the selected piece there.
   * Ignored while choosing the engine side or when it is not the user's turn.
   * Moves that need a promotion choice are parked in `promotion`; in training mode the
   * move is checked against the saved line instead of being played directly.
   */
  select(square: Square): void {
    if (this.choosingEngineSide()) return;
    if (this.trainingFolder()) {
      const training = this.training();
      if (!training || training.complete() || this.promotion()) return;
      const game = new Chess(training.position());
      const from = this.selected();
      const piece = game.get(square);
      if (from && from !== square && piece?.color !== training.color()) {
        const promotion = game
          .moves({ square: from, verbose: true })
          .some((move) => move.to === square && move.isPromotion());
        if (promotion) {
          this.promotion.set({ from, to: square });
        } else {
          training.tryMove(from, square);
          this.selected.set(null);
        }
      } else {
        this.selected.set(piece?.color === training.color() && square !== from ? square : null);
      }
      return;
    }
    if (this.engineTurn() || this.game.isGameOver() || this.promotion()) return;
    const from = this.selected();
    if (from && this.legalTargets().includes(square)) {
      const moves = this.game.moves(from).filter((move) => move.to === square);
      if (moves.some((move) => move.isPromotion())) {
        this.promotion.set({ from, to: square });
      } else {
        this.game.move(from, square);
        this.clearSelection();
      }
      return;
    }
    const piece = this.game.get(square);
    this.selected.set(piece?.color === this.game.turn() && square !== from ? square : null);
  }

  /** Completes the pending promotion move with the chosen piece. */
  promote(piece: Promotion): void {
    const move = this.promotion();
    if (!move) return;
    const training = this.training();
    if (training) {
      training.tryMove(move.from, move.to, piece);
      this.selected.set(null);
      this.promotion.set(null);
      return;
    }
    this.game.move(move.from, move.to, piece);
    this.clearSelection();
  }

  /** Resets the game and engine/result state to a fresh start, detached from a saved game. */
  restart(): void {
    this.engineError.set('');
    this.reviewing.set(false);
    this.resultDismissed.set(false);
    this.loadError.set('');
    this.editingSaved.set(false);
    this.game.reset();
    this.clearSelection();
  }

  /** Steps through the moves with the arrow keys: left and right by one move, up and down to start and end. */
  navigateByKey(event: KeyboardEvent): void {
    if (!this.active() || !this.canNavigate() || this.promotion()) return;
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // Text fields, selects and dialogs need the arrow keys themselves.
    if ((event.target as Element).closest?.('input, textarea, select, dialog')) return;
    const targets: Record<string, number> = {
      ArrowLeft: this.game.cursor() - 1,
      ArrowRight: this.game.cursor() + 1,
      ArrowUp: 0,
      ArrowDown: this.game.timelineMoves().length,
    };
    const index = targets[event.key];
    if (index === undefined) return;
    event.preventDefault();
    this.game.navigate(index);
    this.clearSelection();
  }

  /** Deselects the square and drops any pending promotion. */
  private clearSelection(): void {
    this.selected.set(null);
    this.promotion.set(null);
  }
}
