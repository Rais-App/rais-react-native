# Changelog

All notable changes to the Raïs React Native SDK. The SDK follows [semantic versioning](https://semver.org) and requires the iOS SDK 1.2 or a later 1.x (`Rais ~> 1.2`) and the Android SDK 1.2.1 (`app.rais:rais-android:1.2.1`), which draw the checkout. The hosted page of `style: "web"` is Raïs' and improves without an SDK release.

## 1.2.1 (2026-12-22)

- Nothing to change in your code, and nothing in the module (it never reads the sheet: it hands the payment to the native SDKs). With the iOS and Android SDKs 1.2.1 the checkout tells a payer who chose their Raïs balance that it costs less than a card when the merchant passes its processing fees on to the payer (see their changelogs).
- iOS: take `Rais` 1.2.1 (`~> 1.2` already allows it: `pod update Rais`, or set the Podfile's `:tag` to 1.2.1).
- Install: `npm ci` works from a fresh clone, as before. Requires the iOS SDK `Rais ~> 1.2` and `app.rais:rais-android:1.2.1`.

## 1.2.0 (2026-12-09)

- `dismissRaisCheckout()`: closes the open checkout from code, as if the payer had pressed close; the promise of `presentRaisCheckout` then resolves with the outcome so far. A payment being submitted at that moment is answered first: the checkout closes as soon as it has its answer, and the promise resolves with that outcome (`completed` when it was paid). Called right after `presentRaisCheckout`, it closes the checkout as soon as it is on screen. It is the only addition to the API: no result and no error code gained a case, so an app written for 1.1.0 compiles unchanged.
- iOS: `merchantLogoUrl` no longer holds the checkout back (the module used to download the logo first, for up to 1.5 s): the address goes to the iOS SDK (`Configuration.merchantLogoURL`), which loads it as the Android SDK does. An address that is not a URL at all is answered by the iOS SDK (`invalidUrl`) in the checkout's language, no longer in English by the module. A second checkout while one is open is answered `cannotPresent`, as on Android.
- Install: `npm ci` works from a fresh clone (a committed `.npmrc`; the pnpm files are gone). Requires the iOS SDK `Rais ~> 1.2` and `app.rais:rais-android:1.2.0`.
- Everything else comes with the iOS and Android SDKs 1.2.0, with nothing to change in your code: a payment that can only be paid from a Raïs balance is drawn without a card form; a card confirmed on its issuer's own page goes to the web checkout in the same screen; the screen follows the payment (paid elsewhere, cancelled by the store, expired); refusals that make the screen out of date read the payment again instead of asking to "reload the page"; the bank's code screen stays when the code could not be checked; "taking longer than usual" is said; the address a receipt was e-mailed to is shown; "Pay with Raïs" in the web style uses the SDK's own sign-in; the Arabic brand is "ريس" and the SDK's own words follow the payment's language; the payer's session handed to the web checkout stays HttpOnly; a payment the server answered as paid is `completed` even when its result cannot be read right after (it was `failed` with `loadFailed`). No server change is needed (backend 1.4.x).

## 1.1.0 (2026-12-08)

- "Send the code again" on the bank's code screen for a card whose issuer offers it (Edahabia): it comes with the iOS and Android SDKs (the screen is theirs); nothing to change in your code. Requires the iOS SDK `Rais ~> 1.1` and `app.rais:rais-android:1.1.0`.

## 1.0.0 (2026-11-14)

First release.

- The checkout is native by default (the iOS and Android SDKs draw it from the payment's details); `style: "web"` shows the hosted page in a web view.
- `merchantLogoUrl`: your logo (https) at the head of the native checkout.
- `appearance.fonts`: your app's own fonts, by weight, for the native checkout.

- `presentRaisCheckout(options)` and the `useRaisCheckout()` hook: show the hosted checkout in a native screen and resolve with `completed`, `cancelled` or `failed`. A payment outcome is a result, never a rejection.
- Light and dark mode, following the device live or fixed with `appearance.colorScheme`.
- `appearance`: colors (one set, or separate `light` / `dark` sets), corner radius, font family. Options: language, iOS presentation style, close button, return URL scheme, additional trusted hosts. Options that are wrong in code (a color that is not hex, an unknown language) throw a `TypeError` in development.
- An Expo Module over the native iOS and Android SDKs: works in Expo development builds and in bare React Native with Expo modules installed; the keyboard handling and the security rules are the native SDKs'.
