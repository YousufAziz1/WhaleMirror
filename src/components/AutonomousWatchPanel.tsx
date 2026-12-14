"use client";

import React from "react";
import type { WatchLogEntry } from "@/lib/types";

interface Props {
  enabled: boolean;
  intervalSec: number;
  onIntervalChange: (sec: number) => void;
  onToggle: () => void;
  isRunning: boolean;
  secondsToNextRun: number | null;
  runCount: number;
  watchWallet: string | null;
  log: WatchLogEntry[];
  alert: string | null;
  onDismissAlert: () => void;
  watchError: string | null;
  onClearLog: () => void;
}

function shortWallet(w: string) {
  return w.length > 12 ? `${w.slice(0, 6)}…${w.slice(-4)}` : w;
}

export function AutonomousWatchPanel({
  enabled,
  intervalSec,
  onIntervalChange,
  onToggle,
  isRunning,
  secondsToNextRun,
  runCount,
  watchWallet,
  log,
  alert,
  onDismissAlert,
  watchError,
  onClearLog,
}: Props) {
  return (
    <section className="rounded-2xl border border-emerald-500/30 bg-[#0A1220] p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <h2 className="flex items-center gap-2 text-base font-semibold text-slate-100">
            <span
              className={`inline-block h-2.5 w-2.5 rounded-full ${
                enabled ? "animate-pulse bg-emerald-400" : "bg-slate-600"
              }`}
            />
            Autonomous Watch
          </h2>
          <p className="mt-1 text-sm text-slate-400">
            Turn it on once and the agent re-investigates the selected whale on
            its own — no further clicks. Each cycle re-checks live CoinGecko
            data, re-applies your guardrails, and logs what changed. It runs
            autonomously while watch is on in this tab; an external scheduler
            can also invoke one cycle via{" "}
            <code className="rounded bg-slate-800 px-1 py-0.5 text-xs text-emerald-300">
              GET /api/agent/run?wallet=…
            </code>
            .
          </p>
          {enabled && watchWallet && (
            <p className="mt-2 text-xs text-emerald-300">
              Watching {shortWallet(watchWallet)} · {runCount} autonomous{" "}
              {runCount === 1 ? "run" : "runs"} this session
              {isRunning
                ? " · investigating now…"
                : secondsToNextRun !== null
                  ? ` · next run in ${secondsToNextRun}s`
                  : ""}
            </p>
          )}
          {watchError && (
            <p className="mt-2 text-xs text-amber-300">{watchError}</p>
          )}
        </div>

        <div className="flex items-center gap-3">
          <label className="text-xs text-slate-400">
            Every{" "}
            <select
              value={intervalSec}
              disabled={enabled}
              onChange={(e) => onIntervalChange(Number(e.target.value))}
              className="rounded-lg border border-slate-700 bg-slate-900 px-2 py-1.5 text-sm text-slate-100 disabled:opacity-50"
            >
              <option value={30}>30s</option>
              <option value={60}>60s</option>
              <option value={120}>120s</option>
            </select>
          </label>
          <button
            type="button"
            onClick={onToggle}
            className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
              enabled
                ? "bg-rose-600 text-white hover:bg-rose-500"
                : "bg-emerald-500 text-slate-950 hover:bg-emerald-400"
            }`}
          >
            {enabled ? "Stop watch" : "Start autonomous watch"}
          </button>
        </div>
      </div>

      {alert && (
        <div className="mt-4 flex items-start justify-between gap-3 rounded-xl border border-amber-400/50 bg-amber-950/40 px-4 py-3 text-sm text-amber-100">
          <span>⚠️ {alert}</span>
          <button
            type="button"
            onClick={onDismissAlert}
            className="shrink-0 text-amber-300 hover:text-amber-100"
            aria-label="Dismiss alert"
          >
            ✕
          </button>
        </div>
      )}

      {log.length > 0 && (
        <div className="mt-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Autonomous decision log
            </h3>
            <button
              type="button"
              onClick={onClearLog}
              className="text-xs text-slate-500 hover:text-slate-300"
            >
              Clear log
            </button>
          </div>
          <ul className="mt-2 max-h-64 space-y-2 overflow-y-auto pr-1">
            {log.map((entry) => (
              <li
                key={entry.id}
                className={`rounded-xl border px-3 py-2 text-xs ${
                  entry.verdictChanged
                    ? "border-amber-400/50 bg-amber-950/30"
                    : "border-slate-800 bg-slate-900/60"
                }`}
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-mono text-slate-400">
                    {new Date(entry.timestamp).toLocaleTimeString()}
                  </span>
                  <span className="font-semibold text-slate-100">
                    Trust {entry.trustScore}/100 · {entry.verdict}
                  </span>
                  <span className="text-emerald-300">
                    {entry.approvedCount} approved
                    {entry.approvedSymbols.length > 0
                      ? ` (${entry.approvedSymbols.join(", ")})`
                      : ""}
                  </span>
                  <span className="text-rose-300">
                    {entry.blockedCount} blocked
                  </span>
                  <span className="text-slate-500">
                    {shortWallet(entry.walletAddress)}
                  </span>
                </div>
                {entry.changes.length > 0 && (
                  <p className="mt-1 text-slate-400">
                    {entry.changes.join(" · ")}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
