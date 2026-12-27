import { Component, inject } from '@angular/core';
import { Auth } from '../../shared/services/auth';
import { Workspace } from '../../shared/services/workspace';
import { CustomButton } from '../../shared/components/button/button';
import { TranslatePipe } from '../../shared/i18n/translate-pipe';
import { RepertoireOverview } from '../../shared/components/repertoire-overview/repertoire-overview';

/** Start page of the signed-in app: hero and repertoire list, or the e-mail verification prompts. */
@Component({
  selector: 'app-home',
  imports: [CustomButton, RepertoireOverview, TranslatePipe],
  templateUrl: './home.html',
  styleUrl: './home.scss',
})
export class Home {
  readonly auth = inject(Auth);
  readonly workspace = inject(Workspace);
}
