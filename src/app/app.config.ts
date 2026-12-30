import { ApplicationConfig, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { backendProviders } from './core/backend.providers';

/** Application-wide providers: global browser error listeners, the router with {@link routes}, and the backend. */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes),
    ...backendProviders,
  ]
};
