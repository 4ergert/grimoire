import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Auth } from '../../core/services/auth';
import { Workspace } from '../../core/services/workspace';
import { Home } from '../../features/home/home';
import { PlayGround } from '../../features/board/play-ground/play-ground';
import { AboutDialog } from '../../shared/about-dialog/about-dialog';
import { AccountDialog } from '../../features/auth/account-dialog/account-dialog';
import { LegalFooter } from '../../shared/legal-footer/legal-footer';
import { LanguageSwitcher } from '../../shared/language-switcher/language-switcher';
import { TranslatePipe } from '../../core/i18n/translate-pipe';

/**
 * Frame of the signed-in app: sidebar navigation around the current page. The board is kept
 * here rather than in its route, so that visiting other pages does not reset it.
 * Unverified users only see the home page with the verification actions.
 */
@Component({
  selector: 'app-layout',
  imports: [
    RouterLink,
    RouterOutlet,
    Home,
    PlayGround,
    AboutDialog,
    AccountDialog,
    LegalFooter,
    LanguageSwitcher,
    TranslatePipe,
  ],
  templateUrl: './app-layout.html',
  styleUrl: './app-layout.scss',
  host: { '[class.on-board]': 'onBoard()' },
})
export class AppLayout {
  readonly auth = inject(Auth);
  readonly workspace = inject(Workspace);
  private readonly router = inject(Router);
  readonly aboutOpen = signal(false);
  private readonly url = toSignal(
    this.router.events.pipe(
      filter((event) => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects),
    ),
    { initialValue: this.router.url },
  );
  /** Path of the current page without query or fragment. */
  readonly path = computed(() => this.url().split(/[?#]/)[0]);
  /** Whether the board is the visible page. */
  readonly onBoard = computed(() => this.auth.emailVerified() && this.path() === '/play');
  /** The open board as a list, so that the template can create a new component for every start. */
  readonly boards = computed(() => {
    const board = this.workspace.board();
    return board && this.auth.emailVerified() ? [board] : [];
  });
  readonly title = computed(() => (this.path() === '/repertoire' ? 'Repertoire' : 'Home'));

  constructor() {
    // A board must not outlive the session it was opened in.
    inject(DestroyRef).onDestroy(() => this.workspace.closeBoard());
  }
}
