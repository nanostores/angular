import { atom, computed, map, mapCreator, onMount } from 'nanostores';

export const $counter = atom(1);

export const $doubled = computed($counter, counter => counter * 2);

export const $user = map({ name: 'Initial' });

export const $profile = atom({ userId: '1' });

export const Post = mapCreator<{ id: string; title: string }>((store, id) => {
  store.setKey('title', `Post ${id}`);
});

// Mounted only while <app-temp> is rendered. When its last subscriber is gone,
// nanostores calls the cleanup below, so it shows the subscription was closed.
export const $temp = atom('mounted');

export const $tempUnmounted = atom(false);

onMount($temp, () => () => {
  $tempUnmounted.set(true);
});
