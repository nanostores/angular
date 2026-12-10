// A small app that uses @nanostores/angular with the README's patterns:
// the async pipe and toSignal().
// compat/run.mjs builds it against several Angular and nanostores versions,
// renders it in headless Chrome and checks the text of every [id] element.
import { $counter, $doubled, $profile, $temp, $tempUnmounted, $user, Post } from './stores';
import { Component, ErrorHandler, OnInit, inject, signal } from '@angular/core';
import { NANOSTORES, NanostoresService } from '@nanostores/angular';
import { Observable, switchMap } from 'rxjs';
import { AsyncPipe } from '@angular/common';
import { bootstrapApplication } from '@angular/platform-browser';
import { changeDetectionProviders } from './change-detection';
import { toSignal } from '@angular/core/rxjs-interop';

function reportError(error: unknown): void {
  const pre = document.createElement('pre');
  pre.id = 'error';
  pre.textContent = String(error instanceof Error ? error.stack ?? error : error);
  document.body.append(pre);
}

window.addEventListener('error', event => reportError(event.error ?? event.message));
window.addEventListener('unhandledrejection', event => reportError(event.reason));

// Async pipe, as in the README's first example, with every store kind.
@Component({
  selector: 'app-async-pipe',
  standalone: true,
  imports: [AsyncPipe],
  template: `
    <p id="counter">{{ counter$ | async }}</p>
    <p id="doubled">{{ doubled$ | async }}</p>
    <p id="user">{{ (user$ | async)?.name }}</p>
    @if (post$ | async; as post) {<p id="post">{{ post.id }}: {{ post.title }}</p>}
  `,
})
class AsyncPipeComponent {
  private nanostores = inject(NanostoresService);

  counter$ = this.nanostores.useStore($counter);
  doubled$ = this.nanostores.useStore($doubled);
  user$ = this.nanostores.useStore($user);
  post$: Observable<{ id: string; title: string }> = this.nanostores
    .useStore($profile)
    .pipe(switchMap(({ userId }) => this.nanostores.useStore(Post(userId))));
}

// toSignal(), as in the README's second example.
@Component({
  selector: 'app-signal',
  standalone: true,
  template: '<p id="signal">User name is {{ user().name }}</p>',
})
class SignalComponent {
  private nanostores = inject(NanostoresService);

  user = toSignal(this.nanostores.useStore($user), { requireSync: true });
}

@Component({
  selector: 'app-temp',
  standalone: true,
  imports: [AsyncPipe],
  template: '<p id="temp">{{ temp$ | async }}</p>',
})
class TempComponent {
  temp$ = inject(NanostoresService).useStore($temp);
}

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [AsyncPipe, AsyncPipeComponent, SignalComponent, TempComponent],
  template: `
    <app-async-pipe />
    <app-signal />
    @if (showTemp()) {<app-temp />}
    <p id="temp-unmounted">{{ tempUnmounted$ | async }}</p>
  `,
})
class AppComponent implements OnInit {
  showTemp = signal(true);
  tempUnmounted$ = inject(NanostoresService).useStore($tempUnmounted);

  ngOnInit() {
    // Change every store after the first render, as user actions would.
    setTimeout(() => {
      $counter.set(2);
      $user.setKey('name', 'Updated');
      $profile.set({ userId: '2' });
      this.showTemp.set(false);
    }, 100);
  }
}

bootstrapApplication(AppComponent, {
  providers: [
    ...changeDetectionProviders,
    { provide: ErrorHandler, useValue: { handleError: reportError } },
    { provide: NANOSTORES, useClass: NanostoresService },
  ],
}).catch(reportError);
