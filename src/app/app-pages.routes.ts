import { Routes } from '@angular/router';
import { Home } from './pages/home/home';
import { Repertoire } from './pages/repertoire/repertoire';
import { BoardPage } from './pages/board/board-page';

/** Pages shown inside the frame of the signed-in app. */
export const appPages: Routes = [
  { path: '', component: Home, pathMatch: 'full' },
  { path: 'repertoire', component: Repertoire },
  { path: 'play', component: BoardPage },
];
