import { Component, OnInit, PendingTasks, inject, input, output, signal } from '@angular/core';
import { GameFolder } from '../../../core/library/game-folder';
import { GameLibrary as Library } from '../../../core/library/game-library';
import { TranslatePipe } from '../../../core/i18n/translate-pipe';
import { tr } from '../../../core/i18n/i18n';

/** Repertoire list of the home page; changes to folders happen in the game library. */
@Component({
  selector: 'app-repertoire-overview',
  imports: [TranslatePipe],
  templateUrl: './repertoire-overview.html',
  styleUrl: './repertoire-overview.scss',
})
export class RepertoireOverview implements OnInit {
  private readonly library = inject(Library);
  private readonly tasks = inject(PendingTasks);
  /** True while a parent-driven operation runs; disables the controls. */
  readonly pending = input(false);
  /** Emits the folder the user wants to practise. */
  readonly practise = output<GameFolder>();
  /** Emits when the user wants to view or manage the repertoires. */
  readonly openLibrary = output<void>();
  readonly folders = signal<GameFolder[]>([]);
  readonly loading = signal(true);
  readonly error = signal('');

  ngOnInit(): void {
    this.tasks.run(() => this.load());
  }

  private async load(): Promise<void> {
    try {
      this.folders.set(await this.library.list());
    } catch (error) {
      console.error('Repertoires could not be loaded', error);
      this.error.set(
        error instanceof Error
          ? error.message
          : tr('The game library could not be accessed. Please try again.'),
      );
    } finally {
      this.loading.set(false);
    }
  }
}
