import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Smart Collections",
  description: "Cobranza inteligente y recordatorios de pago",
};

// Un nonce de CSP es distinto en cada petición: ninguna página puede servirse prerenderizada (los
// scripts de una página estática no llevarían nonce y la CSP los bloquearía).
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}
