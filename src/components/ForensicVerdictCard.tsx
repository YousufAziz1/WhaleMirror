"use client";

import React from "react";
import { ShieldAlert, ShieldCheck, AlertTriangle, ExternalLink } from "lucide-react";
import type { InvestigationResult } from "@/lib/types";

interface ForensicVerdictCardProps {
  result: InvestigationResult;
}

export function ForensicVerdictCard({ result }: ForensicVerdictCardProps) {
  const verdictStyles =
    result.verdict === "VERIFIED SMART MONEY"
      ? {
          badge: "border-emerald-500/40 bg-emerald-500/15 text-emerald-300",
          ring: "text-emerald-400 border-emerald-500/40",
          icon: <ShieldCheck className="h-5 w-5 text-emerald-400" />,
        }
      : result.verdict === "SPECULATIVE"
        ? {
            badge: "border-amber-500/40 bg-amber-500/15 text-amber-300",
            ring: "text-amber-400 border-amber-500/40",
            icon: <AlertTriangle className="h-5 w-5 text-amber-400" />,
          }
        : {
            badge: "border-rose-500/40 bg-rose-500/15 text-rose-300",
            ring: "text-rose-400 border-rose-500/40",
            icon: <ShieldAlert className="h-5 w-5 text-rose-400" />,
          };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0D1322] p-5">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold tracking-wide ${verdictStyles.badge}`}
            >
              {verdictStyles.icon}
              {result.verdict}
            </span>
            <a
              href={`https://solscan.io/account/${result.walletAddress}`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-mono text-xs text-slate-400 hover:text-violet-300"
            >
              {result.walletAddress.slice(0, 8)}...{result.walletAddress.slice(-6)}
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <p className="max-w-3xl text-sm leading-relaxed text-slate-200">
            {result.executiveBrief}
          </p>

          <div className="flex flex-wrap gap-4 pt-1 text-xs text-slate-400">
            <div>
              SOL Balance:{" "}
              <span className="font-mono font-semibold text-white tabular-nums">
                {result.solBalance.toFixed(3)} SOL
              </span>{" "}
              <span className="text-slate-500">
                (${(result.solBalance * result.solPriceUsd).toLocaleString("en-US", { maximumFractionDigits: 0 })})
              </span>
            </div>
            <div>
              Tracked Portfolio:{" "}
              <span className="font-mono font-semibold text-emerald-300 tabular-nums">
                ${result.totalPortfolioUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })}
              </span>
            </div>
            <div>
              Recent Txs:{" "}
              <span className="font-mono font-semibold text-white tabular-nums">
                {result.recentTxCount}
              </span>
            </div>
          </div>
        </div>

        {/* Trust Score Ring */}
        <div
          className={`flex h-24 w-24 shrink-0 flex-col items-center justify-center rounded-full border-4 bg-[#070B14] ${verdictStyles.ring}`}
        >
          <span className="font-mono text-2xl font-bold tabular-nums">
            {result.trustScore}
          </span>
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Trust / 100
          </span>
        </div>
      </div>

      {/* Grounded Findings */}
      {result.findings.length > 0 && (
        <div className="mt-4 grid grid-cols-1 gap-2 border-t border-slate-800/80 pt-4 sm:grid-cols-2">
          {result.findings.map((f, i) => (
            <div
              key={i}
              className="flex items-start gap-2 rounded-lg bg-[#070B14] px-3 py-2 text-xs text-slate-300"
            >
              <span className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-violet-400" />
              <span>{f}</span>
            </div>
          ))}
        </div>
      )}

      {/* Holdings & Liquidity Risk Table */}
      <div className="mt-5 overflow-x-auto">
        <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
          Live Wallet Holdings &amp; CoinGecko Pool Liquidity Audit
        </h3>
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800 text-slate-500">
              <th className="py-2 pr-3 font-medium">Token</th>
              <th className="py-2 px-3 font-medium text-right">Balance</th>
              <th className="py-2 px-3 font-medium text-right">Price</th>
              <th className="py-2 px-3 font-medium text-right">Value (USD)</th>
              <th className="py-2 px-3 font-medium text-right">Pool Reserve</th>
              <th className="py-2 pl-3 font-medium">Risk</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {result.holdings.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-4 text-center text-slate-500">
                  No SPL token accounts with non-zero balance found.
                </td>
              </tr>
            ) : (
              result.holdings.map((h) => (
                <tr key={h.mint} className="hover:bg-slate-900/40">
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-white">{h.symbol}</div>
                    <div className="font-mono text-[10px] text-slate-500">
                      {h.mint.slice(0, 6)}...{h.mint.slice(-4)}
                    </div>
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                    {h.balance.toLocaleString("en-US", {
                      maximumFractionDigits: 2,
                    })}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                    {h.priceUsd !== null
                      ? h.priceUsd > 0 && h.priceUsd < 0.000001
                        ? `$${h.priceUsd.toExponential(2)}`
                        : `$${h.priceUsd < 0.01 ? h.priceUsd.toFixed(6) : h.priceUsd.toFixed(4)}`
                      : "—"}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums font-medium text-white">
                    {h.valueUsd !== null
                      ? `$${h.valueUsd.toLocaleString("en-US", { maximumFractionDigits: 2 })}`
                      : "—"}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-300">
                    {h.poolReserveUsd !== null
                      ? h.poolReserveUsd < 1
                        ? "<$1"
                        : `$${h.poolReserveUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })}`
                      : "—"}
                  </td>
                  <td className="py-2.5 pl-3">
                    <span
                      title={h.riskReason}
                      className={`inline-block rounded px-2 py-0.5 text-[10px] font-semibold ${
                        h.riskFlag === "SAFE"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : h.riskFlag === "CAUTION"
                            ? "bg-amber-500/15 text-amber-300"
                            : h.riskFlag === "ILLIQUID"
                              ? "bg-rose-500/15 text-rose-300"
                              : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {h.riskFlag}
                    </span>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
