"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

interface ConfirmOptions {
  title?: string;
  message?: string;
  confirmLabel?: string;
}

type ConfirmFn = (opts: ConfirmOptions) => Promise<boolean>;

const Ctx = createContext<ConfirmFn | null>(null);

export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<{
    opts: ConfirmOptions;
    resolve: (v: boolean) => void;
  } | null>(null);

  const confirm = useCallback<ConfirmFn>(
    (opts) => new Promise((resolve) => setState({ opts, resolve })),
    [],
  );

  function close(value: boolean) {
    state?.resolve(value);
    setState(null);
  }

  // Escape cancels an open confirm dialog; Enter confirms it.
  useEffect(() => {
    if (!state) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        state!.resolve(false);
        setState(null);
      } else if (e.key === "Enter") {
        state!.resolve(true);
        setState(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state]);

  return (
    <Ctx.Provider value={confirm}>
      {children}
      {state && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-black/30 p-4"
          onClick={() => close(false)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-semibold">
              {state.opts.title ?? "Are you sure?"}
            </h2>
            {state.opts.message && (
              <p className="mt-2 text-sm text-gray-500">{state.opts.message}</p>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => close(false)}
                className="rounded-full px-4 py-2 text-sm font-medium text-gray-600 hover:bg-brand-100"
              >
                Cancel
              </button>
              <button
                onClick={() => close(true)}
                className="rounded-full bg-red-500 px-4 py-2 text-sm font-semibold text-white hover:bg-red-600"
              >
                {state.opts.confirmLabel ?? "Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useConfirm must be used within ConfirmProvider");
  return ctx;
}
