import ExpoModulesCore
import ObjectiveC
import UIKit

// iOS 27.1 adds a "vertical bar" on hardware like the iPhone Duo: a strip on
// the trailing edge that holds the status bar and, when UIKit can find them,
// the tab bar and navigation back buttons. UIKit finds them by walking down
// from the window's root view controller through
// `childViewControllerForPreferredVerticalBarBehavior`. UIKit's own containers
// forward that, but React Native's root view controller and the
// react-native-screens view controllers in between are plain
// UIViewControllers that return nil, so the walk stops before it reaches the
// NativeTabs tab bar controller. Each of them forwards to its visible child
// container here instead.

public let verticalBarEdgeDidChange = Notification.Name("VerticalBarEdgeDidChange")

/// The child that should own the vertical bar: the last visible child view
/// controller (react-native-screens keeps the active one on top).
func verticalBarChild(of controller: UIViewController) -> UIViewController? {
  controller.children.last { $0.isViewLoaded && $0.view.window != nil && !$0.view.isHidden }
}

/// Root view controller for the app's window (installed from AppDelegate's
/// `createRootViewController`). Forwards the vertical bar and reports edge
/// changes to JS.
open class VerticalBarRootViewController: UIViewController {
  private var lastEdge: String?
  private var lastOpen: Bool?

  public override init(nibName: String?, bundle: Bundle?) {
    super.init(nibName: nibName, bundle: bundle)
    if #available(iOS 27.1, *) {
      registerForTraitChanges(UITraitCollection.systemTraitsAffectingVerticalBarEdge) {
        (self: VerticalBarRootViewController, _: UITraitCollection) in
        self.reportEdge()
      }
    }
  }

  public required init?(coder: NSCoder) {
    super.init(coder: coder)
  }

  @available(iOS 27.1, *)
  open override var childForPreferredVerticalBarBehavior: UIViewController? {
    verticalBarChild(of: self)
  }

  open override func viewDidLayoutSubviews() {
    super.viewDidLayoutSubviews()
    reportEdge()
    TabBarMenu.attach()
    // Folding or unfolding moves the window between screens; re-ask UIKit for
    // the supported orientations so folding while in landscape rotates back.
    let open = VerticalBarModule.isOpenScreen(view.window)
    if open != lastOpen {
      lastOpen = open
      if #available(iOS 16.0, *) { setNeedsUpdateOfSupportedInterfaceOrientations() }
    }
    // Folded, the native tab bar sits in the vertical bar, and its liquid
    // glass only turns dark (to match the app's dark bar buttons) when the
    // whole window is dark; no per-bar setting reaches it. The app's own UI
    // uses fixed colors, so only system chrome (keyboard, alerts, menus)
    // follows. Open screens and regular iPhones keep the system appearance.
    let dark = !open && lastEdge != nil
    if let window = view.window {
      let style: UIUserInterfaceStyle = dark ? .dark : .unspecified
      if window.overrideUserInterfaceStyle != style { window.overrideUserInterfaceStyle = style }
    }
  }

  open override var supportedInterfaceOrientations: UIInterfaceOrientationMask {
    VerticalBarModule.supportedOrientations(for: view.window)
  }

  private func reportEdge() {
    let edge = VerticalBarModule.edge(for: traitCollection)
    guard edge != lastEdge else { return }
    lastEdge = edge
    VerticalBarModule.currentEdge = edge
    NotificationCenter.default.post(name: verticalBarEdgeDidChange, object: nil)
  }
}

public class VerticalBarModule: Module {
  /// Last edge seen by the root view controller; read synchronously from JS.
  static var currentEdge: String?

  static func edge(for traits: UITraitCollection) -> String? {
    guard #available(iOS 27.1, *) else { return nil }
    switch traits.verticalBarEdge {
    case .leading: return "leading"
    case .trailing: return "trailing"
    default: return nil
    }
  }

  private var observer: NSObjectProtocol?

  public func definition() -> ModuleDefinition {
    Name("VerticalBar")

    Events("onChange", "onTabMenuSelect")

    OnCreate {
      VerticalBarModule.installForwarding()
      TabBarMenu.onSelect = { [weak self] id in
        self?.sendEvent("onTabMenuSelect", ["id": id])
      }
    }

    // The native menu for the tab bar's split-off "+" (see TabBarMenu); an
    // empty list removes it.
    Function("setTabMenu") { (items: [[String: String]]) in
      let parsed = items.compactMap { item -> TabBarMenuItem? in
        guard let id = item["id"], let label = item["label"], let symbol = item["symbol"] else {
          return nil
        }
        return TabBarMenuItem(id: id, label: label, symbol: symbol)
      }
      DispatchQueue.main.async { TabBarMenu.set(parsed) }
    }

    Function("getEdge") { () -> String? in
      VerticalBarModule.currentEdge
    }

    // Called from JS after navigation, since react-native-screens swaps child
    // view controllers without telling UIKit the vertical bar owner changed.
    Function("refresh") {
      DispatchQueue.main.async {
        guard #available(iOS 27.1, *) else { return }
        for window in VerticalBarModule.windows() {
          window.rootViewController?.setNeedsUpdateOfVerticalBarConfiguration()
        }
      }
      // Navigation can rebuild the tab bar's views.
      DispatchQueue.main.async { TabBarMenu.reattach() }
    }

    OnStartObserving {
      self.observer = NotificationCenter.default.addObserver(
        forName: verticalBarEdgeDidChange, object: nil, queue: .main
      ) { [weak self] _ in
        self?.sendEvent("onChange", ["edge": VerticalBarModule.currentEdge as Any])
      }
    }

    OnStopObserving {
      if let observer = self.observer {
        NotificationCenter.default.removeObserver(observer)
      }
      self.observer = nil
    }
  }

  static func windows() -> [UIWindow] {
    UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.flatMap(\.windows)
  }

  /// Whether the window is on the iPhone Duo's open (inner) screen: the only
  /// iPhone screen whose short side is 600pt or more.
  public static func isOpenScreen(_ window: UIWindow?) -> Bool {
    guard let bounds = window?.windowScene?.screen.bounds else { return false }
    return min(bounds.width, bounds.height) >= 600
  }

  /// Landscape only on the open Duo; folded and regular iPhones stay portrait.
  /// Used from AppDelegate's `supportedInterfaceOrientationsFor`, which UIKit
  /// intersects with every view controller's (including modals') own mask.
  public static func supportedOrientations(for window: UIWindow?) -> UIInterfaceOrientationMask {
    isOpenScreen(window) ? .allButUpsideDown : .portrait
  }

  private static var installed = false

  /// Adds the forwarding getter to the react-native-screens view controllers
  /// that sit between the root and the UIKit containers. `class_addMethod`
  /// only adds it where the class doesn't define it already, so a future
  /// react-native-screens that handles this itself wins.
  static func installForwarding() {
    guard #available(iOS 27.1, *), !installed else { return }
    installed = true
    let selector = NSSelectorFromString("childViewControllerForPreferredVerticalBarBehavior")
    let block: @convention(block) (UIViewController) -> UIViewController? = { verticalBarChild(of: $0) }
    let imp = imp_implementationWithBlock(block)
    // DevLauncherViewController wraps the app in development builds only.
    for name in [
      "RNSScreen", "RNSStackScreenController", "RNSTabsScreenViewController", "RNSViewController",
      "EXDevLauncher.DevLauncherViewController",
    ] {
      guard let cls = NSClassFromString(name) else { continue }
      class_addMethod(cls, selector, imp, "@@:")
    }
  }
}
