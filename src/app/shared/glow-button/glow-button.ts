import { Component } from '@angular/core';

/** Button with a fading frame that grows on hover; apply it to a native element as `<button glow-button>`. */
@Component({
  selector: 'button[glow-button]',
  template: '<ng-content />',
  styleUrl: './glow-button.scss',
})
export class GlowButton {}
