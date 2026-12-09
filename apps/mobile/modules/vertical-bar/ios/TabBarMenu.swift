import UIKit

// Regular iPhones and the folded iPhone Duo: the tab bar's split-off "+" (the
// prominent search-role tab, see the react-native-screens patch; folded, iOS
// puts it below the other tabs in the vertical bar) opens a native menu, like
// the open Duo's "+". A tab can only be selected, not open a menu, so a clear
// menu button goes inside the view UIKit draws that tab in, and the menu
// anchors to it. UIKit draws it as the tab bar's own subview whose class name
// ends in "AuxiliaryView" (iOS 26-27); only the name is matched, nothing
// private is called, and if a future iOS renames it nothing is attached and the
// "+" tab keeps opening the app's own menu through `tabPress`.
//
// The bar's glass is also run dark there, to match the app's dark glass
// buttons and the iPhone Duo's bar. Dark glass alone is still a mid gray over
// the light app, since glass takes on what's behind it, so a dark shape sits
// behind each glass platter too.
//
// In the iPhone Duo's vertical bar, UITabBar is an invisible placeholder: iOS
// re-hosts its tabs in the tab bar controller's "_UIFloatingBarContainerView"
// (each one a "_UITabBarItemPlatterView" inside a SwiftUI glass container),
// so the button and shapes go there instead.

/// One menu entry, set from JS.
struct TabBarMenuItem {
  let id: String
  let label: String
  let symbol: String
}

/// The clear button over the "+". UIKit morphs a glass button into its menu;
/// this one is clear, so the "+" under it fades out while the menu is open
/// instead, and back in when it closes.
final class TabBarMenuButton: UIButton {
  /// The views that make up the "+" on screen (its glass and dark shape).
  var tabViews: () -> [UIView] = { [] }

  override func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    willDisplayMenuFor configuration: UIContextMenuConfiguration,
    animator: (any UIContextMenuInteractionAnimating)?
  ) {
    super.contextMenuInteraction(interaction, willDisplayMenuFor: configuration, animator: animator)
    setTabVisible(false, animator: animator)
  }

  override func contextMenuInteraction(
    _ interaction: UIContextMenuInteraction,
    willEndFor configuration: UIContextMenuConfiguration,
    animator: (any UIContextMenuInteractionAnimating)?
  ) {
    super.contextMenuInteraction(interaction, willEndFor: configuration, animator: animator)
    setTabVisible(true, animator: animator)
  }

  private func setTabVisible(_ visible: Bool, animator: (any UIContextMenuInteractionAnimating)?) {
    let views = tabViews()
    let apply = { views.forEach { $0.alpha = visible ? 1 : 0 } }
    if let animator {
      animator.addAnimations(apply)
    } else {
      UIView.animate(withDuration: 0.2, animations: apply)
    }
  }
}

/// A dark shape behind one of the tab bar's glass platters (the Home/Details
/// pill, or the "+"), inset so the glass's edge still catches the light.
final class TabBarUnderlay: UIView {
  weak var platter: UIView?
}

enum TabBarMenu {
  /// How dark the shapes behind the glass are. Regular iPhones: 70%, since
  /// black would hide the selected tab's highlight on the wide pill. The
  /// folded iPhone Duo's vertical bar: black, to match its dark bar buttons
  /// above (native-header's DARK_ITEM) in the window it runs dark.
  static let underlayColor = UIColor(white: 0, alpha: 0.7)
  static let verticalBarUnderlayColor = UIColor.black
  static let underlayInset: CGFloat = 2

  static var items: [TabBarMenuItem] = []
  static var onSelect: ((String) -> Void)?

