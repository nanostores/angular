import { provideZoneChangeDetection } from '@angular/core';

// compat/run.mjs replaces this file for zoneless targets.
export const changeDetectionProviders = [provideZoneChangeDetection()];
