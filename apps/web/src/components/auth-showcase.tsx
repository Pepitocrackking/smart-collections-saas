"use client";

import type { ReactNode } from "react";
import { motion } from "motion/react";
import { BellRing, CheckCircle2, MessageCircle, QrCode, Sparkles, Zap } from "lucide-react";

const FEATURES = [
  {
    Icon: BellRing,
    title: "Recordatorios escalonados",
    text: "WhatsApp y correo, antes y después del vencimiento.",
  },
  {
    Icon: QrCode,
    title: "Portal de pago sin fricción",
    text: "Tu cliente reporta el pago desde un enlace, sin crear cuenta.",
  },
  {
    Icon: Zap,
    title: "Conciliación en tiempo real",
    text: "Apruebas con un clic y la factura queda saldada.",
  },
];

/** Panel decorativo del login/registro: degradado vivo, burbujas flotantes y tarjetas animadas. */
export function AuthShowcase() {
  return (
    <aside
      aria-hidden="true"
      className="animate-gradient relative hidden overflow-hidden bg-gradient-to-br from-indigo-700 via-violet-700 to-fuchsia-700 bg-[length:200%_200%] p-12 text-white lg:flex lg:flex-col lg:justify-between"
    >
      {/* burbujas y rejilla */}
      <div className="pointer-events-none absolute -left-24 -top-24 h-96 w-96 animate-float rounded-full bg-cyan-400/30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 right-0 h-[28rem] w-[28rem] animate-float-slow rounded-full bg-fuchsia-400/30 blur-3xl" />
      <div className="pointer-events-none absolute left-1/3 top-1/2 h-64 w-64 animate-float rounded-full bg-indigo-300/20 blur-3xl" />
      <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.06)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.06)_1px,transparent_1px)] bg-[size:44px_44px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />

      <motion.p
        initial={{ opacity: 0, y: -12 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative flex items-center gap-2 font-display text-xl font-extrabold tracking-tight"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-white/20 ring-1 ring-white/40 backdrop-blur">
          <Sparkles className="h-5 w-5" />
        </span>
        Smart Collections
      </motion.p>

      <div className="relative max-w-lg">
        <motion.h2
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1, duration: 0.6 }}
          className="font-display text-4xl font-extrabold leading-tight tracking-tight xl:text-5xl"
        >
          Cobra a tiempo,
          <br />
          <span className="bg-gradient-to-r from-cyan-200 via-white to-fuchsia-200 bg-clip-text text-transparent">
            sin perseguir a nadie.
          </span>
        </motion.h2>

        <ul className="mt-10 space-y-5">
          {FEATURES.map(({ Icon, title, text }, i) => (
            <motion.li
              key={title}
              initial={{ opacity: 0, x: -24 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.35 + i * 0.15, duration: 0.5 }}
              className="flex items-start gap-4"
            >
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/30 backdrop-blur">
                <Icon className="h-5 w-5" />
              </span>
              <span>
                <span className="block font-semibold">{title}</span>
                <span className="block text-sm text-indigo-100">{text}</span>
              </span>
            </motion.li>
          ))}
        </ul>
      </div>

      {/* tarjetas flotantes */}
      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1, y: [0, -10, 0] }}
        transition={{
          opacity: { delay: 0.9 },
          scale: { delay: 0.9 },
          y: { delay: 1.2, duration: 5, repeat: Infinity, ease: "easeInOut" },
        }}
        className="absolute right-10 top-28 flex items-center gap-3 rounded-2xl bg-white/90 px-4 py-3 text-slate-800 shadow-2xl shadow-indigo-950/30 backdrop-blur"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
          <CheckCircle2 className="h-5 w-5" />
        </span>
        <span className="text-sm">
          <span className="block font-semibold">Pago aprobado</span>
          <span className="block text-xs text-slate-500">Factura F-0042 · $1,000.00</span>
        </span>
      </motion.div>
      <motion.div
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1, y: [0, 12, 0] }}
        transition={{
          opacity: { delay: 1.1 },
          scale: { delay: 1.1 },
          y: { delay: 1.4, duration: 6, repeat: Infinity, ease: "easeInOut" },
        }}
        className="absolute right-20 top-64 flex items-center gap-3 rounded-2xl bg-white/90 px-4 py-3 text-slate-800 shadow-2xl shadow-indigo-950/30 backdrop-blur"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-indigo-100 text-indigo-600">
          <MessageCircle className="h-5 w-5" />
        </span>
        <span className="text-sm">
          <span className="block font-semibold">Recordatorio enviado</span>
          <span className="block text-xs text-slate-500">Vence hoy · por WhatsApp</span>
        </span>
      </motion.div>
    </aside>
  );
}

/** Tarjeta del formulario: entra con un fundido (sin moverse, para no retrasar la interacción) y lleva el borde luminoso. */
export function AuthCard({ children }: { children: ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.35 }}
      className="glow-border w-full max-w-sm rounded-2xl bg-white/85 p-7 shadow-2xl shadow-indigo-500/20 backdrop-blur-xl"
    >
      {children}
    </motion.div>
  );
}
