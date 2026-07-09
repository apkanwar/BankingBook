import AppIntents
import Foundation

// Handshake with the React Native side: the intent appends entries to
// standard NSUserDefaults under this key, and src/lib/siri-expenses.tsx drains
// them into the budget store via react-native's Settings module (which reads
// the same standardUserDefaults). The intent runs in the app's process — the
// system launches the app in the background if it isn't running — so no app
// group or extension target is needed.
private let pendingKey = "siriPendingExpenses"

// Written by src/lib/siri-expenses.tsx (SiriSummaryMirror) whenever the store
// changes: { monthKey: "yyyy-MM", spent, spendableLeft, updatedAt }.
private let summaryKey = "siriSpendingSummary"

struct AddExpenseIntent: AppIntent {
  static var title: LocalizedStringResource = "Add Expense"
  static var description = IntentDescription("Log a one-time expense in your budget.")

  // ONE free-form utterance instead of a prompt per field: Siri can't embed
  // free-form values in invocation phrases, but it can collect them all in a
  // single dictated answer (and dictation turns spoken currency into text a
  // parser can handle — a Double parameter would just re-ask forever).
  // parseExpenseDetails splits "«amount» on «category» at «merchant»
  // «today|yesterday»"; category, merchant, and the day-word are optional.
  @Parameter(
    title: "Expense",
    requestValueDialog: "What's the expense — amount, category, and place?"
  )
  var details: String

  // Optional so Siri doesn't prompt for it; set in the Shortcuts app it
  // overrides a spoken day-word.
  @Parameter(title: "Date", requestValueDialog: "When was it?")
  var date: Date?

  static var parameterSummary: some ParameterSummary {
    Summary("Add an expense: \(\.$details)") {
      \.$date
    }
  }

  func perform() async throws -> some IntentResult & ProvidesDialog {
    // POSIX locale so the date is always ASCII "yyyy-MM-dd", matching the
    // YYYY-MM-DD strings the store uses everywhere.
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "en_US_POSIX")
    formatter.dateFormat = "yyyy-MM-dd"
    let currencyCode = Locale.current.currency?.identifier ?? "USD"

    // Conversational loop: keep logging expenses ("…Anything else?") until the
    // user says no. requestValue hands control back to Siri for each answer,
    // so the loop is user-paced; the cap is just a runaway guard.
    var input = details
    var added = 0
    while added < 25 {
      if isDone(input) { break }
      let parsed = parseExpenseDetails(input)
      guard let value = parsed.amount, value > 0 else {
        input = try await $details.requestValue(
          IntentDialog(
            stringLiteral:
              "I didn't catch an amount — say something like “$5 on food at Tim Hortons”, or say no to finish."
          ))
        continue
      }

      let when =
        date ?? Calendar.current.date(byAdding: .day, value: -parsed.daysAgo, to: Date()) ?? Date()
      let entry: [String: Any] = [
        "id": UUID().uuidString,
        "amount": value,
        "merchant": parsed.merchant ?? "",
        "category": parsed.category ?? "",
        "date": formatter.string(from: when),
        "createdAt": Date().timeIntervalSince1970 * 1000,
      ]

      let defaults = UserDefaults.standard
      var queue = defaults.array(forKey: pendingKey) as? [[String: Any]] ?? []
      queue.append(entry)
      // Safety valve: if the app never drains the queue (e.g. signed out for
      // months), don't grow unbounded — keep the most recent 100.
      if queue.count > 100 { queue.removeFirst(queue.count - 100) }
      defaults.set(queue, forKey: pendingKey)
      added += 1

      let money = value.formatted(.currency(code: currencyCode))
      var text = "Added a \(money)"
      if let cat = parsed.category { text += " \(cat)" }
      text += " expense"
      if let merchant = parsed.merchant { text += " at \(merchant)" }
      if date == nil && parsed.daysAgo == 1 { text += " for yesterday" }
      text += ". Anything else?"
      input = try await $details.requestValue(IntentDialog(stringLiteral: text))
    }

    switch added {
    case 0: return .result(dialog: "Okay, nothing added.")
    case 1: return .result(dialog: "Done — expense logged.")
    default: return .result(dialog: "Done — logged \(added) expenses.")
    }
  }
}

/// Numeric tokens in dictated text, tolerating "1,000.50", "5,08" (decimal
/// comma), and plain "5.08".
private func numberTokens(in text: String) -> [Double] {
  guard let re = try? NSRegularExpression(pattern: "[0-9]+(?:[.,][0-9]+)*") else { return [] }
  let ns = text as NSString
  return re.matches(in: text, range: NSRange(location: 0, length: ns.length)).compactMap { m in
    var tok = ns.substring(with: m.range)
    if tok.contains(","), tok.contains(".") {
      // Both separators → commas are thousands: "1,000.50"
      tok = tok.replacingOccurrences(of: ",", with: "")
    } else if let commaIdx = tok.firstIndex(of: ",") {
      // Comma only: 3 trailing digits = thousands ("1,000"), else decimal ("5,08")
      let fracDigits = tok.distance(from: tok.index(after: commaIdx), to: tok.endIndex)
      tok = tok.replacingOccurrences(of: ",", with: fracDigits == 3 ? "" : ".")
    }
    return Double(tok)
  }
}

/// Amount from dictated text: "$5.08" / "5.08" → 5.08, "5 dollars and
/// 8 cents" → 5.08, "50 cents" → 0.50, "5 bucks" → 5. Returns nil when no
/// number is present (e.g. dictation kept the words), which re-prompts.
private func parseSpokenAmount(_ raw: String) -> Double? {
  let lower = raw.lowercased()
  let nums = numberTokens(in: lower)
  guard let first = nums.first else { return nil }
  if lower.contains("cent"), nums.count >= 2 {
    return first + (nums[nums.count - 1] / 100)
  }
  if lower.contains("cent"), !lower.contains("dollar"), !lower.contains("$"),
    first == first.rounded() {
    return first / 100
  }
  return first
}

