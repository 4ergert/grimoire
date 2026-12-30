import { Provider } from '@angular/core';
import { FirebaseLibrary } from './library/firebase-library';
import { LibraryBackend } from './library/library-backend';

/** Chooses where the data is stored: to switch providers, replace the classes here. */
export const backendProviders: Provider[] = [{ provide: LibraryBackend, useClass: FirebaseLibrary }];
