"use client";

import { useEffect, useState } from "react";
import { Bell, ChevronLeft, ChevronRight, Plus, Receipt, Wallet, Target, type LucideIcon } from "lucide-react";
import { useStore } from "@/lib/store";
import { ExpenseModal } from "./ExpenseModal";
import { IncomeModal } from "./IncomeModal";
import { PlanModal } from "./PlanModal";
import { ImportExpensesModal } from "./ImportExpensesModal";
import { NotificationsDrawer } from "./NotificationsDrawer";
import { SavingsAdvicePopup } from "./SavingsAdvice";

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

type AddModal = "expense" | "income" | "plan";

export function TopBar() {
  const store = useStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [modal, setModal] = useState<AddModal | null>(null);
  const [showUpload, setShowUpload] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [modKey] = useState(() =>
    typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform)
      ? "⌘"
      : "Ctrl",
  );

  // Opening Notifications counts as seeing the savings plan: the pop-up and
  // its badge clear, the plan itself stays pinned in the drawer.
  const openNotifs = () => {
    setShowNotifs(true);
    store.dismissSavingsAdvice();
  };

  const open = (m: AddModal) => {
    setModal(m);
    setMenuOpen(false);
  };

  // Step one month at a time, rolling the year over at the boundaries.
  const stepMonth = (delta: number) => {
    let m = store.month + delta;
    let y = store.year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    if (y !== store.year) store.setYear(y);
    store.setMonth(m);
  };

  // Global add shortcuts: ⌘/Ctrl + Shift + E / I / P / G, and U to import.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.metaKey || e.ctrlKey) || !e.shiftKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "u") {
        e.preventDefault();
        setShowUpload(true);
        setMenuOpen(false);
        return;
      }
      const target: AddModal | null =
        k === "e" ? "expense"
        : k === "i" ? "income"
        : k === "p" ? "plan"
        : null;
      if (target) {
        e.preventDefault();
        setModal(target);
        setMenuOpen(false);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="flex items-center justify-between gap-2 border-b border-gray-200 bg-white px-4 py-3 sm:px-8">
      <div className="flex items-center gap-2">
        <select
          value={store.month}
          onChange={(e) => store.setMonth(Number(e.target.value))}
          className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium"
        >
          {store.availableMonths.map((mn) => (
            <option key={mn} value={mn}>
              {MONTHS[mn - 1]}
            </option>
          ))}
        </select>
        <select
          value={store.year}
          onChange={(e) => store.setYear(Number(e.target.value))}
          className="rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium"
        >
          {store.availableYears.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        {/* Steppers are a desktop convenience — phones use the native select
            pickers, and the row doesn't fit all four controls. */}
        <button
          onClick={() => stepMonth(-1)}
          className="hidden rounded-full border border-gray-200 p-1.5 hover:bg-brand-100 sm:block"
          aria-label="Previous month"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          onClick={() => stepMonth(1)}
          className="hidden rounded-full border border-gray-200 p-1.5 hover:bg-brand-100 sm:block"
          aria-label="Next month"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={openNotifs}
          className="relative rounded-full border border-gray-200 p-2 hover:bg-brand-100"
          aria-label="Notifications"
        >
          <Bell className="h-4 w-4" />
          {store.unreadCount > 0 && (
            <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-semibold text-white">
              {store.unreadCount}
            </span>
          )}
        </button>

        <div className="relative">
          <button
            onClick={() => setMenuOpen((o) => !o)}
            className="flex items-center gap-1.5 rounded-full bg-brand p-2 text-sm font-semibold text-white hover:brightness-95 sm:px-3 sm:py-1.5"
            aria-label="Add"
          >
            <Plus className="h-4 w-4" />
            <span className="hidden sm:inline">Add</span>
          </button>
          {menuOpen && (
            <>
              <div className="fixed inset-0 z-10" onClick={() => setMenuOpen(false)} />
              <div className="absolute right-0 z-20 mt-1 w-52 overflow-hidden rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
                <MenuItem icon={Receipt} label="Expense" shortcut={`${modKey}⇧E`} onClick={() => open("expense")} />
                <MenuItem icon={Wallet} label="Income" shortcut={`${modKey}⇧I`} onClick={() => open("income")} />
                <MenuItem icon={Target} label="Payment Plan" shortcut={`${modKey}⇧P`} onClick={() => open("plan")} />
              </div>
            </>
          )}
        </div>
      </div>

      {modal === "expense" && (
        <ExpenseModal
          onClose={() => setModal(null)}
          onSwitchToUpload={() => {
            setModal(null);
            setShowUpload(true);
          }}
        />
      )}
      {modal === "income" && <IncomeModal onClose={() => setModal(null)} />}
      {modal === "plan" && <PlanModal onClose={() => setModal(null)} />}
      {showUpload && <ImportExpensesModal onClose={() => setShowUpload(false)} />}
      {showNotifs && <NotificationsDrawer onClose={() => setShowNotifs(false)} />}
      {!store.loading &&
        !showNotifs &&
        store.savingsAdvice &&
        !store.savingsAdviceDismissed && (
          <SavingsAdvicePopup
            advice={store.savingsAdvice}
            onReview={openNotifs}
            onDismiss={store.dismissSavingsAdvice}
          />
        )}
    </div>
  );
}

function MenuItem({
  icon: Icon,
  label,
  shortcut,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  shortcut: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm text-gray-700 hover:bg-gray-50"
    >
      <Icon className="h-4 w-4 text-gray-400" />
      <span className="flex-1">{label}</span>
      {/* Keyboard hints mean nothing on a phone. */}
      <span className="hidden text-xs text-gray-400 sm:inline">{shortcut}</span>
    </button>
  );
}
