import { Injectable, signal } from '@angular/core';

const STORAGE_KEY = 'grimoire.startAtHome';

/**
 * Which page greets the user after signing in: About, which explains the app to newcomers, until
 * they choose the home page. Stored in the browser.
 */
@Injectable({ providedIn: 'root' })
export class StartPage {
  private readonly home = signal(restore());
  /** Whether the app starts on the home page instead of About. */
  readonly atHome = this.home.asReadonly();

  setAtHome(atHome: boolean): void {
    this.home.set(atHome);
    try {
      localStorage.setItem(STORAGE_KEY, String(atHome));
    } catch {
      // Storage can be unavailable (private mode); the choice then lasts for this session only.
    }
  }
}

function restore(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}
