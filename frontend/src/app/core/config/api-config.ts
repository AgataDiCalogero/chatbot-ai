import { InjectionToken } from '@angular/core';

/** Origine del backend, senza slash finale. Fornita in app.config.ts dall'environment. */
export const API_BASE_URL = new InjectionToken<string>('API_BASE_URL');
