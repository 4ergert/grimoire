import { Provider } from '@angular/core';
import { FirebaseAuth } from './auth/firebase-auth';
import { AuthBackend } from './auth/auth-backend';
import { FirebaseLibrary } from './library/firebase-library';
import { LibraryBackend } from './library/library-backend';

/** Chooses where accounts and games are stored: to switch providers, replace the classes here. */
export const backendProviders: Provider[] = [
  { provide: AuthBackend, useClass: FirebaseAuth },
  { provide: LibraryBackend, useClass: FirebaseLibrary },
];
