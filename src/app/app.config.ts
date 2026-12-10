import { registerLocaleData } from '@angular/common';
import localeEs from '@angular/common/locales/es-EC';
import { ApplicationConfig, ErrorHandler, LOCALE_ID, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { environment } from '../environments/environment';
import { routes } from './app.routes';

if (!environment.demoMode) {
  console.warn('Hendrix POS sigue sin un backend. No desactives demoMode hasta conectar Supabase.');
}

registerLocaleData(localeEs);

class DemoErrorHandler implements ErrorHandler {
  handleError(error: unknown): void {
    console.error(error);
  }
}

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    { provide: LOCALE_ID, useValue: 'es-EC' },
    { provide: ErrorHandler, useClass: DemoErrorHandler },
  ],
};