struct ParsedExpenseDetails {
  var amount: Double?
  var category: String?
  var merchant: String?
  var daysAgo: Int // 0 = today, 1 = "yesterday"
}

/// Splits one dictated sentence — "«amount» [on|for «category»] [at
/// «merchant»] [today|yesterday]" — into its parts. The amount must come
/// before the keywords so digits in a merchant name ("7-Eleven") are never
/// mistaken for it.
func parseExpenseDetails(_ raw: String) -> ParsedExpenseDetails {
  var text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
  while text.hasSuffix(".") { text = String(text.dropLast()) } // dictation period

  var daysAgo = 0
  for (word, days) in [("yesterday", 1), ("today", 0)] {
    let lower = text.lowercased()
    if lower.hasSuffix(" \(word)") {
      text = String(text.dropLast(word.count + 1)).trimmingCharacters(in: .whitespaces)
      daysAgo = days
      break
    }
    if lower.hasPrefix("\(word) ") {
      text = String(text.dropFirst(word.count + 1)).trimmingCharacters(in: .whitespaces)
      daysAgo = days
      break
    }
  }

  var head = text
  var merchant: String?
  if let r = text.range(of: " at ", options: .caseInsensitive) {
    merchant = String(text[r.upperBound...]).trimmingCharacters(in: .whitespaces)
    head = String(text[..<r.lowerBound])
  }
  var category: String?
  for sep in [" on ", " for "] {
    if let r = head.range(of: sep, options: .caseInsensitive) {
      category = String(head[r.upperBound...]).trimmingCharacters(in: .whitespaces)
      head = String(head[..<r.lowerBound])
      break
    }
  }
  return ParsedExpenseDetails(
    amount: parseSpokenAmount(head),
    category: (category?.isEmpty ?? true) ? nil : category,
    merchant: (merchant?.isEmpty ?? true) ? nil : merchant,
    daysAgo: daysAgo
  )
}

/// True when a follow-up answer means "stop" rather than another expense.
func isDone(_ raw: String) -> Bool {
  // Keep only letters/digits/spaces so "No.", "That's it!" normalize cleanly.
  let cleaned = raw.lowercased()
    .filter { $0.isLetter || $0.isNumber || $0.isWhitespace }
    .split(separator: " ")
    .joined(separator: " ")
  let stops: Set<String> = [
    "no", "nope", "nah", "no thanks", "no thank you", "nothing", "nothing else",
    "thats it", "thats all", "thats everything", "im done", "done", "all done",
    "im good", "no im good", "no im done", "stop", "cancel", "exit", "quit",
    "finish", "finished", "that will be all", "thatll be all",
  ]
  return stops.contains(cleaned)
}

/// Speaks the current month's spent / left-to-spend numbers. Reads the summary
/// the app mirrors into UserDefaults, plus any still-undrained Siri-added
/// expenses, so it answers instantly without launching React Native.
struct SpendingSummaryIntent: AppIntent {
  static var title: LocalizedStringResource = "Check Spending"
  static var description = IntentDescription("Hear how much you've spent this month and what's left to spend.")

  func perform() async throws -> some IntentResult & ProvidesDialog {
    let defaults = UserDefaults.standard
    let formatter = DateFormatter()
    formatter.locale = Locale(identifier: "en_US_POSIX")
    formatter.dateFormat = "yyyy-MM"
    let thisMonth = formatter.string(from: Date())

    guard let summary = defaults.dictionary(forKey: summaryKey),
      summary["monthKey"] as? String == thisMonth,
      let spent = summary["spent"] as? Double,
      let spendableLeft = summary["spendableLeft"] as? Double
    else {
      return .result(dialog: "I don't have this month's numbers yet — open the app once to sync.")
    }

    // Fold in Siri-added expenses the app hasn't drained yet.
    var pending = 0.0
    if let queue = defaults.array(forKey: pendingKey) as? [[String: Any]] {
      for e in queue {
        if let d = e["date"] as? String, d.hasPrefix(thisMonth),
          let a = e["amount"] as? Double {
          pending += a
        }
      }
    }
    let spentNow = spent + pending
    let leftNow = spendableLeft - pending

    let code = Locale.current.currency?.identifier ?? "USD"
    let spentStr = spentNow.formatted(.currency(code: code))
    if leftNow >= 0 {
      let leftStr = leftNow.formatted(.currency(code: code))
      return .result(dialog: "You've spent \(spentStr) this month, with \(leftStr) left to spend.")
    }
    let overStr = (-leftNow).formatted(.currency(code: code))
    return .result(dialog: "You've spent \(spentStr) this month — that's \(overStr) over your spending budget.")
  }
}

struct BudgetAppShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: AddExpenseIntent(),
      phrases: [
        "Add an expense in \(.applicationName)",
        "Add an expense to \(.applicationName)",
        "Add a \(.applicationName) expense",
        "Log an expense in \(.applicationName)",
        "Log a \(.applicationName) expense",
        "New \(.applicationName) expense",
      ],
      shortTitle: "Add Expense",
      systemImageName: "dollarsign.circle"
    )
    AppShortcut(
      intent: SpendingSummaryIntent(),
      phrases: [
        "How much did I spend in \(.applicationName)",
        "How much did I spend this month in \(.applicationName)",
        "How much have I spent in \(.applicationName)",
        "What's left to spend in \(.applicationName)",
        "How much can I spend in \(.applicationName)",
        "What's my \(.applicationName) spending",
      ],
      shortTitle: "Check Spending",
      systemImageName: "chart.pie"
    )
  }
}
