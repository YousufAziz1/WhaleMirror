"use client";

import React from "react";
import { Search, SlidersHorizontal, Sparkles, Loader2 } from "lucide-react";

interface PresetWallet {
  label: string;
  address: string;
  tag: string;
}

interface WhaleSearchPanelProps {
  walletAddress: string;
  onWalletAddressChange: (val: string) => void;
  maxPositionUsd: number;
  onMaxPositionUsdChange: (val: number) => void;
  maxSlippageBps: number;
  onMaxSlippageBpsChange: (val: number) => void;
  minPoolLiquidityUsd: number;
  onMinPoolLiquidityUsdChange: (val: number) => void;
  presetWallets: PresetWallet[];
  isLoading: boolean;
  onRunInvestigation: (addressOverride?: string) => void;
}

export function WhaleSearchPanel({
  walletAddress,
  onWalletAddressChange,
  maxPositionUsd,
  onMaxPositionUsdChange,
  maxSlippageBps,
  onMaxSlippageBpsChange,
  minPoolLiquidityUsd,
  onMinPoolLiquidityUsdChange,
  presetWallets,
  isLoading,
  onRunInvestigation,
}: WhaleSearchPanelProps) {
  return (
    <section className="rounded-xl border border-slate-800 bg-[#0D1322] p-5 shadow-xl">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end">
        <div className="flex-1">
          <label
            htmlFor="wallet-input"
            className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-slate-400"
          >
            Target Solana Whale / Smart-Money Address
          </label>
          <div className="relative">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              id="wallet-input"
              type="text"
              value={walletAddress}
              onChange={(e) => onWalletAddressChange(e.target.value)}
              placeholder="Paste any Solana wallet address (e.g. JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4)"
              className="w-full rounded-lg border border-slate-700/80 bg-[#070B14] py-2.5 pl-10 pr-4 font-mono text-sm text-slate-100 placeholder-slate-500 focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
            />
          </div>
        </div>

        <button
          onClick={() => onRunInvestigation()}
          disabled={isLoading || !walletAddress.trim()}
          className="inline-flex h-[42px] items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-violet-600 to-emerald-600 px-5 text-sm font-semibold text-white shadow-lg shadow-violet-950/40 transition hover:from-violet-500 hover:to-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Investigating...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" />
              Run Autonomous Investigation
            </>
          )}
        </button>
      </div>

      {/* Guardrail Controls */}
      <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-800/80 pt-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs text-slate-400">
            <SlidersHorizontal className="h-3 w-3 text-violet-400" />
            Max Trade Size (USD)
          </label>
          <input
            type="number"
            min={10}
            max={50000}
            value={maxPositionUsd}
            onChange={(e) => onMaxPositionUsdChange(Number(e.target.value) || 250)}
            className="w-full rounded-md border border-slate-800 bg-[#070B14] px-3 py-1.5 font-mono text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs text-slate-400">
            <SlidersHorizontal className="h-3 w-3 text-violet-400" />
            Max Slippage (bps)
          </label>
          <input
            type="number"
            min={10}
            max={1000}
            value={maxSlippageBps}
            onChange={(e) => onMaxSlippageBpsChange(Number(e.target.value) || 100)}
            className="w-full rounded-md border border-slate-800 bg-[#070B14] px-3 py-1.5 font-mono text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
          />
        </div>
        <div>
          <label className="mb-1 flex items-center gap-1.5 text-xs text-slate-400">
            <SlidersHorizontal className="h-3 w-3 text-emerald-400" />
            Min Pool Liquidity (USD)
          </label>
          <input
            type="number"
            min={1000}
            step={5000}
            value={minPoolLiquidityUsd}
            onChange={(e) =>
              onMinPoolLiquidityUsdChange(Number(e.target.value) || 25000)
            }
            className="w-full rounded-md border border-slate-800 bg-[#070B14] px-3 py-1.5 font-mono text-xs text-slate-200 focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      {/* 1-Click Presets */}
      {presetWallets.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500">
            1-Click Live Presets:
          </span>
          {presetWallets.map((preset) => (
            <button
              key={preset.address}
              type="button"
              onClick={() => {
                onWalletAddressChange(preset.address);
                onRunInvestigation(preset.address);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/80 px-3 py-1 text-xs text-slate-300 transition hover:border-violet-500/60 hover:text-white"
            >
              <span className="font-medium">{preset.label}</span>
              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-slate-400">
                {preset.tag}
              </span>
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
