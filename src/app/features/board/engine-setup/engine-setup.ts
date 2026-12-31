import { Component, inject, signal } from '@angular/core';
import { Color } from 'chess.js';
import { Workspace } from '../../../core/services/workspace';
import { CustomButton } from '../../../shared/button/button';
import { TranslatePipe } from '../../../core/i18n/translate-pipe';
import { EngineStrength } from '../engine-strength/engine-strength';

/** Page for choosing level and side of a game against Stockfish; the board opens once a side is chosen. */
@Component({
  selector: 'app-engine-setup',
  imports: [CustomButton, EngineStrength, TranslatePipe],
  templateUrl: './engine-setup.html',
  styleUrl: './engine-setup.scss',
})
export class EngineSetup {
  readonly workspace = inject(Workspace);
  readonly strength = signal(1);

  start(color: Color): void {
    this.workspace.startEngineGame({ color, strength: this.strength() });
  }
}
