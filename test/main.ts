import 'zone.js';
import 'zone.js/testing';
import { NANOSTORES, NanostoresService } from '@nanostores/angular';
import { AppComponent } from './example/app.component';
import { bootstrapApplication } from '@angular/platform-browser';

bootstrapApplication(AppComponent, {
  providers: [{ provide: NANOSTORES, useClass: NanostoresService }],
}).catch(err => console.error(err));
