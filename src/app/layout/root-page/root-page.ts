import { Component } from '@angular/core';
import { AppShell } from '../app-shell/app-shell';
import { TranslatePipe } from '../../core/i18n/translate-pipe';

@Component({
  selector: 'app-root-page',
  imports: [AppShell, TranslatePipe],
  templateUrl: './root-page.html',
  styleUrl: './root-page.scss',
})
/** Page at the root route; shows a background image behind the app shell. */
export class RootPage {}
