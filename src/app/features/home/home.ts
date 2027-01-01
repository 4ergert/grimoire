import { Component, inject } from '@angular/core';
import { Auth } from '../../core/auth/auth';
import { Workspace } from '../../core/services/workspace';
import { CustomButton } from '../../shared/button/button';
import { GlowButton } from '../../shared/glow-button/glow-button';
import { TranslatePipe } from '../../core/i18n/translate-pipe';
import { RepertoireOverview } from './repertoire-overview/repertoire-overview';

/** Start page of the signed-in app: hero and repertoire list, or the e-mail verification prompts. */
@Component({
  selector: 'app-home',
  imports: [CustomButton, GlowButton, RepertoireOverview, TranslatePipe],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  readonly auth = inject(Auth);
  readonly workspace = inject(Workspace);
}
