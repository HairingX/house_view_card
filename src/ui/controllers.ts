/**
 * What an element does only while it is on the page: listen to an event, tick, watch its size.
 * Home Assistant takes a card off the page when another view is shown and puts the same element
 * back when its view is shown again, so each of these stops on the way out and starts again on
 * the way back.
 *
 * @packageDocumentation
 */

import type { ReactiveController, ReactiveControllerHost } from "lit";

/** Listens to an event on a target while its host is on the page. */
export class Listener implements ReactiveController {
  readonly #target: EventTarget;
  readonly #type: string;
  readonly #fn: EventListener;
  readonly #capture: boolean;

  constructor(
    host: ReactiveControllerHost,
    target: EventTarget,
    type: string,
    fn: EventListener,
    capture = false,
  ) {
    this.#target = target;
    this.#type = type;
    this.#fn = fn;
    this.#capture = capture;
    host.addController(this);
  }

  /** Starts listening. */
  hostConnected(): void {
    this.#target.addEventListener(this.#type, this.#fn, this.#capture);
  }

  /** Stops listening. */
  hostDisconnected(): void {
    this.#target.removeEventListener(this.#type, this.#fn, this.#capture);
  }
}

/** Calls a function every so often while its host is on the page. */
export class Ticker implements ReactiveController {
  readonly #ms: number;
  readonly #fn: () => void;
  readonly #now: boolean;
  #id: ReturnType<typeof setInterval> | undefined;

  /** @param now - Also call it each time the host comes on the page. */
  constructor(host: ReactiveControllerHost, ms: number, fn: () => void, now = false) {
    this.#ms = ms;
    this.#fn = fn;
    this.#now = now;
    host.addController(this);
  }

  /** Starts ticking. */
  hostConnected(): void {
    if (this.#now) this.#fn();
    clearInterval(this.#id);
    this.#id = setInterval(this.#fn, this.#ms);
  }

  /** Stops ticking. */
  hostDisconnected(): void {
    clearInterval(this.#id);
    this.#id = undefined;
  }
}

/** Stops something when its host leaves the page, and starts it again when the host is back. */
export class Pause implements ReactiveController {
  readonly #stop: () => void;
  readonly #start: () => void;
  #away = false;

  constructor(host: ReactiveControllerHost, stop: () => void, start: () => void) {
    this.#stop = stop;
    this.#start = start;
    host.addController(this);
  }

  /** Starts it again, if it was stopped. */
  hostConnected(): void {
    if (this.#away) this.#start();
    this.#away = false;
  }

  /** Stops it. */
  hostDisconnected(): void {
    this.#away = true;
    this.#stop();
  }
}

/** Calls a function when an element changes size, while its host is on the page. */
export class SizeWatcher implements ReactiveController {
  readonly #el: Element;
  readonly #fn: () => void;
  #observer: ResizeObserver | undefined;

  constructor(host: ReactiveControllerHost, el: Element, fn: () => void) {
    this.#el = el;
    this.#fn = fn;
    host.addController(this);
  }

  /** Starts watching. */
  hostConnected(): void {
    this.#observer ??= new ResizeObserver(() => {
      this.#fn();
    });
    this.#observer.observe(this.#el);
  }

  /** Stops watching. */
  hostDisconnected(): void {
    this.#observer?.disconnect();
  }
}
