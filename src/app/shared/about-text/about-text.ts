import { Component } from '@angular/core';
import { TranslatePipe } from '../../core/i18n/translate-pipe';

/** Description of the app, shared by the About page and the dialog of the sign-in screen. */
@Component({
  selector: 'app-about-text',
  imports: [TranslatePipe],
  template: `
    <p>
      {{
        'Grimoire is a browser-based chess app for analysis, play and opening practice. You can play against Stockfish at several strength levels or analyze positions, save games as PGN to your own repertoire, replay them, and drill them in randomized training rounds. The interface is available in German and English. Built with Angular, TypeScript, chess.js and Stockfish.js, using Firebase for accounts and storage. The engine runs entirely in the browser, and a guest mode works without an account.'
          | t
      }}
    </p>
  `,
  styles: `
    :host {
      display: block;
    }

    p {
      margin: 0;
      line-height: 1.5;
    }
  `,
})
export class AboutText {}
