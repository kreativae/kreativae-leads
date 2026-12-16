import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import localFont from "next/font/local";
import "./globals.css";
import { AppShell } from "@/components/shell";
import { THEME_INIT_SCRIPT } from "@/components/theme";

/* Kreativ.ae - Digital Agency — v2 "Mesa de operação":
   Instrument Serif nos títulos e números grandes, Geist na interface,
   Geist Mono nos dados. */
const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
  weight: ["400", "500"],
  display: "swap",
});

/* Kreativ.ae - Digital Agency — Fonte da identidade visual: orçamento e fatura. */
const encode = localFont({
  src: [
    { path: "../fonts/EncodeSans-Regular.ttf", weight: "400", style: "normal" },
    { path: "../fonts/EncodeSans-SemiBold.ttf", weight: "600", style: "normal" },
  ],
  variable: "--font-encode",
  display: "swap",
});

const serif = Instrument_Serif({
  subsets: ["latin"],
  variable: "--font-instrument",
  weight: "400",
  style: ["normal", "italic"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "kreativ.ae OS",
  description:
    "Sistema interno de captação de leads: encontre empresas sem site ou com sites desatualizados e aborde pelo WhatsApp.",
};

/*
 * Exportar "viewport" faz o Next gerar a tag <meta viewport> só com os
 * campos daqui dentro — sem width/initialScale, o Safari mobile assume uma
 * viewport de desktop (~980px) e dá zoom pra encaixar, cortando as bordas
 * no primeiro acesso. viewport-fit=cover continua necessário pro
 * env(safe-area-inset-top) não devolver 0.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <body
        className={`${geist.variable} ${geistMono.variable} ${serif.variable} ${encode.variable} font-sans bg-ink text-zinc-200 antialiased`}
      >
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
