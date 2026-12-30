import { Component, model } from '@angular/core';
import { TranslatePipe } from '../../../core/i18n/translate-pipe';
import { tr } from '../../../core/i18n/i18n';

const GIVES_AWAY_PIECES = tr('Often gives pieces away.');
const FREQUENT_MISTAKES = tr('Makes frequent mistakes that you can exploit.');
const STILL_BLUNDERS = tr('Usually plays sensibly, but still blunders.');
const OCCASIONAL_MISTAKES = tr('Plays well, with the occasional serious mistake.');

/** Name and playing style of the levels 1 to 10. */
const LEVELS = [
  { value: 1, name: tr('Newcomer'), description: GIVES_AWAY_PIECES },
  { value: 2, name: tr('Beginner'), description: GIVES_AWAY_PIECES },
  { value: 3, name: tr('Apprentice'), description: FREQUENT_MISTAKES },
  { value: 4, name: tr('Casual player'), description: FREQUENT_MISTAKES },
  { value: 5, name: tr('Hobby player'), description: STILL_BLUNDERS },
  { value: 6, name: tr('Intermediate'), description: STILL_BLUNDERS },
  { value: 7, name: tr('Experienced'), description: OCCASIONAL_MISTAKES },
  { value: 8, name: tr('Strong'), description: OCCASIONAL_MISTAKES },
  { value: 9, name: tr('Very strong'), description: tr('Calculates deeply, but often takes only the second-best move.') },
  { value: 10, name: tr('Maximum'), description: tr('Always plays its best move.') },
];

/** Select box for the engine level; supports two-way binding via `[(strength)]`. */
@Component({
  selector: 'app-engine-strength',
  imports: [TranslatePipe],
  template: `
    <label class="engine-strength-label" for="engine-strength">{{ 'Level (1–10)' | t }}</label>
    <select
      id="engine-strength"
      aria-describedby="engine-strength-description"
      #strengthSelect
      (change)="strength.set(+strengthSelect.value)"
    >
      @for (level of levels; track level.value) {
        <option [value]="level.value" [selected]="level.value === strength()">
          {{ level.value }} – {{ level.name | t }}
        </option>
      }
    </select>
    <p id="engine-strength-description">{{ levels[strength() - 1].description | t }}</p>
  `,
  styles: `
    :host {
      display: block;
    }

    select {
      width: 100%;
      display: block;
      margin: 8px auto;
      padding: 15px 8px;
      border: none;
      background-image: linear-gradient(to right, #190a059a 10%, #ffffff3c 100%);
      background-color: transparent;
      background-size: 200% auto;
      color: rgba(255, 255, 255, 0.781);
      box-shadow: 0 0 5px #000000;
      font-size: 16px;
      font-weight: bold;
      text-align: center;
      transition: 0.5s;
      cursor: pointer;
    }

    select:hover {
      background-position: right center;
      color: #fefefe;
      text-shadow: 0 0 5px #000000;
      box-shadow: 0 0 15px #ffffff;
    }

    select:focus-visible {
      outline: 2px solid var(--text);
      outline-offset: 3px;
    }

    p {
      /* Room for two lines, so that the dialog does not jump between levels. */
      margin: 0;
      font-size: 14px;
      line-height: 1.5;
    }

    .engine-strength-label {
      margin-top: 32px;
    }
  `,
})
export class EngineStrength {
  /** Selected engine level (1–10). */
  readonly strength = model(1);
  /** Selectable levels. */
  readonly levels = LEVELS;
}
