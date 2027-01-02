import { Component, ElementRef, afterNextRender, computed, inject, input, output, signal } from '@angular/core';
import { Square } from 'chess.js';
import { tr } from '../../../core/i18n/i18n';
import { TranslatePipe } from '../../../core/i18n/translate-pipe';

/** Piece a pawn can be promoted to, in chess.js notation (queen, rook, bishop, knight). */
export type Promotion = 'q' | 'r' | 'b' | 'n';

/**
 * Circle of rune stones laid over the board that lets the user pick the piece for a pending
 * pawn promotion, or cancel the move.
 */
@Component({
  selector: 'app-promotion-controls',
  imports: [TranslatePipe],
  styleUrl: './promotion-controls.scss',
  template: `
    <div class="promotion" role="group" [attr.aria-label]="'Choose promotion piece' | t">
      <p class="hidden">{{ 'Promote pawn on {square}:' | t: { square: square() } }}</p>
      @for (piece of promotions; track piece) {
        <button type="button" class="stone" [class]="files[piece]" [class.active]="active() === piece"
          (click)="choose.emit(piece)" (mouseenter)="active.set(piece)" (focus)="active.set(piece)">
          <img [src]="'/img/chess-pieces/' + color() + '-' + files[piece] + '.svg'" alt="" />
          <span class="hidden">{{ pieceNames[piece] | t }}</span>
        </button>
      }
      <div class="center">
        <span class="name" aria-hidden="true">{{ pieceNames[active()] | t }}</span>
        <button type="button" class="cancel" (click)="cancel.emit()">{{ 'Cancel' | t }}</button>
      </div>
    </div>
  `,
  host: {
    '[class.black]': "color() === 'black'",
    '(document:keydown.escape)': 'cancel.emit()',
  },
})
export class PromotionControls {
  /** Destination square of the promoting pawn, shown in the prompt. */
  readonly square = input.required<Square>();
  /** Emits the selected promotion piece. */
  readonly choose = output<Promotion>();
  /** Emits when the user abandons the promotion. */
  readonly cancel = output<void>();
  /** Color of the promoting pawn, which follows from the rank it reaches. */
  readonly color = computed(() => (this.square().endsWith('8') ? 'white' : 'black'));
  /** Piece shown as highlighted and named in the center of the circle. */
  readonly active = signal<Promotion>('q');
  /** Selectable pieces in display order. */
  readonly promotions: readonly Promotion[] = ['q', 'r', 'b', 'n'];
  /** Names used for the image file and the position in the circle. */
  readonly files: Record<Promotion, string> = { q: 'queen', r: 'rook', b: 'bishop', n: 'knight' };
  /** Translatable display names for each promotion piece. */
  readonly pieceNames: Record<Promotion, string> = {
    q: tr('Queen'),
    r: tr('Rook'),
    b: tr('Bishop'),
    n: tr('Knight'),
  };

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef);
    // The board is disabled meanwhile, so the keyboard continues on the queen.
    afterNextRender(() => host.nativeElement.querySelector('button')?.focus({ preventScroll: true }));
  }
}
