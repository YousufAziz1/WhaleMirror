"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { Navbar } from "@/components/Navbar";
import { WhaleSearchPanel } from "@/components/WhaleSearchPanel";
import { AgentTracePanel } from "@/components/AgentTracePanel";
import { ForensicVerdictCard } from "@/components/ForensicVerdictCard";
import { MirrorExecutionPanel } from "@/components/MirrorExecutionPanel";
import { LongTailFeed } from "@/components/LongTailFeed";
import { DataReceiptsDrawer } from "@/components/DataReceiptsDrawer";
import { AutonomousWatchPanel } from "@/components/AutonomousWatchPanel";
import type {
  DataReceipt,
  InvestigationResult,
  TrendingPool,
  WatchLogEntry,
} from "@/lib/types";

const WATCH_LOG_KEY = "whalemirror-watch-log-v1";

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

  // Autonomous watch mode
  const [watchEnabled, setWatchEnabled] = useState(false);
  const [watchIntervalSec, setWatchIntervalSec] = useState(60);
  const [watchWallet, setWatchWallet] = useState<string | null>(null);
  const [watchRunCount, setWatchRunCount] = useState(0);
  const [nextRunAt, setNextRunAt] = useState<number | null>(null);
  const [secondsToNextRun, setSecondsToNextRun] = useState<number | null>(null);
  const [watchLog, setWatchLog] = useState<WatchLogEntry[]>([]);
  const [watchAlert, setWatchAlert] = useState<string | null>(null);
  const [watchError, setWatchError] = useState<string | null>(null);
  const investigatingRef = useRef(false);
  const watchEnabledRef = useRef(false);
  const watchErrorsRef = useRef(0);
  const policyRef = useRef({ maxPositionUsd, maxSlippageBps, minPoolLiquidityUsd });
  policyRef.current = { maxPositionUsd, maxSlippageBps, minPoolLiquidityUsd };
  const watchLogRef = useRef<WatchLogEntry[]>([]);
  watchLogRef.current = watchLog;

  // Restore persisted decision log
  useEffect(() => {
    try {
      const raw = localStorage.getItem(WATCH_LOG_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setWatchLog(parsed.slice(0, 50));
      }
    } catch {
      // ignore corrupt storage
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(WATCH_LOG_KEY, JSON.stringify(watchLog.slice(0, 50)));
    } catch {
      // storage unavailable
    }
  }, [watchLog]);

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

  const runInvestigation = useCallback(
    async (
      target: string,
      source: "manual" | "watch"
    ): Promise<InvestigationResult> => {
      if (investigatingRef.current) {
        throw new Error("An investigation is already running");
      }
      investigatingRef.current = true;
      setIsInvestigating(true);
      setInvestigationError(null);
      try {
        const res = await fetch("/api/investigate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            walletAddress: target,
            ...policyRef.current,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Investigation failed");
        }
        const investigation = data as InvestigationResult;
        setResult(investigation);
        if (data.apiTier) setApiTier(data.apiTier);

        if (source === "watch") {
          const approved = investigation.mirrorPlan.safeCandidates;
          const blocked = investigation.mirrorPlan.rejectedCandidates;
          const prev = watchLogRef.current.find(
            (e) => e.walletAddress === investigation.walletAddress
          );
          const changes: string[] = [];
          let verdictChanged = false;
          if (!prev) {
            changes.push("First autonomous cycle for this wallet");
          } else {
            const delta = investigation.trustScore - prev.trustScore;
            if (delta !== 0) {
              changes.push(
                `Trust Score ${delta > 0 ? "+" : ""}${delta} since last cycle`
              );
            }
            if (investigation.verdict !== prev.verdict) {
              verdictChanged = true;
              changes.push(
                `Verdict changed: ${prev.verdict} → ${investigation.verdict}`
              );
            }
            const newlyApproved = approved
              .map((c) => c.symbol)
              .filter((sym) => !prev.approvedSymbols.includes(sym));
            const newlyBlocked = blocked
              .map((c) => c.symbol)
              .filter((sym) => !prev.blockedSymbols.includes(sym));
            if (newlyApproved.length > 0) {
              changes.push(`Newly approved: ${newlyApproved.join(", ")}`);
            }
            if (newlyBlocked.length > 0) {
              changes.push(`Newly blocked: ${newlyBlocked.join(", ")}`);
            }
            if (changes.length === 0) {
              changes.push("No change since last cycle");
            }
          }
          const entry: WatchLogEntry = {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            timestamp: new Date().toISOString(),
            walletAddress: investigation.walletAddress,
            trustScore: investigation.trustScore,
            verdict: investigation.verdict,
            approvedCount: approved.length,
            blockedCount: blocked.length,
            approvedSymbols: approved.map((c) => c.symbol),
            blockedSymbols: blocked.map((c) => c.symbol),
            changes,
            verdictChanged,
          };
          setWatchLog((log) => [entry, ...log].slice(0, 50));
          setWatchRunCount((n) => n + 1);
          if (verdictChanged && prev) {
            setWatchAlert(
              `Verdict changed for the watched whale: ${prev.verdict} → ${investigation.verdict} (Trust Score ${investigation.trustScore}/100).`
            );
          }
        }
        return investigation;
      } finally {
        investigatingRef.current = false;
        setIsInvestigating(false);
      }
    },
    []
  );

  const handleRunInvestigation = async (addressOverride?: string) => {
    const target = (addressOverride ?? walletAddress).trim();
    if (!target) return;
    try {
      await runInvestigation(target, "manual");
    } catch (err) {
      setInvestigationError(
        err instanceof Error ? err.message : "Failed to investigate wallet"
      );
    }
  };

  const stopWatch = useCallback((message?: string) => {
    watchEnabledRef.current = false;
    setWatchEnabled(false);
    setNextRunAt(null);
    setSecondsToNextRun(null);
    if (message) setWatchError(message);
  }, []);

  const runWatchCycle = useCallback(
    async (target: string, intervalSec: number) => {
      try {
        await runInvestigation(target, "watch");
        watchErrorsRef.current = 0;
        setWatchError(null);
        if (watchEnabledRef.current) {
          setNextRunAt(Date.now() + intervalSec * 1000);
        }
      } catch (err) {
        watchErrorsRef.current += 1;
        const message =
          err instanceof Error ? err.message : "Autonomous cycle failed";
        if (watchErrorsRef.current >= 3) {
          stopWatch(
            `Watch stopped after 3 failed cycles (last error: ${message}). Check the wallet address and try again.`
          );
          return;
        }
        const backoffSec = Math.min(
          intervalSec * 2 ** watchErrorsRef.current,
          300
        );
        setWatchError(
          `Cycle failed (${message}). Backing off — retrying in ${backoffSec}s.`
        );
        if (watchEnabledRef.current) {
          setNextRunAt(Date.now() + backoffSec * 1000);
        }
      }
    },
    [runInvestigation, stopWatch]
  );

  const handleToggleWatch = () => {
    if (watchEnabled) {
      stopWatch();
      setWatchError(null);
      return;
    }
    const target = walletAddress.trim();
    if (!target) {
      setWatchError("Enter a whale wallet address first.");
      return;
    }
    watchErrorsRef.current = 0;
    setWatchError(null);
    setWatchAlert(null);
    setWatchRunCount(0);
    setWatchWallet(target);
    watchEnabledRef.current = true;
    setWatchEnabled(true);
    // First cycle runs immediately; the loop then schedules itself.
    void runWatchCycle(target, watchIntervalSec);
  };

  // Schedule subsequent autonomous cycles
  useEffect(() => {
    if (!watchEnabled || !watchWallet || nextRunAt === null) return;
    const delay = Math.max(0, nextRunAt - Date.now());
    const timer = setTimeout(() => {
      if (watchEnabledRef.current) {
        void runWatchCycle(watchWallet, watchIntervalSec);
      }
    }, delay);
    return () => clearTimeout(timer);
  }, [watchEnabled, watchWallet, nextRunAt, watchIntervalSec, runWatchCycle]);

  // Countdown display
  useEffect(() => {
    if (!watchEnabled || nextRunAt === null) {
      setSecondsToNextRun(null);
      return;
    }
    const tick = () =>
      setSecondsToNextRun(Math.max(0, Math.ceil((nextRunAt - Date.now()) / 1000)));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [watchEnabled, nextRunAt]);

  // Changing the target wallet stops the watch bound to the old one
  useEffect(() => {
    if (watchEnabled && watchWallet && walletAddress.trim() !== watchWallet) {
      stopWatch("Watch stopped because the target wallet changed.");
    }
  }, [walletAddress, watchEnabled, watchWallet, stopWatch]);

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

        <AutonomousWatchPanel
          enabled={watchEnabled}
          intervalSec={watchIntervalSec}
          onIntervalChange={setWatchIntervalSec}
          onToggle={handleToggleWatch}
          isRunning={isInvestigating && watchEnabled}
          secondsToNextRun={secondsToNextRun}
          runCount={watchRunCount}
          watchWallet={watchWallet}
          log={watchLog}
          alert={watchAlert}
          onDismissAlert={() => setWatchAlert(null)}
          watchError={watchError}
          onClearLog={() => setWatchLog([])}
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
