// `internal` to match how the generated app target imports Expo modules.
internal import ExpoModulesCore
internal import ExpoQuickActions
import React
import UIKit

// iOS 27 terminates apps that haven't adopted the UIScene lifecycle, and the
// Expo 56 template still creates its window in AppDelegate. This scene
// delegate owns the window instead and starts React Native in it, using the
// factory AppDelegate builds at launch. Under scenes UIKit stops calling the
// app delegate's URL / user-activity / shortcut / lifecycle methods, so each
// is forwarded back to AppDelegate, where ExpoAppDelegate fans them out to the
// Expo subscribers (linking, notifications, quick actions, dev client).
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  private var appDelegate: AppDelegate? {
    UIApplication.shared.delegate as? AppDelegate
  }

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    // Keep Siri's "How much have I spent on «preset»" phrases in step with the
    // user's Expense Lookup preset names (see AddExpenseIntent.swift).
    SiriLookupPresetSync.start()

    guard let windowScene = scene as? UIWindowScene, let appDelegate else { return }

    // Cold-launch URL / activity / shortcut arrive here rather than in
    // didFinishLaunching's launchOptions. RCTLinkingManager reads the initial
    // URL from the launch options React Native is started with.
    var launchOptions = appDelegate.launchOptions ?? [:]
    if let url = connectionOptions.urlContexts.first?.url {
      launchOptions[.url] = url
    }
    if let userActivity = connectionOptions.userActivities.first {
      launchOptions[.userActivityDictionary] = [
        "UIApplicationLaunchOptionsUserActivityTypeKey": userActivity.activityType,
        "UIApplicationLaunchOptionsUserActivityKey": userActivity,
      ]
    }
    if let shortcutItem = connectionOptions.shortcutItem {
      launchOptions[.shortcutItem] = shortcutItem
      // Only records the item as the module's initial action for JS to read.
      _ = ExpoAppDelegateSubscriberRepository
        .getSubscriberOfType(ExpoQuickActionsAppDelegate.self)?
        .application(UIApplication.shared, didFinishLaunchingWithOptions: [.shortcutItem: shortcutItem])
    }

    let window = UIWindow(windowScene: windowScene)
    self.window = window
    appDelegate.window = window
    appDelegate.reactNativeFactory?.startReactNative(
      withModuleName: "main",
      in: window,
      launchOptions: launchOptions)
  }

  // MARK: - Links, activities, shortcuts

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    for context in URLContexts {
      var options: [UIApplication.OpenURLOptionsKey: Any] = [:]
      options[.sourceApplication] = context.options.sourceApplication
      options[.annotation] = context.options.annotation
      options[.openInPlace] = context.options.openInPlace
      _ = appDelegate?.application(UIApplication.shared, open: context.url, options: options)
    }
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    _ = appDelegate?.application(UIApplication.shared, continue: userActivity) { _ in }
  }

  func windowScene(
    _ windowScene: UIWindowScene,
    performActionFor shortcutItem: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    guard let appDelegate else { return completionHandler(false) }
    appDelegate.application(UIApplication.shared, performActionFor: shortcutItem, completionHandler: completionHandler)
  }

  // MARK: - Lifecycle

  func sceneDidBecomeActive(_ scene: UIScene) {
    appDelegate?.applicationDidBecomeActive(UIApplication.shared)
  }

  func sceneWillResignActive(_ scene: UIScene) {
    appDelegate?.applicationWillResignActive(UIApplication.shared)
  }

  func sceneWillEnterForeground(_ scene: UIScene) {
    appDelegate?.applicationWillEnterForeground(UIApplication.shared)
  }

  func sceneDidEnterBackground(_ scene: UIScene) {
    appDelegate?.applicationDidEnterBackground(UIApplication.shared)
  }
}
