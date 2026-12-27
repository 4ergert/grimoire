import { Component, OnInit, inject } from '@angular/core';
import { Workspace } from '../../shared/services/workspace';

/**
 * Route of the board. The board itself is part of the app layout, so this only opens a fresh
 * one when the address is entered without a board being open, e.g. after a reload.
 */
@Component({
  selector: 'app-board-page',
  template: '',
})
export class BoardPage implements OnInit {
  private readonly workspace = inject(Workspace);

  ngOnInit(): void {
    if (!this.workspace.board()) this.workspace.startPlaying();
  }
}
