import { Routes } from '@angular/router';
import { RootPage } from './layout/root-page/root-page';
import { Legal } from './features/legal/legal';
import { appPages } from './app-pages.routes';

/**
 * Application routes: the three legal pages (all rendered by {@link Legal}, selected through
 * route `data`), the app at the root with its {@link appPages}, and a catch-all redirect.
 * Route titles are the English defaults; `Legal` overrides them when the language is German.
 */
export const routes: Routes = [
  {
    path: 'impressum',
    component: Legal,
    data: { privacy: false },
    title: 'Legal notice | Grimoire',
  },
  {
    path: 'datenschutz',
    component: Legal,
    data: { privacy: true },
    title: 'Privacy policy | Grimoire',
  },
  {
    path: 'nutzungsbedingungen',
    component: Legal,
    data: { terms: true },
    title: 'Terms of Use | Grimoire',
  },
  {
    path: '',
    component: RootPage,
    children: appPages,
  },
  {
    path: '**',
    redirectTo: '',
  },
];
