import { Component } from '@angular/core';
import { AppShell } from '../app-shell/app-shell';
import { TranslatePipe } from '../../core/i18n/translate-pipe';

@Component({
  selector: 'app-login',
  imports: [AppShell, TranslatePipe],
  templateUrl: './login.html',
  styleUrl: './login.scss',
})
/** Landing page at the root route; shows a background image behind the app shell. */
export class Login {}