  static func set(_ newItems: [TabBarMenuItem]) {
    items = newItems
    attach()
    // The tab bar may not have laid out its tabs yet.
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.5) { attach() }
  }

  /// After navigation: iOS may rebuild the vertical bar's pocket for the new
  /// screen, with a transition, so check again once it settles.
  static func reattach() {
    attach()
    DispatchQueue.main.asyncAfter(deadline: .now() + 0.4) { attach() }
  }

  /// Adds (or updates, or with no items removes) the menu button in every
  /// visible tab bar's split-off tab. Cheap when it's already in place.
  static func attach() {
    for window in VerticalBarModule.windows() {
      var queue = [window as UIView]
      while let view = queue.popLast() {
        if let tabBar = view as? UITabBar {
          if isInVerticalBar(tabBar) {
            clear(tabBar)
          } else {
            attach(to: tabBar)
          }
        } else if NSStringFromClass(type(of: view)).hasSuffix("_UIFloatingBarContainerView"),
          isInVerticalBar(view)
        {
          attach(toFloatingBar: view)
        } else {
          queue += view.subviews
        }
      }
    }
  }

  private static func isInVerticalBar(_ view: UIView) -> Bool {
    guard #available(iOS 27.1, *) else { return false }
    return view.traitCollection.verticalBarEdge != .unspecified
  }

  /// Takes the button and shapes off a placeholder tab bar.
  private static func clear(_ tabBar: UITabBar) {
    tabBar.subviews.filter { $0 is TabBarUnderlay }.forEach { $0.removeFromSuperview() }
    for tab in tabBar.subviews {
      tab.subviews.filter { $0 is TabBarMenuButton }.forEach { $0.removeFromSuperview() }
    }
  }

  private static func makeButton(in tab: UIView) -> TabBarMenuButton {
    if let existing = tab.subviews.compactMap({ $0 as? TabBarMenuButton }).first {
      return existing
    }
    let button = TabBarMenuButton(frame: tab.bounds)
    button.autoresizingMask = [.flexibleWidth, .flexibleHeight]
    configure(button)
    tab.addSubview(button)
    return button
  }

  private static func configure(_ button: TabBarMenuButton) {
    button.showsMenuAsPrimaryAction = true
    // Keep the listed order top to bottom (Import last). The default puts the
    // first item next to the button, which at the bottom of the screen
    // flipped the list.
    button.preferredMenuElementOrder = .fixed
    button.accessibilityLabel = "Add"
    // Dark like the iPhone Duo's menu (its folded window runs dark).
    button.overrideUserInterfaceStyle = .dark
  }

  private static func makeMenu() -> UIMenu {
    UIMenu(children: items.map { item in
      UIAction(title: item.label, image: UIImage(systemName: item.symbol)) { _ in
        onSelect?(item.id)
      }
    })
  }

  private static func attach(to tabBar: UITabBar) {
    // The tab bar's group view: the nearest ancestor whose style its glass
    // follows (the tab bar's own setting doesn't reach it). It holds only the
    // bar, so the app's content keeps the system style.
    let style: UIUserInterfaceStyle = items.isEmpty ? .unspecified : .dark
    if let group = tabBar.superview?.superview, group.overrideUserInterfaceStyle != style {
      group.overrideUserInterfaceStyle = style
    }

    updateUnderlays(in: tabBar)

    let tab = tabBar.subviews.first {
      NSStringFromClass(type(of: $0)).hasSuffix("AuxiliaryView")
    }
    guard let tab, !items.isEmpty else {
      tab?.subviews.filter { $0 is TabBarMenuButton }.forEach { $0.removeFromSuperview() }
      return
    }
    let button = makeButton(in: tab)
    button.menu = makeMenu()
    // The "+" platter in the tab, and its dark shape in the tab bar.
    button.tabViews = { [weak tab, weak button] in
      guard let tab else { return [] }
      let underlays = tab.superview?.subviews.filter { ($0 as? TabBarUnderlay)?.platter === tab } ?? []
      return tab.subviews.filter { $0 !== button } + underlays
    }
  }

  /// The folded iPhone Duo: the "+" is the floating bar's tab platter that
  /// isn't the Home/Details pill (which sits in an "ExpansionPlatterContainer").
  /// Each platter's glass is drawn by its nearest "GlassInteraction"
  /// ancestor, and its dark shape goes in the tab bar controller's view, just
  /// below the floating bar. Navigation controllers' floating bars (their bar
  /// buttons) have no tab platters, so nothing is added there.
  private static func attach(toFloatingBar floatingBar: UIView) {
    guard let host = floatingBar.superview else { return }
    var platters: [UIView] = []
    var queue = [floatingBar]
    while let view = queue.popLast() {
      if NSStringFromClass(type(of: view)).hasSuffix("_UITabBarItemPlatterView") {
        platters.append(view)
      } else {
        queue += view.subviews
      }
    }
    if items.isEmpty { platters = [] }
    let glassViews = platters.map { glass(of: $0, in: floatingBar) }

    let existing = host.subviews.compactMap { $0 as? TabBarUnderlay }
    for underlay in existing where !glassViews.contains(where: { $0 === underlay.platter }) {
      underlay.removeFromSuperview()
    }
    for glass in glassViews {
      let underlay = existing.first { $0.platter === glass } ?? {
        let view = TabBarUnderlay()
        view.platter = glass
        view.isUserInteractionEnabled = false
        view.backgroundColor = verticalBarUnderlayColor
        host.insertSubview(view, belowSubview: floatingBar)
        return view
      }()
      let frame = glass.convert(glass.bounds, to: host).insetBy(dx: underlayInset, dy: underlayInset)
      if underlay.frame != frame {
        underlay.frame = frame
        underlay.layer.cornerRadius = frame.width / 2
      }
    }

    // The button goes over the "+", just above the floating bar, rather than
    // inside its glass: a menu opened from inside the glass makes iOS morph
    // the glass into it, which leaves the "+" icon hidden after it closes.
    let plus = platters.last {
      !NSStringFromClass(type(of: $0.superview ?? $0)).hasSuffix("ExpansionPlatterContainer")
    }
    let existingButton = host.subviews.compactMap { $0 as? TabBarMenuButton }.first
    guard let plus else {
      existingButton?.removeFromSuperview()
      return
    }
    let plusGlass = glass(of: plus, in: floatingBar)
    let button = existingButton ?? {
      let button = TabBarMenuButton()
      configure(button)
      host.insertSubview(button, aboveSubview: floatingBar)
      return button
    }()
    let frame = plusGlass.convert(plusGlass.bounds, to: host)
    if button.frame != frame {
      button.frame = frame
    }
    button.menu = makeMenu()
    button.tabViews = { [weak plusGlass, weak host] in
      guard let plusGlass else { return [] }
      let underlays = host?.subviews.filter { ($0 as? TabBarUnderlay)?.platter === plusGlass } ?? []
      return [plusGlass] + underlays
    }
  }

  private static func glass(of platter: UIView, in floatingBar: UIView) -> UIView {
    var view: UIView? = platter
    while let current = view, current !== floatingBar {
      if NSStringFromClass(type(of: current)).contains("GlassInteraction") { return current }
      view = current.superview
    }
    return platter
  }

  /// Keeps one underlay behind each glass platter: the pill (class name ending
  /// in "PlatterView") and the "+" ("AuxiliaryView"). Removes them all when
  /// the menu is off (the open iPhone Duo, whose tab bar is hidden).
  private static func updateUnderlays(in tabBar: UITabBar) {
    let existing = tabBar.subviews.compactMap { $0 as? TabBarUnderlay }
    let platters = items.isEmpty ? [] : tabBar.subviews.filter {
      let name = NSStringFromClass(type(of: $0))
      return name.hasSuffix("PlatterView") || name.hasSuffix("AuxiliaryView")
    }
    for underlay in existing where !platters.contains(where: { $0 === underlay.platter }) {
      underlay.removeFromSuperview()
    }
    for platter in platters {
      let underlay = existing.first { $0.platter === platter } ?? {
        let view = TabBarUnderlay()
        view.platter = platter
        view.isUserInteractionEnabled = false
        tabBar.insertSubview(view, at: 0)
        return view
      }()
      if underlay.backgroundColor != underlayColor {
        underlay.backgroundColor = underlayColor
      }
      let frame = platter.frame.insetBy(dx: underlayInset, dy: underlayInset)
      if underlay.frame != frame {
        underlay.frame = frame
        underlay.layer.cornerRadius = frame.height / 2
      }
    }
  }
}
