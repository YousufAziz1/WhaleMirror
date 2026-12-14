"use client";

import React, { useEffect, useState } from "react";
import { Navbar } from "@/components/Navbar";
import { WhaleSearchPanel } from "@/components/WhaleSearchPanel";
import { AgentTracePanel } from "@/components/AgentTracePanel";
import { ForensicVerdictCard } from "@/components/ForensicVerdictCard";
import { MirrorExecutionPanel } from "@/components/MirrorExecutionPanel";
import { LongTailFeed } from "@/components/LongTailFeed";
import { DataReceiptsDrawer } from "@/components/DataReceiptsDrawer";
import type {
  DataReceipt,
  InvestigationResult,
  TrendingPool,
} from "@/lib/types";

interface PresetWallet {
  label: string;
  address: string;
  tag: string;
}

export default function HomePage() {
  const [apiTier, setApiTier] = useState<"pro" | "demo" | "public">("public");
  const [cluster, setCluster] = useState<"mainnet-beta" | "devnet">(
    "mainnet-beta"
  );
  const [connectedAddress, setConnectedAddress] = useState<string | null>(null);

  const [walletAddress, setWalletAddress] = useState<string>(
    "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM"
  );
  const [maxPositionUsd, setMaxPositionUsd] = useState<number>(250);
  const [maxSlippageBps, setMaxSlippageBps] = useState<number>(100);
  const [minPoolLiquidityUsd, setMinPoolLiquidityUsd] = useState<number>(25000);

  const [pools, setPools] = useState<TrendingPool[]>([]);
  const [presetWallets, setPresetWallets] = useState<PresetWallet[]>([]);
  const [discoverReceipts, setDiscoverReceipts] = useState<DataReceipt[]>([]);
  const [isDiscoverLoading, setIsDiscoverLoading] = useState<boolean>(true);

  const [isInvestigating, setIsInvestigating] = useState<boolean>(false);
  const [investigationError, setInvestigationError] = useState<string | null>(
    null
  );
  const [result, setResult] = useState<InvestigationResult | null>(null);

  useEffect(() => {
    let active = true;
    async function loadDiscover() {
      try {
        const res = await fetch("/api/discover");
        const data = await res.json();
        if (!active) return;
        if (data.apiTier) setApiTier(data.apiTier);
        if (Array.isArray(data.pools)) setPools(data.pools);
        if (Array.isArray(data.presetWallets))
          setPresetWallets(data.presetWallets);
        if (Array.isArray(data.dataReceipts))
          setDiscoverReceipts(data.dataReceipts);
      } catch {
        // Keep empty state gracefully
      } finally {
        if (active) setIsDiscoverLoading(false);
      }
    }
    loadDiscover();
    return () => {
      active = false;
    };
  }, []);

  const handleConnectWallet = async () => {
    try {
      const provider = (
        window as unknown as {
          solana?: {
            connect: () => Promise<{ publicKey: { toString: () => string } }>;
          };
        }
      ).solana;

      if (!provider) {
        alert(
          "No Solana wallet extension detected. Please install Phantom or Solflare."
        );
        return;
      }
      const resp = await provider.connect();
      setConnectedAddress(resp.publicKey.toString());
    } catch {
      // User rejected connection
    }
  };

  const handleDisconnectWallet = async () => {
    try {
      const provider = (
        window as unknown as {
          solana?: { disconnect?: () => Promise<void> };
        }
      ).solana;
      if (provider?.disconnect) {
        await provider.disconnect();
      }
    } catch {
      // Ignore
    }
    setConnectedAddress(null);
  };

  const handleRunInvestigation = async (addressOverride?: string) => {
    const target = (addressOverride ?? walletAddress).trim();
    if (!target) return;

    setIsInvestigating(true);
    setInvestigationError(null);
    try {
      const res = await fetch("/api/investigate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          walletAddress: target,
          maxPositionUsd,
          maxSlippageBps,
          minPoolLiquidityUsd,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Investigation failed");
      }
      setResult(data as InvestigationResult);
      if (data.apiTier) setApiTier(data.apiTier);
    } catch (err) {
      setInvestigationError(
        err instanceof Error ? err.message : "Failed to investigate wallet"
      );
    } finally {
      setIsInvestigating(false);
    }
  };

  const allReceipts = result
    ? [...result.dataReceipts, ...discoverReceipts]
    : discoverReceipts;

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar
        apiTier={apiTier}
        cluster={cluster}
        onClusterChange={setCluster}
        connectedAddress={connectedAddress}
        onConnectWallet={handleConnectWallet}
        onDisconnectWallet={handleDisconnectWallet}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6">
        <WhaleSearchPanel
          walletAddress={walletAddress}
          onWalletAddressChange={setWalletAddress}
          maxPositionUsd={maxPositionUsd}
          onMaxPositionUsdChange={setMaxPositionUsd}
          maxSlippageBps={maxSlippageBps}
          onMaxSlippageBpsChange={setMaxSlippageBps}
          minPoolLiquidityUsd={minPoolLiquidityUsd}
          onMinPoolLiquidityUsdChange={setMinPoolLiquidityUsd}
          presetWallets={presetWallets}
          isLoading={isInvestigating}
          onRunInvestigation={handleRunInvestigation}
        />

        {investigationError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-sm text-rose-200">
            {investigationError}
          </div>
        )}

        <AgentTracePanel
          steps={result?.agentSteps || []}
          isLoading={isInvestigating}
        />

        {result && !isInvestigating && (
          <>
            <ForensicVerdictCard result={result} />
            <MirrorExecutionPanel
              result={result}
              cluster={cluster}
              connectedAddress={connectedAddress}
              onConnectWallet={handleConnectWallet}
            />
          </>
        )}

        <LongTailFeed pools={pools} isLoading={isDiscoverLoading} />

        <DataReceiptsDrawer receipts={allReceipts} />
      </main>

      <footer className="border-t border-slate-800/80 bg-[#070B14] py-5">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-4 text-xs text-slate-500 sm:flex-row sm:px-6">
          <span>
            WhaleMirror — Built for Superteam x CoinGecko &ldquo;Long Tail: AI
            Agents with CoinGecko Data&rdquo;
          </span>
          <a
            href="https://www.coingecko.com/en/api"
            target="_blank"
            rel="noreferrer"
            className="font-medium text-emerald-400 hover:underline"
          >
            Data powered by CoinGecko API
          </a>
        </div>
      </footer>
    </div>
  );
}
