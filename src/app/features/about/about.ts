import { Component } from '@angular/core';
import { AboutText } from '../../shared/about-text/about-text';
import { TranslatePipe } from '../../core/i18n/translate-pipe';

/** About page of the signed-in app. */
@Component({
  selector: 'app-about',
  imports: [AboutText, TranslatePipe],
  template: `
    <section aria-labelledby="about-title">
      <header>
        <h2 id="about-title">{{ 'About' | t }}</h2>
      </header>
      <app-about-text />
    </section>
  `,
  styles: `
    :host {
      display: block;
      margin-top: 28px;
      color: var(--text);
    }

    header {
      margin-bottom: 32px;
      padding-left: 25px;
      border-left: 2px solid var(--accent);
    }

    h2 {
      margin: 0;
      color: #faf7f3;
      font: 400 40px/1.25 Georgia, serif;
    }

    app-about-text {
      max-width: 60ch;
    }
  `,
})
export class About {}
