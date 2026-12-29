import {
  Component,
  InjectionToken,
  TemplateRef,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Chess, Color } from 'chess.js';
import { I18n } from '../../../core/i18n/i18n';
import { TranslatePipe } from '../../../core/i18n/translate-pipe';
import { EngineResult, StockfishEngine } from './stockfish-engine';

/** Second, per-component engine instance that always analyses at full strength while the opponent engine may be weakened. */
const ANALYSIS_ENGINE = new InjectionToken<StockfishEngine>('Stockfish full-strength analysis');
/** Search depth per opponent strength level; index is `strength - 1` (levels 1-10). */
const OPPONENT_DEPTHS = [5, 6, 7, 9, 10, 12, 14, 16, 20, 26] as const;
/** Analysis lines shown at once, and the number of lines that can be paged through. */
const LINES_PER_PAGE = 3;
const MAX_LINES = 9;

/** `off`: engine idle; `analysis`: evaluate the position only; `opponent`: also play the side opposite to the player. */
export type EngineMode = 'off' | 'analysis' | 'opponent';

/** A move chosen by the engine for the position `fen`; `move` is in UCI coordinate notation (e.g. `e7e5`). */
export interface EngineMove {
  fen: string;
  move: string;
}

/**
 * Runs Stockfish for the board: shows the evaluation and best lines and, in opponent mode, plays
 * the side opposite to the player. Provides its own engine instances, so every panel has a separate worker.
 */
@Component({
  selector: 'app-stockfish-panel',
  providers: [StockfishEngine, { provide: ANALYSIS_ENGINE, useClass: StockfishEngine }],
  imports: [TranslatePipe],
  templateUrl: './stockfish-panel.html',
  styleUrl: './stockfish-panel.scss',
})
export class StockfishPanel {
  private static nextTooltipId = 0;
  /** Unique per panel instance, used to build unique element IDs for the variation tooltips. */
  readonly tooltipId = StockfishPanel.nextTooltipId++;
  /** Template with the analysis output, rendered by the parent elsewhere via `ngTemplateOutlet`. */
  readonly analysisView = viewChild<TemplateRef<unknown>>('analysisView');
  private readonly i18n = inject(I18n);
  /** The playing engine; at the opponent's turn it runs weakened (lower skill, limited depth) according to `strength`. */
  readonly engine = inject(StockfishEngine);
  private readonly analysisEngine = inject(ANALYSIS_ENGINE);
  /** FEN of the displayed position; engine results are only shown when they belong to it. */
  readonly position = input(new Chess().fen());
  /** UCI `position` argument for the engine (`fen <fen> [moves ...]`), which may include the move history. */
  readonly enginePosition = input.required<string>();
  readonly mode = input<EngineMode>('off');
  /** In opponent mode, additionally run the full-strength analysis engine (also on the player's turn). */
  readonly analysis = input(false);
  readonly playerColor = input<Color>('w');
  /** Opponent strength, 1 (weakest) to 10; maps to Skill Level, search depth and candidate count. */
  readonly strength = input(5);
  /** When false the engine does not play as opponent, so no search runs in opponent mode and no move is emitted. */
  readonly allowOpponent = input(true);
  /** External game-over flag: stops all searching and suppresses `bestMove`, in addition to the position itself being over. */
  readonly gameOver = input(false);
  /** Emits the engine's move once it is final for the displayed position, in opponent mode on the opponent's turn. */
  readonly bestMove = output<EngineMove>();
  /** Whether the analysis lines can be added to the move history. */
  readonly allowInsert = input(false);
  /** Emits the moves (UCI) of the analysis line the user wants in the move history. */
  readonly insertLine = output<string[]>();
  /** Bumped by `retry()` so the search effects run again with unchanged inputs. */
  private readonly retries = signal(0);
  /** Lines the analysis computes. */
  private readonly lineCount = computed(() => (this.allLines() ? MAX_LINES : LINES_PER_PAGE));
  /**
   * Result to display: the full-strength analysis engine's while the opponent is to move with
   * analysis enabled (the playing engine may be weakened), otherwise the playing engine's.
   */
  readonly analysisResult = computed(() =>
    this.mode() === 'opponent' &&
    this.analysis() &&
    new Chess(this.position()).turn() !== this.playerColor()
      ? this.analysisEngine.result()
      : this.engine.result(),
  );
  /** First engine error of the playing engine or the analysis engine; empty when neither failed. */
  readonly analysisError = computed(() => this.engine.error() || this.analysisEngine.error());
  /** `analysisResult` restricted to the displayed position, so stale results are never shown. */
  private readonly currentAnalysisResult = computed(() => {
    const result = this.analysisResult();
    return result?.fen === this.position() ? result : null;
  });
  /** Human-readable evaluation of the displayed position; empty while no result matches it. */
  readonly evaluation = computed(() =>
    this.formatEvaluation(this.currentAnalysisResult()?.score ?? undefined),
  );
  /** Short evaluation label for the board's bar (`M3`, `-M3`, or pawns with one decimal). */
  readonly barEvaluationLabel = computed(() => {
    const score = this.currentAnalysisResult()?.score;
    if (!score) return '';
    if (score.type === 'mate') {
      return score.value === 0 ? 'M0' : `${score.value > 0 ? 'M' : '-M'}${Math.abs(score.value)}`;
    }
    return (score.value / 100).toFixed(1);
  });
  /** Evaluation for the board's bar in centipawns; a mate is mapped to +/-2000, `null` without a score. */
  readonly barEvaluation = computed(() => {
    const score = this.currentAnalysisResult()?.score;
    if (!score) return null;
    return score.type === 'mate' ? Math.sign(score.value) * 2000 : score.value;
  });

