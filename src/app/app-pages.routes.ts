import { Routes } from '@angular/router';
import { Home } from './features/home/home';
import { Repertoire } from './features/library/repertoire';
import { BoardPage } from './features/board/board-page';
import { About } from './features/about/about';
import { AccountSettings } from './features/auth/account-settings/account-settings';
import { EngineSetup } from './features/board/engine-setup/engine-setup';

/** Pages shown inside the frame of the signed-in app. */
export const appPages: Routes = [
  { path: '', component: Home, pathMatch: 'full' },
  { path: 'repertoire', component: Repertoire },
  { path: 'play', component: BoardPage },
  // Not `stockfish`: the engine files are in a folder of that name, which the web server would serve.
  { path: 'engine', component: EngineSetup },
  { path: 'about', component: About },
  { path: 'settings', component: AccountSettings },
];
