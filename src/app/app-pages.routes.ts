import { Routes } from '@angular/router';
import { Home } from './features/home/home';
import { Repertoire } from './features/library/repertoire';
import { BoardPage } from './features/board/board-page';

/** Pages shown inside the frame of the signed-in app. */
export const appPages: Routes = [
  { path: '', component: Home, pathMatch: 'full' },
  { path: 'repertoire', component: Repertoire },
  { path: 'play', component: BoardPage },
];
