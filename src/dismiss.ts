/** The part of the native module that closes the checkout from code. Not exported by the package. */
export interface Dismissable {
  /** Since 1.2.0. Optional: an app whose native build is older than its JavaScript (a JavaScript-only update) must not crash on it. */
  dismissCheckout?(): void;
}

/** The body of `dismissRaisCheckout`: asks the native module to close the open checkout, and does nothing without one. */
export function dismissThrough(module: Dismissable | null | undefined): void {
  if (module && typeof module.dismissCheckout === "function") module.dismissCheckout();
}
