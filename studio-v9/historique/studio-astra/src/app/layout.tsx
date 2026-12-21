import type { Metadata } from "next";
import "@fontsource-variable/manrope/index.css";
import "./globals.css";
export const metadata: Metadata = {
  title: "Isaquito — Smart Chords",
  description: "Studio local d’analyse harmonique et de lecture synchronisée.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
