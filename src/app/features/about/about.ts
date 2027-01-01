import { Component, inject } from '@angular/core';
import { AboutText } from '../../shared/about-text/about-text';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { StartPage } from '../../core/services/start-page';

/** About page of the signed-in app. */
@Component({
  selector: 'app-about',
  imports: [AboutText, TranslatePipe],
  template: `
    <section aria-labelledby="about-title">
      <header>
      </header>
      <app-about-text />
      <label class="start_page">
        <input #box type="checkbox" [checked]="startPage.atHome()" (change)="startPage.setAtHome(box.checked)" />
        {{ 'From now on, start on the home page' | t }}
      </label>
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

    .start_page {
      display: flex;
      align-items: center;
      gap: 12px;
      width: fit-content;
      margin-top: 32px;
      cursor: pointer;

      input {
        width: 18px;
        height: 18px;
        margin: 0;
        accent-color: var(--accent);
        cursor: pointer;
      }
    }
  `,
})
export class About {
  readonly startPage = inject(StartPage);
}
