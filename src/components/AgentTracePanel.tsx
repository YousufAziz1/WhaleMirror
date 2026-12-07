"use client";

import React from "react";
import { CheckCircle2, AlertTriangle, Cpu, Clock } from "lucide-react";
import type { AgentStepLog } from "@/lib/types";

interface AgentTracePanelProps {
  steps: AgentStepLog[];
  isLoading: boolean;
}

export function AgentTracePanel({ steps, isLoading }: AgentTracePanelProps) {
  if (isLoading) {
    return (
      <div className="rounded-xl border border-slate-800 bg-[#0D1322] p-5">
        <div className="mb-4 flex items-center gap-2 text-sm font-semibold text-white">
          <Cpu className="h-4 w-4 animate-pulse text-violet-400" />
          Autonomous Agent Pipeline Running...
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            "Wallet & Holdings Discovery",
            "Long-Tail Pool & Rug-Shield Audit",
            "Smart-Money Scoring",
            "Policy-Guarded Mirror Plan",
          ].map((title, idx) => (
            <div
              key={title}
              className="animate-pulse rounded-lg border border-slate-800 bg-[#070B14] p-3.5"
            >
              <div className="text-xs font-semibold text-violet-400">
                Step {idx + 1}
              </div>
              <div className="mt-1 text-sm font-medium text-slate-300">
                {title}
              </div>
              <div className="mt-2 h-3 w-3/4 rounded bg-slate-800" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (steps.length === 0) return null;

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0D1322] p-5">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Cpu className="h-4 w-4 text-emerald-400" />
          Autonomous 4-Step Forensic Trace
        </div>
        <span className="text-xs text-slate-400">
          100% Grounded Tool Execution
        </span>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((s) => (
          <div
            key={s.step}
            className="flex flex-col justify-between rounded-lg border border-slate-800/90 bg-[#070B14] p-3.5"
          >
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-violet-400">
                  STEP {s.step}
                </span>
                {s.status === "warning" ? (
                  <AlertTriangle className="h-4 w-4 text-amber-400" />
                ) : (
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                )}
              </div>
              <h4 className="mt-1 text-sm font-semibold text-white">
                {s.title}
              </h4>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                {s.summary}
              </p>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-slate-800/70 pt-2 text-[11px] text-slate-500">
              <span className="truncate">{s.toolsUsed.join(" + ")}</span>
              <span className="ml-2 inline-flex shrink-0 items-center gap-1 font-mono">
                <Clock className="h-3 w-3" />
                {s.durationMs}ms
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
