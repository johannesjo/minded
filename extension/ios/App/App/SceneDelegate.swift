import UIKit

extension Notification.Name {
    /// Posted when the home-screen companion sun widget opens `minded://sun`.
    /// Observed by MainViewController, which sets the shared `?sun=open` flag.
    static let openSun = Notification.Name("OPEN_SUN")
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {

    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        // A widget tap that *cold-launches* the app arrives here and never reaches
        // `openURLContexts` below. The controller is told before its view (and with
        // it the WebView) loads, so it can open the sun synchronously in the very
        // first paint. That is why the window is built in code, not by a storyboard.
        let controller = MainViewController()
        if let url = Self.sunURL(in: connectionOptions.urlContexts) {
            controller.launchedFromSunWidget = true
            controller.launchWidgetLine = Self.encodedWidgetLine(from: url)
        }

        let window = UIWindow(windowScene: windowScene)
        window.rootViewController = controller
        self.window = window
        window.makeKeyAndVisible()
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        // A *warm* re-tap of the companion sun widget (`minded://sun`). Turn it into
        // the shared `?sun=open` launch flag the web shell already consumes (the
        // exact same trigger as tapping the in-app dashboard sun). The notification
        // is observed by MainViewController, which sets the WebView hash.
        // See docs/sun-companion-widget.md.
        // The prompt card also carries the exact line it was showing (`?line=…`);
        // it rides along (re-encoded, see `encodedWidgetLine`) so the interaction
        // opens on that same NOTICE/ACTION_ADVICE.
        guard let url = Self.sunURL(in: URLContexts) else { return }
        var userInfo: [AnyHashable: Any] = [:]
        if let line = Self.encodedWidgetLine(from: url) {
            userInfo["line"] = line
        }
        NotificationCenter.default.post(name: .openSun, object: nil, userInfo: userInfo)
    }

    private static func sunURL(in contexts: Set<UIOpenURLContext>) -> URL? {
        contexts.map(\.url).first { $0.scheme == "minded" && $0.host == "sun" }
    }

    /// The `line` the tapped prompt card was showing, re-encoded so that only
    /// ASCII alphanumerics and `%` can ever reach the WebView hash. This is
    /// sanitize-then-degrade, not Android's exact-pool allow-list
    /// (`widgetLineFromIntent`): `minded://` is open to any app and the hash is
    /// set via a JS string literal, so a crafted URL must never be able to break
    /// out of it - the strict output alphabet guarantees that. The exact-pool
    /// match stays on the web side (`matchWidgetLine`), where an unrecognised
    /// line just falls through to the normal random pick - it degrades, never
    /// breaks. (The pool itself compiles only into the widget target; compiling
    /// WidgetPrompts.swift into the App target too would restore exact Android
    /// parity if that ever matters.)
    static func encodedWidgetLine(from url: URL) -> String? {
        guard
            let line = URLComponents(url: url, resolvingAgainstBaseURL: false)?
                .queryItems?.first(where: { $0.name == "line" })?.value,
            !line.isEmpty,
            // Real widget lines are ≤70 UTF-8 bytes (see the pool + the jest
            // mirror test, which pins this 70 to the Kotlin cap); counting bytes
            // keeps the bound honest for multi-scalar graphemes too.
            line.utf8.count <= 70
        else { return nil }
        return line.addingPercentEncoding(withAllowedCharacters: Self.asciiAlphanumerics)
    }

    // Deliberately NOT `CharacterSet.alphanumerics`, which is Unicode-wide
    // (every script's letters, digits, and combining marks would pass through
    // unencoded). Anything else in a line, the ’ of a "you’d" included, is
    // percent-escaped and decoded again on the web side, so nothing is lost and
    // the encoder's output alphabet is byte-exactly what the comments claim.
    private static let asciiAlphanumerics = CharacterSet(
        charactersIn: "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
    )
}
