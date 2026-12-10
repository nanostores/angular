import { atom } from "nanostores";

export const $counter = atom(0);

export function increase(): void {
  $counter.set($counter.get() + 1);
}

export function decrease(): void {
  $counter.set($counter.get() - 1);
}
