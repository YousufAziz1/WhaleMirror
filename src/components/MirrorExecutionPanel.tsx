"use client";

import React, { useState } from "react";
import {
  ArrowRightLeft,
  ShieldCheck,
  ShieldX,
  Link2,
  Check,
  Send,
} from "lucide-react";
import { Connection, Transaction } from "@solana/web3.js";
import type { InvestigationResult } from "@/lib/types";

interface MirrorExecutionPanelProps {
  result: InvestigationResult;
  cluster: "mainnet-beta" | "devnet";
  connectedAddress: string | null;
  onConnectWallet: () => void;
}

export function MirrorExecutionPanel({
  result,
  cluster,
  connectedAddress,
  onConnectWallet,
}: MirrorExecutionPanelProps) {
  const [copiedMint, setCopiedMint] = useState<string | null>(null);
  const [txStatus, setTxStatus] = useState<string | null>(null);
  const [isSigning, setIsSigning] = useState(false);

  const handleCopyBlink = (symbol: string) => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const blinkUrl = `${origin}/api/actions/mirror?wallet=${encodeURIComponent(result.walletAddress)}&token=${encodeURIComponent(symbol)}&score=${result.trustScore}`;
    navigator.clipboard.writeText(blinkUrl);
    setCopiedMint(symbol);
    setTimeout(() => setCopiedMint(null), 2000);
  };

  const handleLogOnChain = async (symbol: string) => {
    if (!connectedAddress) {
      onConnectWallet();
      return;
    }
    setIsSigning(true);
    setTxStatus(null);
    try {
      const res = await fetch(
        `/api/actions/mirror?wallet=${encodeURIComponent(result.walletAddress)}&token=${encodeURIComponent(symbol)}&score=${result.trustScore}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ account: connectedAddress }),
        }
      );
      const data = await res.json();
      if (!res.ok || !data.transaction) {
        throw new Error(data.error || "Failed to build Solana transaction");
      }

      const provider = (
        window as unknown as {
          solana?: {
            signAndSendTransaction: (
              tx: Transaction
            ) => Promise<{ signature: string }>;
          };
        }
      ).solana;

      if (!provider) {
        throw new Error("Solana wallet provider not found");
      }

      const txBytes = Uint8Array.from(atob(data.transaction), (c) =>
        c.charCodeAt(0)
      );
      const tx = Transaction.from(txBytes);
      const { signature } = await provider.signAndSendTransaction(tx);

      const rpcUrl =
        cluster === "devnet"
          ? "https://api.devnet.solana.com"
          : "https://api.mainnet-beta.solana.com";
      const conn = new Connection(rpcUrl, "confirmed");
      await conn.confirmTransaction(signature, "confirmed");

      setTxStatus(`Logged on Solana (${cluster}): ${signature.slice(0, 12)}...`);
    } catch (err) {
      setTxStatus(
        err instanceof Error ? err.message : "Transaction cancelled or failed"
      );
    } finally {
      setIsSigning(false);
    }
  };

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0D1322] p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="flex items-center gap-2 text-sm font-semibold text-white">
            <ShieldCheck className="h-4 w-4 text-emerald-400" />
            Policy-Guarded Mirror Execution
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Max ${result.mirrorPlan.maxPositionUsd} / trade ·{" "}
            {result.mirrorPlan.maxSlippageBps} bps max slippage · Min $
            {result.mirrorPlan.minPoolLiquidityUsd.toLocaleString("en-US")} pool
            liquidity
          </p>
        </div>
        {txStatus && (
          <span className="rounded-md border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 font-mono text-xs text-violet-300">
            {txStatus}
          </span>
        )}
      </div>

      {result.mirrorPlan.safeCandidates.length === 0 ? (
        <div className="mt-4 rounded-lg border border-slate-800 bg-[#070B14] p-4 text-xs text-slate-400">
          No non-stablecoin tokens in this wallet passed your $
          {result.mirrorPlan.minPoolLiquidityUsd.toLocaleString("en-US")}{" "}
          liquidity guardrail. Copy-execution is safely blocked.
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-2">
          {result.mirrorPlan.safeCandidates.map((c) => (
            <div
              key={c.mint}
              className="flex flex-col justify-between rounded-lg border border-emerald-500/25 bg-[#070B14] p-4"
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">
                    {c.symbol}
                  </span>
                  <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-xs font-semibold text-emerald-300">
                    Suggested: ${c.suggestedUsd}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-400">{c.reason}</p>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <a
                  href={c.jupiterSwapUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-emerald-500"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  Guarded Jupiter Swap
                </a>
                <button
                  type="button"
                  onClick={() => handleLogOnChain(c.symbol)}
                  disabled={isSigning}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-violet-500/40 bg-violet-500/15 px-3 py-2 text-xs font-semibold text-violet-200 transition hover:bg-violet-500/25 disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  Log Intent
                </button>
                <button
                  type="button"
                  onClick={() => handleCopyBlink(c.symbol)}
                  title="Copy Solana Blink URL"
                  className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-xs text-slate-300 transition hover:border-slate-500"
                >
                  {copiedMint === c.symbol ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {result.mirrorPlan.rejectedCandidates.length > 0 && (
        <div className="mt-4 space-y-1.5 border-t border-slate-800/80 pt-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-400">
            <ShieldX className="h-3.5 w-3.5" />
            Blocked by Rug-Shield Guardrail
          </div>
          {result.mirrorPlan.rejectedCandidates.map((r) => (
            <div
              key={r.mint}
              className="rounded bg-rose-950/20 px-3 py-1.5 text-xs text-rose-200/80"
            >
              <span className="font-semibold text-rose-300">{r.symbol}:</span>{" "}
              {r.reason}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
