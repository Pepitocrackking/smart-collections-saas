"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { TriangleAlert } from "lucide-react";

/**
 * Botón de formulario que pide confirmación en un diálogo propio (no el `confirm()` del navegador) y
 * solo entonces envía el formulario.
 */
export function ConfirmButton({
  message,
  children,
  className = "",
}: {
  message: string;
  children: ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function confirm() {
    setOpen(false);
    const button = trigger.current;
    // requestSubmit NO vuelve a disparar el click del botón, así que no reabre el diálogo
    if (button?.form) button.form.requestSubmit(button);
  }

  return (
    <>
      <button
        ref={trigger}
        type="submit"
        className={className}
        onClick={(e) => {
          e.preventDefault();
          setOpen(true);
        }}
      >
        {children}
      </button>
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {open && (
              <motion.div
                key="overlay"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="fixed inset-0 z-50 flex items-center justify-center bg-indigo-950/50 p-4 backdrop-blur-sm"
                onClick={() => setOpen(false)}
              >
                <motion.div
                  role="alertdialog"
                  aria-modal="true"
                  aria-labelledby="confirm-title"
                  aria-describedby="confirm-text"
                  initial={{ opacity: 0, scale: 0.9, y: 16 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  transition={{ type: "spring", stiffness: 300, damping: 24 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-sm rounded-2xl bg-white p-6 text-center shadow-2xl ring-1 ring-indigo-100"
                >
                  <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-amber-100 text-amber-600">
                    <TriangleAlert className="h-7 w-7" aria-hidden />
                  </span>
                  <h2 id="confirm-title" className="mt-4 font-display text-lg font-bold">
                    ¿Estás seguro?
                  </h2>
                  <p id="confirm-text" className="mt-1 text-sm text-slate-600">
                    {message}
                  </p>
                  <div className="mt-6 flex justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => setOpen(false)}
                      className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      Cancelar
                    </button>
                    <button
                      ref={confirmRef}
                      type="button"
                      onClick={confirm}
                      className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold text-white outline-none focus:ring-4 focus:ring-indigo-200"
                    >
                      Confirmar
                    </button>
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </>
  );
}
