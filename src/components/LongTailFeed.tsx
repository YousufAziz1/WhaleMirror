"use client";

import React from "react";
import { Flame, TrendingUp, TrendingDown } from "lucide-react";
import type { TrendingPool } from "@/lib/types";

interface LongTailFeedProps {
  pools: TrendingPool[];
  isLoading: boolean;
}

function formatUsdCompact(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return "$0";
  if (value < 1) return "<$1";
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 10_000) return `$${(value / 1_000).toFixed(0)}k`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(1)}k`;
  // Sub-$1k reserves must not render as "$0k" next to millions in volume.
  return `$${value.toLocaleString("en-US", { maximumFractionDigits: 0 })}`;
}

function formatPctChange(value: number): string {
  if (!Number.isFinite(value)) return "0.0%";
  const sign = value > 0 ? "+" : "";
  if (Math.abs(value) >= 10_000) {
    return `${sign}${(value / 1_000).toFixed(1)}k%`;
  }
  return `${sign}${value.toLocaleString("en-US", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

export function LongTailFeed({ pools, isLoading }: LongTailFeedProps) {
  return (
    <section className="rounded-xl border border-slate-800 bg-[#0D1322] p-5">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Flame className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-semibold text-white">
            Live Solana Long-Tail Pools (CoinGecko Onchain)
          </h2>
        </div>
        <span className="text-xs text-slate-500">
          Real-time liquidity &amp; 24h volume
        </span>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-lg border border-slate-800 bg-[#070B14]"
            />
          ))}
        </div>
      ) : pools.length === 0 ? (
        <p className="text-xs text-slate-500">
          No trending pools returned from CoinGecko right now.
        </p>
      ) : (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {pools.slice(0, 8).map((pool) => {
            const isUp = pool.priceChange24h >= 0;
            return (
              <div
                key={pool.id}
                className="flex flex-col justify-between rounded-lg border border-slate-800/90 bg-[#070B14] p-3.5 transition hover:border-slate-700"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-white">
                      {pool.name}
                    </div>
                    <div className="text-[10px] uppercase text-slate-500">
                      {pool.dexName}
                    </div>
                  </div>
                  <span
                    className={`inline-flex items-center gap-0.5 rounded px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                      isUp
                        ? "bg-emerald-500/15 text-emerald-300"
                        : "bg-rose-500/15 text-rose-300"
                    }`}
                  >
                    {isUp ? (
                      <TrendingUp className="h-3 w-3" />
                    ) : (
                      <TrendingDown className="h-3 w-3" />
                    )}
                    {formatPctChange(pool.priceChange24h)}
                  </span>
                </div>

                <div className="mt-3 flex items-center justify-between border-t border-slate-800/70 pt-2 text-[11px] text-slate-400">
                  <span>
                    Vol:{" "}
                    <strong className="font-mono text-slate-200 tabular-nums">
                      {formatUsdCompact(pool.volume24hUsd)}
                    </strong>
                  </span>
                  <span>
                    Liq:{" "}
                    <strong className="font-mono text-slate-200 tabular-nums">
                      {formatUsdCompact(pool.reserveUsd)}
                    </strong>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
