import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import { Toaster } from "sonner";
import "./globals.css";

// Las fuentes se descargan al compilar y se sirven desde este mismo dominio (la CSP solo permite 'self').
const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Smart Collections",
  description: "Cobranza inteligente y recordatorios de pago",
};

// Un nonce de CSP es distinto en cada petición: ninguna página puede servirse prerenderizada (los
// scripts de una página estática no llevarían nonce y la CSP los bloquearía).
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${inter.variable} ${jakarta.variable}`}>
      <body className="min-h-screen font-sans text-slate-900 antialiased">
        {children}
        <Toaster position="top-right" richColors closeButton duration={4000} />
      </body>
    </html>
  );
}
