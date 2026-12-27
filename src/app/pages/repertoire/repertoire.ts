import { Component, OnDestroy, inject } from '@angular/core';
import { GameLibrary } from '../../shared/components/game-library/game-library';
import { Workspace } from '../../shared/services/workspace';

/** Route of the game library; offers the game passed from the board for saving. */
@Component({
  selector: 'app-repertoire',
  imports: [GameLibrary],
  template: `
    <app-game-library [pgn]="workspace.savePgn()" (openGame)="workspace.openSavedGame($event)"
      (practise)="workspace.startTraining($event)" (create)="workspace.startPlaying()" />
  `,
  styles: `:host { display: block; margin-top: 28px; }`,
})
export class Repertoire implements OnDestroy {
  readonly workspace = inject(Workspace);

  ngOnDestroy(): void {
    this.workspace.savePgn.set('');
  }
}
