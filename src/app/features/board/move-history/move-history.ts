import {
  Component,
  DestroyRef,
  ElementRef,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { HistoryMove, TurnRow, Variation } from '../sessions/game-session';
import { tr } from '../../../core/i18n/i18n';
import { TranslatePipe } from '../../../core/i18n/translate-pipe';

/** Number of lines including their sub-variations. */
function lineCount(variations: Variation[]): number {
  return variations.reduce((sum, variation) => sum + 1 + lineCount(variation.variations), 0);
}

function containsMove(variations: Variation[], id: number): boolean {
  return variations.some(
    (variation) => variation.moves.some((move) => move.id === id) || containsMove(variation.variations, id),
  );
}

/** Identifies a turn across updates of the history. */
function turnKey(row: TurnRow): number {
  return (row.white ?? row.black)!.id;
}

/**
 * Move list of a game: the main line as a table of turns, with the variations of a turn as a
 * collapsible tree below it.
 *
 * Optionally offers move navigation, per-move comments, removing moves, PGN import (when empty),
 * saving and copying the PGN.
 */
@Component({
  selector: 'app-move-history',
  styleUrl: './move-history.scss',
  imports: [NgTemplateOutlet, TranslatePipe],
  template: `
    <section class="move-history" [attr.aria-label]="'Move history' | t">
      <header class="move-history-header">
        <h2>{{ 'History' | t }}</h2>
        <div class="header-actions">
          @if (showSave()) {
            <button class="save_button" type="button" [disabled]="!canSave()" (click)="save.emit()">
              {{ 'Save to repertoire' | t }}
            </button>
          }
          @if (showUpdate()) {
            <button class="save_button update_button" type="button" [disabled]="!hasChanges() || saving()"
              (click)="update.emit()">
              {{ (hasChanges() ? 'Save changes' : 'Saved') | t }}
            </button>
          }
        </div>
      </header>
      @if (history().length) {
        <table>
          <thead>
            <tr>
              <th scope="col">{{ 'Move' | t }}</th>
              <th scope="col">{{ 'White' | t }}</th>
              <th scope="col">{{ 'Black' | t }}</th>
              @if (allowComments()) {
                <th scope="col" class="comment-col"><span class="visually-hidden">{{ 'Comment' | t }}</span></th>
              }
            </tr>
          </thead>
          <tbody>
            @for (row of history(); track $index) {
              <tr class="turn-row" [class.has-tree]="isOpen(row)">
                <th scope="row">{{ row.number }}.</th>
                @for (move of [row.white, row.black]; track $index) {
                  <td>
                    @if (move) {
                      <ng-container *ngTemplateOutlet="moveLink; context: { $implicit: move }" />
                    } @else if ($first) {
                      &hellip;
                    }
                    @if (row.variations.length && move && move === (row.black ?? row.white)) {
                      <button class="variation-toggle" type="button" [attr.aria-expanded]="isOpen(row)"
                        [attr.aria-label]="
                          'Variations of move {number} ({count})'
                            | t: { number: row.number, count: row.variations.length }
                        "
                        (click)="toggleVariations(row)">
                        <span aria-hidden="true">{{ isOpen(row) ? '&#9662;' : '&#9656;' }}</span>
                        {{ row.variations.length }}
                      </button>
                    }
                  </td>
                }
                @if (allowComments()) {
                  <td class="comment-col">
                    <ng-container *ngTemplateOutlet="commentButton; context: { $implicit: commentTarget(row) }" />
                  </td>
                }
              </tr>
              @for (move of [row.white, row.black]; track $index) {
                @if (move && editingId() === move.id) {
                  <tr class="comment-row">
                    <td [attr.colspan]="allowComments() ? 4 : 3">
                      <ng-container *ngTemplateOutlet="commentEditor; context: { $implicit: move }" />
                    </td>
                  </tr>
                } @else if (move?.comment) {
                  <tr class="comment-row">
                    <td class="comment-text" [attr.colspan]="allowComments() ? 4 : 3">{{ move!.comment }}</td>
                  </tr>
                }
              }
              @if (isOpen(row)) {
                <tr class="variation-row">
                  <td [attr.colspan]="allowComments() ? 4 : 3">
                    <ul class="variation-tree">
                      @for (variation of row.variations; track variation.moves[0].id) {
                        <ng-container *ngTemplateOutlet="branch; context: { $implicit: variation }" />
                      }
                    </ul>
                  </td>
                </tr>
              }
            }
          </tbody>
        </table>
      } @else {
        @if (showImport()) {
          @if (importOpen()) {
            <form (submit)="$event.preventDefault(); importPgn.emit(pgnInput.value)">
              <label for="pgn-input">{{ 'PGN' | t }}</label>
              <textarea #pgnInput id="pgn-input" rows="5" required></textarea>
              <div class="load_game">
                <button class="save_button" type="submit">{{ 'load game' | t }}</button>
                <button class="save_button" type="button" (click)="importOpen.set(false)">{{ 'cancel' | t }}</button>
              </div>
            </form>
            @if (importError()) {
              <p role="alert">{{ importError() | t }}</p>
            }
          } @else {
            <button class="save_button" type="button" (click)="importOpen.set(true)">
              {{ 'Insert PGN' | t }}
            </button>
          }
        } @else {
          <p>{{ 'No moves yet.' | t }}</p>
        }
      }
      @if (history().length && (pgn() || (allowComments() && currentId()))) {
        <footer class="move-history-footer">
          @if (allowComments() && currentId()) {
            <button class="save_button remove_button" type="button" (click)="remove.emit(currentId())">
              {{ 'Delete from this move' | t }}
            </button>
          }
          @if (pgn()) {
            <button class="save_button copy_button" type="button" (click)="copyPgn()">
              {{ copyLabel() | t }}
            </button>
          }
        </footer>
      }
    </section>

    <ng-template #branch let-variation>
      <li>
        <div class="variation-line">
          @for (move of variation.moves; track move.id) {
            <span class="ply">
              @if (move.label) {
                <span class="move-label">{{ move.label }}</span>
              }
              <ng-container *ngTemplateOutlet="moveLink; context: { $implicit: move }" />
            </span>
            @if (allowComments() && move.id === currentId()) {
              <ng-container *ngTemplateOutlet="commentButton; context: { $implicit: move }" />
            }
            @if (move.comment && editingId() !== move.id) {
              <span class="comment-text">{{ move.comment }}</span>
            }
          }
          @for (move of variation.moves; track move.id) {
            @if (editingId() === move.id) {
              <ng-container *ngTemplateOutlet="commentEditor; context: { $implicit: move }" />
            }
          }
        </div>
        @if (variation.variations.length) {
          <ul>
            @for (child of variation.variations; track child.moves[0].id) {
              <ng-container *ngTemplateOutlet="branch; context: { $implicit: child }" />
            }
          </ul>
        }
      </li>
    </ng-template>

    <ng-template #moveLink let-move>
      @if (showNavigation()) {
        <button class="move-link" type="button" [attr.aria-pressed]="currentId() === move.id"
          (click)="navigate.emit(move.id)">
          {{ move.san }}
        </button>
      } @else {
        {{ move.san }}
      }
    </ng-template>

    <ng-template #commentButton let-move>
      <button class="comment-button" type="button"
        [attr.aria-label]="(move.comment ? 'Edit comment for {move}' : 'Add comment to {move}') | t: { move: move.name }"
        [attr.aria-pressed]="editingId() === move.id" [class.has-comment]="!!move.comment"
        (click)="toggleEditing(move.id)">
        <span aria-hidden="true">&#x1F4AC;</span>
      </button>
    </ng-template>

    <ng-template #commentEditor let-move>
      <input #commentInput class="comment-input" type="text" maxlength="500"
        [attr.aria-label]="'Comment for {move}' | t: { move: move.name }" [value]="move.comment"
        (keydown.enter)="commitComment(move.id, commentInput.value)" (keydown.escape)="editingId.set(null)"
        (blur)="commitComment(move.id, commentInput.value)" />
    </ng-template>
  `,
})
export class MoveHistory {
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private copyTimer: ReturnType<typeof setTimeout> | undefined;
  /** Whether the PGN import form is shown (only relevant while there are no moves). */
  readonly importOpen = signal(false);
  /** Id of the move whose comment is being edited, or `null`. */
  readonly editingId = signal<number | null>(null);
  /** Outcome of the last copy attempt; resets to `idle` after two seconds. */
  readonly copyStatus = signal<'idle' | 'copied' | 'failed'>('idle');
  /** Translated label of the copy button reflecting {@link MoveHistory.copyStatus}. */
  readonly copyLabel = computed(() => {
    const status = this.copyStatus();
    return status === 'copied'
      ? tr('PGN copied')
      : status === 'failed'
        ? tr('Copy failed')
        : tr('Copy PGN');
  });
  private readonly commentInput = viewChild<ElementRef<HTMLInputElement>>('commentInput');
  /** Main line turns and variations of the current game. */
  readonly history = input.required<TurnRow[]>();
  /** Id of the move to mark as current; `0` at the start position. */
  readonly currentId = input(0);
  /** PGN text to copy; the copy button is hidden while empty. */
  readonly pgn = input('');
  /** Enables editing comments and removing moves. */
  readonly allowComments = input(false);
  /** Whether the save button is enabled. */
  readonly canSave = input.required<boolean>();
  /** Renders moves as buttons that emit `navigate`. */
  readonly showNavigation = input(false);
  /** Offers PGN import when there are no moves. */
  readonly showImport = input(false);
  /** Untranslated or translatable error message to show below the import form. */
  readonly importError = input('');
  /** Whether the save button is available. */
  readonly showSave = input(true);
  /** Offers to write the changes back to the opened saved game. */
  readonly showUpdate = input(false);
  /** Whether the game differs from the saved one. */
  readonly hasChanges = input(false);
  /** Whether a save request is in flight. */
  readonly saving = input(false);
  /** Emits when the user asks to save the game to the repertoire. */
  readonly save = output<void>();
  /** Emits when the user asks to save the changes of the opened game. */
  readonly update = output<void>();
  /** Emits the PGN text entered in the import form. */
  readonly importPgn = output<string>();
  /** Emits the id of the clicked move. */
  readonly navigate = output<number>();
  /** Emits the id of a move to delete together with its continuations. */
  readonly remove = output<number>();
  /** Emits the committed comment text for a move; empty text means the comment is to be removed. */
  readonly commentChange = output<{ id: number; text: string }>();

  /** Collapsed turns with the number of lines they had then; new lines open a turn again. */
  private readonly collapsed = signal<ReadonlyMap<number, number>>(new Map());

  constructor() {
    effect(() => this.commentInput()?.nativeElement.focus());
    // The current move must not stay hidden in a collapsed turn.
    effect(() => {
      const id = this.currentId();
      untracked(() => {
        const row = this.history().find((turn) => containsMove(turn.variations, id));
        if (row && !this.isOpen(row)) this.toggleVariations(row);
      });
    });
    afterRenderEffect(() => {
      this.currentId();
      this.showCurrentMove();
    });
    this.destroyRef.onDestroy(() => clearTimeout(this.copyTimer));
  }

  /** Scrolls the list, not the page, so that the current move is visible. */
  private showCurrentMove(): void {
    const list = this.host.nativeElement.querySelector('.move-history')!;
    const move = list.querySelector('.move-link[aria-pressed="true"]');
    if (!move) {
      list.scrollTop = 0;
      return;
    }
    const visible = list.getBoundingClientRect();
    const current = move.getBoundingClientRect();
    if (current.top < visible.top) list.scrollTop -= visible.top - current.top;
    else if (current.bottom > visible.bottom) list.scrollTop += current.bottom - visible.bottom;
  }

  /** Whether the turn has variations and they are shown. */
  isOpen(row: TurnRow): boolean {
    return !!row.variations.length && this.collapsed().get(turnKey(row)) !== lineCount(row.variations);
  }

  toggleVariations(row: TurnRow): void {
    const collapsed = new Map(this.collapsed());
    if (this.isOpen(row)) collapsed.set(turnKey(row), lineCount(row.variations));
    else collapsed.delete(turnKey(row));
    this.collapsed.set(collapsed);
  }

  /** The move a row's comment button refers to: the current one if it is in the row, else the last. */
  commentTarget(row: TurnRow): HistoryMove {
    const current = [row.white, row.black].find((move) => move?.id === this.currentId());
    return current ?? row.black ?? row.white!;
  }

  /** Copies the PGN to the clipboard and shows the result briefly in the button label. */
  async copyPgn(): Promise<void> {
    this.copyStatus.set((await this.writeToClipboard(this.pgn())) ? 'copied' : 'failed');
    clearTimeout(this.copyTimer);
    this.copyTimer = setTimeout(() => this.copyStatus.set('idle'), 2000);
  }

  private async writeToClipboard(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch (error) {
      console.error('PGN could not be copied with the Clipboard API', error);
    }
    // Fallback for insecure contexts or denied permission.
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      area.remove();
    }
  }

  /** Opens the comment editor for a move, or closes it if it is already open for that move. */
  toggleEditing(id: number): void {
    this.editingId.update((current) => (current === id ? null : id));
  }

  /** Closes the editor and emits the comment; ignored if that move is no longer being edited (guards Enter followed by blur). */
  commitComment(id: number, text: string): void {
    if (this.editingId() !== id) return;
    this.editingId.set(null);
    this.commentChange.emit({ id, text });
  }
}
