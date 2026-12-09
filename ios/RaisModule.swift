import ExpoModulesCore
import Rais
import UIKit

/// What JavaScript sends (see src/options.ts): flat, already validated. Every key of `NativeOptions`; a test of the package checks this
/// list against `NativeOptions`.
struct CheckoutOptions: Record {
    @Field var checkoutUrl: String = ""
    @Field var colorScheme: String = "automatic"
    @Field var colorsLight: [String: String] = [:]
    @Field var colorsDark: [String: String] = [:]
    @Field var cornerRadius: Double?
    @Field var fontFamily: String = "default"
    @Field var fonts: [String: String] = [:]
    @Field var style: String = "native"
    @Field var merchantLogoUrl: String?
    @Field var language: String = "automatic"
    @Field var presentationStyle: String = "fullScreen"
    @Field var showsCloseButton: Bool = true
    @Field var returnUrlScheme: String?
    @Field var additionalTrustedHosts: [String] = []
}

public class RaisModule: Module {
    /// The checkout on screen (one at a time, as on Android), so that `dismissCheckout` can close it. Weak: the SDK keeps a checkout alive
    /// while it is on screen and lets it go when it ends, so this can never stay set after the end. Main thread only.
    private weak var current: RaisCheckout?

    public func definition() -> ModuleDefinition {
        Name("Rais")

        // On the main queue, as dismissCheckout below: both are queued there in the order JavaScript called them, so a dismiss that follows
        // a present at once finds the checkout (it used to run first, from Expo's own queue, and was lost).
        AsyncFunction("presentCheckout") { (options: CheckoutOptions, promise: Promise) in
            guard self.current == nil else {
                promise.resolve(Self.failure("cannotPresent", "A checkout is already open.", nil))
                return
            }
            guard let presenter = self.appContext?.utilities?.currentViewController() else {
                promise.resolve(Self.failure("cannotPresent", "There is no screen to present the checkout from.", nil))
                return
            }
            // An address that is not a URL at all goes to the SDK as an address it refuses: the answer `invalidUrl` and its sentence
            // are then the SDK's own, in the language of the configuration (the module used to answer in English by itself).
            let url = URL(string: options.checkoutUrl) ?? Self.refusedAddress
            let checkout = RaisCheckout(checkoutURL: url, configuration: Self.configuration(from: options))
            self.current = checkout
            // (a presentation UIKit refuses is answered cannotPresent by the SDK, so `current` empties again)
            checkout.present(from: presenter) { result in
                if self.current === checkout { self.current = nil }
                promise.resolve(Self.encode(result))
            }
        }.runOnQueue(.main)

        // Closes the open checkout as if the payer had pressed close; the promise of presentCheckout resolves with the outcome so far. A
        // payment on its way is answered first (the SDK closes once it has its answer, and the promise resolves with that outcome); a
        // checkout still appearing closes once it has appeared. Nothing open: nothing happens.
        Function("dismissCheckout") {
            DispatchQueue.main.async { self.current?.dismiss() }
        }
    }

    /// Never a trusted checkout address: the SDK answers it with `invalidURL`.
    private static let refusedAddress = URL(string: "about:blank")!

    // MARK: JavaScript → SDK