  /** Formats a White-perspective score as translated text: pawns with sign, or a mate announcement. */
  private formatEvaluation(score: EngineResult['score'] | undefined): string {
    if (!score) return '';
    if (score.type === 'mate') {
      if (score.value === 0) return this.i18n.t('Checkmate');
      const moves = Math.abs(score.value);
      return score.value > 0
        ? this.i18n.t('Mate in {moves} for White', { moves })
        : this.i18n.t('Mate in {moves} for Black', { moves });
    }
    const value = score.value / 100;
    return `${value > 0 ? '+' : ''}${value.toFixed(2)}`;
  }
  /** Which group of lines is shown; starts over for every position. */
  private readonly page = linkedSignal({ source: this.position, computation: () => 0 });
  /** Set once further lines were asked for; until then only one page is searched, which is deeper. */
  private readonly allLines = linkedSignal({ source: this.position, computation: () => false });
  /** Number of line groups of the position; `0` once the game is over. */
  readonly pageCount = computed(() => {
    const chess = new Chess(this.position());
    if (this.gameOver() || chess.isGameOver()) return 0;
    return Math.ceil(Math.min(MAX_LINES, chess.moves().length) / LINES_PER_PAGE);
  });
  /**
   * The shown page of variations as numbered SAN text: `moves` holds the first three plies,
   * `extraMoves` the next four, `fullLine` up to 16 plies.
   */
  readonly variations = computed(() => {
    const result = this.currentAnalysisResult();
    if (!result) return [];
    const first = this.page() * LINES_PER_PAGE;
    return result.variations.slice(first, first + LINES_PER_PAGE).map((variation) => {
      const chess = new Chess(result.fen);
      const moves = variation.line.slice(0, 16);
      const line = moves.map((move, index) => {
        const color = chess.turn();
        const number = chess.moveNumber();
        const san = chess.move(move).san;
        if (color === 'w') return `${number}.${san}`;
        return index === 0 ? `${number}... ${san}` : san;
      });
      return {
        rank: variation.rank,
        evaluation: this.formatEvaluation(variation.score),
        moves: line.slice(0, 3).join(' '),
        extraMoves: line.slice(3, 7).join(' '),
        fullLine: line.join(' '),
        uci: moves,
      };
    });
  });

  /** Emits the line. A mouse click also drops the focus, which would keep the tooltip over the other lines. */
  insert(moves: string[], event: MouseEvent): void {
    this.insertLine.emit(moves);
    // `detail` is 0 for keyboard activation, where the focus has to stay.
    if (event.detail) (event.currentTarget as HTMLElement).blur();
  }

  constructor() {
    effect(() => {
      const fen = this.position();
      const position = this.enginePosition();
      const mode = this.mode();
      const player = this.playerColor();
      const gameOver = this.gameOver();
      const allowOpponent = this.allowOpponent();
      const analysis = this.analysis();
      const strength = this.strength();
      const opponentTurn = mode === 'opponent' && new Chess(fen).turn() !== player;
      this.retries();
      const stopped =
        mode === 'off' ||
        gameOver ||
        new Chess(fen).isGameOver() ||
        (mode === 'opponent' &&
          (!allowOpponent || (new Chess(fen).turn() === player && !analysis)));
      const candidateCount =
        opponentTurn && strength >= 1 && strength <= 5 ? Math.max(2, 6 - strength) : 1;
      const opponentDepth =
        opponentTurn && Number.isInteger(strength) && strength >= 1 && strength <= OPPONENT_DEPTHS.length
          ? OPPONENT_DEPTHS[strength - 1]
          : undefined;
      // Only read for an analysis, so that paging never restarts the opponent's search.
      const lineCount = opponentTurn ? candidateCount : this.lineCount();
      untracked(() => {
        if (stopped) this.engine.stop();
        else
          this.engine.search(
            fen,
            position,
            opponentTurn ? Math.round(((strength - 1) * 20) / 9) : 20,
            lineCount,
            opponentTurn,
            opponentDepth,
          );
      });
    });
    effect(() => {
      const fen = this.position();
      const position = this.enginePosition();
      const needed =
        this.mode() === 'opponent' &&
        this.analysis() &&
        this.allowOpponent() &&
        !this.gameOver() &&
        !new Chess(fen).isGameOver() &&
        new Chess(fen).turn() !== this.playerColor();
      this.retries();
      if (!needed) {
        untracked(() => this.analysisEngine.stop());
        return;
      }
      const lineCount = this.lineCount();
      untracked(() => this.analysisEngine.search(fen, position, 20, lineCount, false));
    });
    effect(() => {
      const result: EngineResult | null = this.engine.result();
      if (
        result?.bestMove &&
        result.fen === this.position() &&
        this.mode() === 'opponent' &&
        this.allowOpponent() &&
        !this.gameOver() &&
        new Chess(result.fen).turn() !== this.playerColor()
      ) {
        const move = result.bestMove;
        untracked(() => this.bestMove.emit({ fen: result.fen, move }));
      }
    });
  }

  /**
   * Shows the next group of lines and starts over after the last one. The first use restarts
   * the analysis with more lines.
   */
  nextLines(): void {
    this.allLines.set(true);
    this.page.update((page) => (page + 1) % this.pageCount());
  }

  /** Starts a fresh engine for both searches and re-runs the search effects, e.g. after an engine error. */
  retry(): void {
    this.engine.reset();
    this.analysisEngine.reset();
    this.retries.update((value) => value + 1);
  }
}
