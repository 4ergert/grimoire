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

/** Slider for the engine level; supports two-way binding via `[(strength)]`. */
@Component({
  selector: 'app-engine-strength',
  imports: [TranslatePipe],
  template: `
    @let level = levels[strength() - 1];
    <p class="name">{{ level.name | t }}</p>
    <div class="slider">
      <div class="ticks" aria-hidden="true">
        @for (tick of levels; track tick.value) {
          <i></i>
        }
      </div>
      <input
        #slider
        id="engine-strength"
        type="range"
        min="1"
        [max]="levels.length"
        [value]="strength()"
        [style.--fill]="((strength() - 1) / (levels.length - 1)) * 100 + '%'"
        [attr.aria-label]="'Level (1–10)' | t"
        [attr.aria-valuetext]="level.value + ' – ' + (level.name | t)"
        aria-describedby="engine-strength-description"
        (input)="strength.set(+slider.value)"
      />
    </div>
    <div class="scale" aria-hidden="true">
      <span>1 · {{ 'easy' | t }}</span>
      <span>{{ 'Level {level}' | t: { level: level.value } }}</span>
      <span>{{ 'strong' | t }} · 10</span>
    </div>
    <p id="engine-strength-description">{{ level.description | t }}</p>
  `,
  styles: `
    :host {
      display: block;
    }

    p {
      margin: 0;
      font-size: 14px;
      line-height: 1.5;
    }

    .name {
      color: var(--accent);
      font: 400 22px/1.3 Georgia, serif;
      text-shadow: 0 0 9px color-mix(in srgb, var(--accent) 55%, transparent);
    }

    .slider {
      position: relative;
      margin: 12px 0;
    }

    // One dot per level; the inset puts the outer ones where the thumb stops.
    .ticks {
      position: absolute;
      inset: 0 5px;
      display: flex;
      justify-content: space-between;
      align-items: center;

      i {
        width: 4px;
        height: 4px;
        border-radius: 50%;
        background: #ffffff55;
      }
    }

    input {
      position: relative;
      display: block;
      appearance: none;
      width: 100%;
      height: 28px;
      margin: 0;
      background: transparent;
      cursor: pointer;
    }

    input:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 4px;
    }

    // The browser-specific selectors must not be combined: an unknown one drops the whole rule.
    input::-webkit-slider-runnable-track {
      height: 2px;
      background: linear-gradient(90deg, var(--accent) var(--fill), #ffffff26 var(--fill));
    }

    input::-webkit-slider-thumb {
      appearance: none;
      width: 14px;
      height: 14px;
      margin-top: -6px;
      box-sizing: border-box;
      border: 1px solid var(--accent);
      background: var(--surface);
      box-shadow: 0 0 12px var(--accent), inset 0 0 6px var(--accent);
      transform: rotate(45deg);
    }

    input::-moz-range-track {
      height: 2px;
      background: #ffffff26;
    }

    input::-moz-range-progress {
      height: 2px;
      background: var(--accent);
    }

    input::-moz-range-thumb {
      width: 14px;
      height: 14px;
      box-sizing: border-box;
      border: 1px solid var(--accent);
      border-radius: 0;
      background: var(--surface);
      box-shadow: 0 0 12px var(--accent), inset 0 0 6px var(--accent);
      transform: rotate(45deg);
    }

    .scale {
      display: flex;
      justify-content: space-between;
      margin-bottom: 12px;
      color: var(--secondary);
      font-size: 12px;
    }
  `,
})
export class EngineStrength {
  /** Selected engine level (1–10). */
  readonly strength = model(1);
  /** Selectable levels. */
  readonly levels = LEVELS;
}
