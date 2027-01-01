import { Component } from '@angular/core';
import { TranslatePipe } from '../../core/i18n/translate-pipe';

/** Description of the app, shared by the About page and the dialog of the sign-in screen. */
@Component({
  selector: 'app-about-text',
  imports: [TranslatePipe],
  template: `
    <h3>{{ 'Your spellbook of openings' | t }}</h3>
    <p>
      {{
        'Mages collected their formulas in a grimoire. Yours holds your openings: every variation you have played, checked and found good. Open it and practise until the move comes by itself.'
          | t
      }}
    </p>
    <p class="note">
      {{
        'You can also play against Stockfish. Without an account you can practise the example repertoire. Built with Angular, TypeScript, chess.js, Stockfish.js and Firebase.'
          | t
      }}
    </p>
  `,
  styles: `
    :host {
      display: block;
    }

    h3 {
      margin: 0 0 12px;
      color: var(--accent);
      font: 400 26px/1.3 Georgia, serif;
    }

    p {
      margin: 0;
      line-height: 1.6;
    }

    .note {
      margin-top: 24px;
      font-size: 13px;
      opacity: 0.75;
    }
  `,
})
export class AboutText {}
