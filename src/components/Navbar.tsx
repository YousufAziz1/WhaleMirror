"use client";

import React from "react";
import { ShieldCheck, Wallet, Activity, Radio } from "lucide-react";

interface NavbarProps {
  apiTier: "pro" | "demo" | "public";
  cluster: "mainnet-beta" | "devnet";
  onClusterChange: (c: "mainnet-beta" | "devnet") => void;
  connectedAddress: string | null;
  onConnectWallet: () => void;
  onDisconnectWallet: () => void;
}

export function Navbar({
  apiTier,
  cluster,
  onClusterChange,
  connectedAddress,
  onConnectWallet,
  onDisconnectWallet,
}: NavbarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#070B14]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-violet-600 to-emerald-500 shadow-lg shadow-violet-900/30">
            <ShieldCheck className="h-5 w-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-lg font-bold tracking-tight text-white">
                WhaleMirror
              </span>
              <span className="hidden rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400 sm:inline-flex items-center gap-1">
                <Radio className="h-3 w-3 animate-pulse" />
                {apiTier === "pro"
                  ? "CoinGecko Pro"
                  : apiTier === "demo"
                    ? "CoinGecko Demo"
                    : "CoinGecko Live Public"}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Autonomous Solana Smart-Money Forensic &amp; Copy-Execution Agent
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <div className="hidden items-center gap-1 rounded-lg border border-slate-800 bg-[#0D1322] p-1 sm:flex">
            <Activity className="ml-1.5 h-3.5 w-3.5 text-violet-400" />
            <select
              aria-label="Solana Cluster"
              value={cluster}
              onChange={(e) =>
                onClusterChange(e.target.value as "mainnet-beta" | "devnet")
              }
              className="bg-transparent pr-2 text-xs font-medium text-slate-300 focus:outline-none"
            >
              <option value="mainnet-beta" className="bg-[#0D1322]">
                Mainnet-Beta
              </option>
              <option value="devnet" className="bg-[#0D1322]">
                Devnet
              </option>
            </select>
          </div>

          {connectedAddress ? (
            <button
              onClick={onDisconnectWallet}
              className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-300 transition hover:bg-emerald-500/20"
            >
              <Wallet className="h-3.5 w-3.5" />
              <span className="font-mono">
                {connectedAddress.slice(0, 4)}...{connectedAddress.slice(-4)}
              </span>
            </button>
          ) : (
            <button
              onClick={onConnectWallet}
              className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-violet-500"
            >
              <Wallet className="h-3.5 w-3.5" />
              Connect Solana Wallet
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
