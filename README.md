# Raïs for React Native and Expo

The Raïs checkout, inside your React Native or Expo app, drawn natively by the Raïs iOS and Android SDKs: the payment and its details, the card fields (CIB and Edahabia), saved cards and the payer's Raïs balance, the bank's confirmation code, and the result with its receipt. Light and dark mode, English, French and Arabic, an appearance you can customize, and a typed result for your app.

It is a thin Expo Module over the native [iOS](https://github.com/Rais-App/rais-ios) and [Android](https://github.com/Rais-App/rais-android) SDKs, so the screen, the keyboard handling and the security rules are the same ones, tested natively.

- React Native 0.73+ and Expo SDK 50+, iOS 15+, Android 7.0+ (API 24)
- No Raïs key in your app
- Documentation: <https://rais.app/sdk/react-native> · API reference: <https://rais.app/docs/api> · Changelog: [CHANGELOG.md](CHANGELOG.md)

## How it works

Your **server** creates the payment (`POST /payments` with your secret key) and returns its `checkout_url` to the app. The app never holds a Raïs key. The app shows the checkout, and your **server** confirms the payment (signed webhook, or `GET /payments/{id}`) before anything is shipped: the result in the app is what the payer saw, not proof of payment.

## Install

The SDK is published as source on GitHub, tag `1.2.0`. The npm package `@rais-app/react-native`, the Maven artifact `app.rais:rais-android` and a CocoaPods Trunk release of `Rais` are not published, so install all three pieces from GitHub:

```sh
npm install github:Rais-App/rais-react-native#1.2.0
```

The module wraps the native SDKs, so two native pieces come with it:

- **iOS**: CocoaPods Trunk no longer takes new releases, so add the iOS SDK to your Podfile from its repository:

  ```ruby
  pod 'Rais', :git => 'https://github.com/Rais-App/rais-ios.git', :tag => '1.2.0'
  ```

- **Android**: the library `app.rais:rais-android:1.2.0` is built from its repository (<https://github.com/Rais-App/rais-android>, tag `1.2.0`): check it out next to your app and add it to your Gradle build with `includeBuild` (see that README), so that the dependency `app.rais:rais-android:1.2.0` of this module resolves to it.

Both pieces are added in your app's `ios` and `android` folders. An Expo app that has none yet (Expo generates them when it builds) gets them with `npx expo prebuild`: make the two changes there and keep the folders, because `npx expo prebuild --clean` writes them again without your changes.

In a bare React Native app, [install Expo modules](https://docs.expo.dev/bare/installing-expo-modules/) first. The SDK has native code: **it does not run in Expo Go**. Make a development build (`npx expo run:ios`, `npx expo run:android`, or EAS Build) after installing it. Without the native module `presentRaisCheckout` resolves with `{ status: "failed", error: { code: "notLinked" } }` instead of crashing.

## Show the checkout

```tsx
import { presentRaisCheckout } from "@rais-app/react-native";

async function pay() {
  const { checkoutUrl } = await myServer.startPayment(cartId);   // your server created the payment
  const result = await presentRaisCheckout({ checkoutUrl });

  switch (result.status) {
    case "completed":   // paid: result.payment.id, .reference, .orderNumber. Now ask YOUR server for the order's real status
      break;
    case "cancelled":   // the payer closed the checkout
      break;
    case "failed":      // result.error.code: invalidUrl, loadFailed, declined, expired, cannotPresent, unsupportedWebView, notLinked
      break;
  }
}
```

| `result.status` | When | What to do |
|---|---|---|
| `"completed"` | the payer paid and saw the receipt. `result.payment.id` is the payment's id, `.reference` the `reference` you gave it (absent when you gave none), `.orderNumber` is on the receipt. When the server answered that the payment was paid but its result could not be read afterwards (no network), only `id` is there | ask **your server** for the order's real status |
| `"cancelled"` | the payer closed the checkout (or went back to your app) without paying | nothing was charged; offer to try again |
| `"failed"` | `result.error` is `{ code, message, paymentId? }` with a `code` from the table below | show `error.message` |

| `error.code` | Meaning |
|---|---|
| `declined` | the payer saw the bank's refusal (or an error) and left; `paymentId` names the payment. Your server knows the final state |
| `expired` | the payment expired before it was paid: create a new payment |
| `loadFailed` | the checkout page could not be loaded and the payer closed the screen |
| `invalidUrl` | `checkoutUrl` is not an `https` address on `rais.app` (or a trusted host) |
| `cannotPresent` | there was no screen to present from, or a checkout is already open |
| `unsupportedWebView` | Android: the device's WebView is older than version 86 |
| `notLinked` | the native module is not part of this build (Expo Go, or the app was not rebuilt after installing the SDK) |

It never rejects for a payment outcome. With a hook, for a Pay button that must not be pressed twice:

```tsx
const { present, isPresenting } = useRaisCheckout();
<Button title="Pay" disabled={isPresenting} onPress={async () => { const result = await present({ checkoutUrl }); /* … */ }} />
```

**Close it from code.** `dismissRaisCheckout()` closes the open checkout as if the payer had pressed close (for example when your server tells the app that the order was cancelled). The promise of `presentRaisCheckout` then resolves with the outcome so far: a payment the payer saw succeed is still `"completed"`. While a payment is being submitted (the payer's close button is off then too), the checkout closes as soon as that payment has its answer, and the promise resolves with that outcome: `"completed"` when it was paid. Called right after `presentRaisCheckout`, it closes the checkout as soon as it is on screen. With no checkout open, or without the native module, it does nothing.

```tsx
import { dismissRaisCheckout } from "@rais-app/react-native";

orderEvents.once("cancelled", dismissRaisCheckout);   // a push or a socket message from your server
const result = await presentRaisCheckout({ checkoutUrl });
```

On Android, React Native pauses JavaScript timers while another screen (the checkout) covers your app's, so a `setTimeout` started before the checkout opened fires only after it closed: call `dismissRaisCheckout()` from an event your app receives, as above.

## Customize it

Everything is optional. What you leave out keeps Raïs' value, which already has a light and a dark palette.

```tsx
await presentRaisCheckout({
  checkoutUrl,
  language: "fr",                                  // "automatic" (default), "en", "fr", "ar"
  appearance: {
    colorScheme: "automatic",                      // "light", "dark", or follow the device (default)
    colors: {
      light: { primary: "#5b5bd6" },               // or one set for both: colors: { primary: "#5b5bd6" }
      dark: { primary: "#8b8bff" },
    },
    cornerRadius: 12,                              // buttons and fields (0–24)
    fontFamily: "system",                          // "default" (Inter), "system", "serif", "monospace"
    fonts: { regular: "Inter-Regular", bold: "Inter-Bold" },   // or your app's own fonts (see below)
  },
  style: "native",                                 // "native" (default) or "web" (the hosted page in a web view)
  merchantLogoUrl: "https://shop.example/logo.png",// your logo at the head of the checkout (https)
  presentationStyle: "sheet",                      // iOS only: "fullScreen" (default) or "sheet"
});
```

**The checkout is native.** By default the SDK draws the checkout itself, from the payment's details: your colors and fonts, the keyboard handled natively, saved cards and the Raïs balance when the payer has them (a payment that can only be paid from a Raïs balance shows no card form), the bank's code screen and the receipt. It falls back to the hosted page by itself for anything it cannot draw. `style: "web"` always shows the hosted page.

**Your app's fonts.** `appearance.fonts` takes the names of fonts your app has registered (with `expo-font`, or bundled in the native projects), one per weight (`regular`, `medium`, `semibold`, `bold`); a weight left out uses the nearest one given. It applies to the native checkout and overrides `fontFamily`.

| `colors` | What it colors |
|---|---|
| `primary` | the pay button, the accents and the focus ring of the fields |
| `onPrimary` | text on `primary` (when left out, black or white for the best contrast) |
| `background`, `surface` | the page, and cards on it |
| `text`, `textSecondary` | main text, and labels and hints |
| `border` | the border of the fields |
| `danger`, `success` | errors, and the success state |

Colors are hex strings (`#rgb`, `#rrggbb`, `#rrggbbaa`). A color given for one palette only is used for both. Options that are wrong in code throw a `TypeError` (a color that is not hex, an unknown language), so you see it in development.

| Option | Default | |
|---|---|---|
| `style` | `"native"` | `"web"` shows the hosted page in a web view instead |
| `merchantLogoUrl` | none | an https address, loaded by the checkout itself (it opens at once); without it, or when it cannot load, the logo saved with your store, or its initial |
| `language` | `"automatic"` | follows the payment's language, else the device's; the SDK's own words follow the same language |
| `showsCloseButton` | `true` | the system back button always works on Android; keep it unless you draw your own |
| `returnUrlScheme` | none | your app's URL scheme, when the payment's `success_url` / `cancel_url` are deep links |
| `additionalTrustedHosts` | `[]` | extra hosts allowed as a checkout (staging); `rais.app` and loopback are always allowed |

## Security

See the [iOS](https://github.com/Rais-App/rais-ios#security) and [Android](https://github.com/Rais-App/rais-android#security) SDKs: the checkout address must be `https://…rais.app` (or a trusted host); card details go from the native fields straight to Raïs over TLS, never through JavaScript and never to your app (the result carries the payment's id, reference and order number only); in the web checkout the page can talk to the app only from the checkout's own origin; links that lead elsewhere open in the system browser.

## License

MIT. See [LICENSE](LICENSE).
