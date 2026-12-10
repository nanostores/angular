# Nano Stores Angular

<img align="right" width="92" height="92" title="Nano Stores logo"
     src="https://nanostores.github.io/nanostores/logo.svg">

Angular integration for **[Nano Stores]**, a tiny state manager
with many atomic tree-shakable stores.

## How to install

```sh
pnpm add @nanostores/angular
```

## How to use

```ts
import { NANOSTORES, NanostoresService } from '@nanostores/angular';

// your main.ts:
bootstrapApplication(AppComponent, {
  providers: [{ provide: NANOSTORES, useClass: NanostoresService }]
});

// or your NgModule:
@NgModule({ providers: [{ provide: NANOSTORES, useClass: NanostoresService }], ... })
```

**stores/counter.ts:**

```ts
import { atom } from 'nanostores';

export const $counter = atom(0);

export function increase() {
  $counter.set($counter.get() + 1);
}

export function decrease() {
  $counter.set($counter.get() - 1);
}
```

**counter.component.ts:**

```tsx
// example using async pipes:
import { AsyncPipe } from '@angular/common';
import { Component, inject } from '@angular/core';
import { NanostoresService } from '@nanostores/angular';

import { $counter, decrease, increase } from '../stores/counter';

@Component({
  selector: 'app-counter',
  standalone: true,
  imports: [AsyncPipe],
  template: `
    <button (click)="decrease()">−</button>
    {{ counter$ | async }}
    <button (click)="increase()">+</button>
  `
})
export class CounterComponent {
  private nanostores = inject(NanostoresService);

  counter$ = this.nanostores.useStore($counter);
  increase = increase;
  decrease = decrease;
}
```

```tsx
// example using signals:
import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NanostoresService } from '@nanostores/angular';

import { $counter, decrease, increase } from '../stores/counter';

@Component({
  selector: 'app-counter',
  standalone: true,
  template: `
    <button (click)="decrease()">−</button>
    {{ counter() }}
    <button (click)="increase()">+</button>
  `
})
export class CounterComponent {
  private nanostores = inject(NanostoresService);

  counter = toSignal(this.nanostores.useStore($counter), { requireSync: true });
  increase = increase;
  decrease = decrease;
}
```

[nano stores]: https://github.com/nanostores/nanostores/

<a href="https://evilmartians.com/?utm_source=nanostores">
  <img src="https://evilmartians.com/badges/sponsored-by-evil-martians.svg"
       alt="Sponsored by Evil Martians" width="236" height="54">
</a>