    private static func configuration(from options: CheckoutOptions) -> RaisCheckout.Configuration {
        var configuration = RaisCheckout.Configuration()
        switch options.colorScheme {
        case "light": configuration.appearance.colorScheme = .light
        case "dark": configuration.appearance.colorScheme = .dark
        default: configuration.appearance.colorScheme = .automatic
        }
        // One dynamic color per role: the SDK reads it for the palette on screen, and again when the device switches.
        func color(_ key: String) -> UIColor? {
            let light = options.colorsLight[key].flatMap(UIColor.init(raisHex:))
            let dark = options.colorsDark[key].flatMap(UIColor.init(raisHex:))
            guard light != nil || dark != nil else { return nil }
            return UIColor { $0.userInterfaceStyle == .dark ? (dark ?? light ?? .clear) : (light ?? dark ?? .clear) }
        }
        configuration.appearance.colors.primary = color("primary")
        configuration.appearance.colors.onPrimary = color("onPrimary")
        configuration.appearance.colors.background = color("background")
        configuration.appearance.colors.surface = color("surface")
        configuration.appearance.colors.text = color("text")
        configuration.appearance.colors.textSecondary = color("textSecondary")
        configuration.appearance.colors.border = color("border")
        configuration.appearance.colors.danger = color("danger")
        configuration.appearance.colors.success = color("success")
        configuration.appearance.cornerRadius = options.cornerRadius.map { CGFloat($0) }
        configuration.appearance.fontFamily = RaisCheckout.Appearance.FontFamily(rawValue: options.fontFamily) ?? .default
        if !options.fonts.isEmpty {
            let names = options.fonts
            configuration.appearance.fontProvider = { size, weight in
                // the name for this weight, else the nearest one given
                let w = weight.rawValue
                let order: [String]
                if w < UIFont.Weight.medium.rawValue { order = ["regular", "medium", "semibold", "bold"] }
                else if w < UIFont.Weight.semibold.rawValue { order = ["medium", "regular", "semibold", "bold"] }
                else if w < UIFont.Weight.bold.rawValue { order = ["semibold", "bold", "medium", "regular"] }
                else { order = ["bold", "semibold", "medium", "regular"] }
                return order.lazy.compactMap { names[$0] }.compactMap { UIFont(name: $0, size: size) }.first
            }
        }
        configuration.style = options.style == "web" ? .web : .native
        // loaded by the SDK itself (https only, without cookies), so the checkout opens at once; the store's own logo when it cannot load
        configuration.merchantLogoURL = options.merchantLogoUrl.flatMap { URL(string: $0) }
        configuration.language = RaisCheckout.Language(rawValue: options.language) ?? .automatic
        configuration.presentationStyle = options.presentationStyle == "sheet" ? .sheet : .fullScreen
        configuration.showsCloseButton = options.showsCloseButton
        configuration.returnURLScheme = options.returnUrlScheme
        configuration.additionalTrustedHosts = options.additionalTrustedHosts
        return configuration
    }

    // MARK: SDK → JavaScript

    private static func failure(_ code: String, _ message: String, _ paymentId: String?) -> [String: Any] {
        var error: [String: Any] = ["code": code, "message": message]
        if let paymentId { error["paymentId"] = paymentId }
        return ["status": "failed", "error": error]
    }

    private static func encode(_ result: RaisCheckout.Result) -> [String: Any] {
        switch result {
        case .completed(let payment):
            var body: [String: Any] = ["id": payment.id]
            if let reference = payment.reference { body["reference"] = reference }
            if let orderNumber = payment.orderNumber { body["orderNumber"] = orderNumber }
            return ["status": "completed", "payment": body]
        case .cancelled:
            return ["status": "cancelled"]
        case .failed(let failure):
            // the iOS SDK spells it invalidURL; the JavaScript API (and Android) say invalidUrl
            return Self.failure(failure.code == .invalidURL ? "invalidUrl" : failure.code.rawValue, failure.message, failure.paymentID)
        }
    }
}

private extension UIColor {
    /// `#rgb`, `#rrggbb` or `#rrggbbaa`.
    convenience init?(raisHex: String) {
        var digits = raisHex.trimmingCharacters(in: CharacterSet(charactersIn: "#"))
        if digits.count == 3 { digits = digits.map { "\($0)\($0)" }.joined() }
        guard digits.count == 6 || digits.count == 8, let value = UInt64(digits, radix: 16) else { return nil }
        let hasAlpha = digits.count == 8
        let r = CGFloat((value >> (hasAlpha ? 24 : 16)) & 0xff) / 255
        let g = CGFloat((value >> (hasAlpha ? 16 : 8)) & 0xff) / 255
        let b = CGFloat((value >> (hasAlpha ? 8 : 0)) & 0xff) / 255
        let a = hasAlpha ? CGFloat(value & 0xff) / 255 : 1
        self.init(red: r, green: g, blue: b, alpha: a)
    }
}
