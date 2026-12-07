import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "WhaleMirror | Autonomous Solana Smart-Money Forensic Agent",
  description:
    "Autonomous Solana Smart-Money Forensic & Policy-Guarded Copy-Execution AI Agent powered by CoinGecko API.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#070B14] text-slate-200 antialiased selection:bg-violet-500/30 selection:text-violet-200">
        {children}
      </body>
    </html>
  );
}
