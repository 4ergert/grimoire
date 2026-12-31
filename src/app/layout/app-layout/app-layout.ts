import { Component, DestroyRef, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { Auth } from '../../core/auth/auth';
import { Workspace } from '../../core/services/workspace';
import { Home } from '../../features/home/home';
import { PlayGround } from '../../features/board/play-ground/play-ground';
import { LegalFooter } from '../../shared/legal-footer/legal-footer';
import { LanguageSwitcher } from '../../shared/language-switcher/language-switcher';
import { TranslatePipe } from '../../core/i18n/translate-pipe';

const TITLES: Partial<Record<string, string>> = {
  '/repertoire': 'Repertoire',
  '/stockfish': 'Stockfish',
  '/about': 'About',
  '/settings': 'Settings',
};

/**
 * Frame of the signed-in app: sidebar navigation around the current page. The board is kept
 * here rather than in its route, so that visiting other pages does not reset it.
 * Unverified users see the home page with the verification actions instead of the other pages,
 * except About and Settings.
 */
@Component({
  selector: 'app-layout',
  imports: [
    RouterLink,
    RouterOutlet,
    Home,
    PlayGround,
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
  readonly title = computed(() => TITLES[this.path()] ?? 'Home');
  /** Whether the page of the route is shown; About and Settings need no verified email. */
  readonly showsPage = computed(
    () => this.auth.emailVerified() || ['/about', '/settings'].includes(this.path()),
  );

  constructor() {
    // A board must not outlive the session it was opened in.
    inject(DestroyRef).onDestroy(() => this.workspace.closeBoard());
  }
}
