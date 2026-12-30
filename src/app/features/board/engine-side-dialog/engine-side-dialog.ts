import { Component, ElementRef, afterNextRender, input, output, signal, viewChild } from '@angular/core';
import { Color } from 'chess.js';
import { CustomButton } from '../../../shared/button/button';
import { EngineStrength } from '../engine-strength/engine-strength';
import { TranslatePipe } from '../../../core/i18n/translate-pipe';

/** Settings chosen for a game against the engine. */
export interface EngineGameOptions {
  /** Side the user plays. */
  color: Color;
  /** Engine level, 1 (weakest) to 10 (strongest). */
  strength: number;
}

/** Modal dialog for choosing side and engine strength before playing against Stockfish; opens itself after the first render. */
@Component({
  selector: 'app-engine-side-dialog',
  imports: [CustomButton, EngineStrength, TranslatePipe],
  templateUrl: './engine-side-dialog.html',
  styleUrl: './engine-side-dialog.scss',
})
export class EngineSideDialog {
  /** Emits the chosen side together with the selected strength. */
  readonly choose = output<EngineGameOptions>();
  /** Currently selected engine level, bound to the strength selector. */
  readonly strength = signal(1);
  /** Emits when the user goes back or dismisses the dialog. */
  readonly cancel = output<void>();
  /** Whether practising the example repertoire is offered. */
  readonly showExample = input(false);
  readonly practiseExample = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    afterNextRender(() => this.dialog().nativeElement.showModal());
  }
}
