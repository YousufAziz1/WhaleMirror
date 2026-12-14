"use client";

import React, { useState } from "react";
import { ChevronDown, ChevronUp, Database, ExternalLink } from "lucide-react";
import type { DataReceipt } from "@/lib/types";

interface DataReceiptsDrawerProps {
  receipts: DataReceipt[];
}

export function DataReceiptsDrawer({ receipts }: DataReceiptsDrawerProps) {
  const [open, setOpen] = useState(false);

  if (receipts.length === 0) return null;

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0D1322]">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex w-full items-center justify-between px-5 py-3.5 text-left transition hover:bg-slate-900/40"
      >
        <div className="flex items-center gap-2.5">
          <Database className="h-4 w-4 text-emerald-400" />
          <span className="text-sm font-semibold text-white">
            CoinGecko Data Receipts &amp; RPC Audit Trail
          </span>
          <span className="rounded-full bg-slate-800 px-2 py-0.5 font-mono text-xs text-slate-300">
            {receipts.length} calls
          </span>
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-400">
          <span className="hidden sm:inline">
            Data powered by CoinGecko API
          </span>
          {open ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </div>
      </button>

      {open && (
        <div className="space-y-3 border-t border-slate-800 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400">
            <span>
              Every metric in WhaleMirror is deterministically computed from
              these live server-side responses.
            </span>
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-medium text-emerald-400 hover:underline"
            >
              Data powered by CoinGecko API
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          <div className="space-y-2">
            {receipts.map((r) => (
              <div
                key={r.id}
                className="rounded-lg border border-slate-800 bg-[#070B14] p-3 font-mono text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        r.source === "coingecko"
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-violet-500/15 text-violet-300"
                      }`}
                    >
                      {r.source} ({r.tier})
                    </span>
                    <span className="break-all text-slate-200">
                      {r.endpoint}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-slate-400">
                    <span
                      className={
                        r.status >= 200 && r.status < 300
                          ? "text-emerald-400"
                          : "text-amber-400"
                      }
                    >
                      HTTP {r.status}
                    </span>
                    <span>{r.latencyMs}ms</span>
                    <span>{r.timestamp}</span>
                  </div>
                </div>
                <div className="mt-2 break-all text-[11px] text-slate-400">
                  Fields: {JSON.stringify(r.keyFields)}
                </div>
                {r.rawPreview !== undefined && r.rawPreview !== null && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-[11px] font-medium text-emerald-400 hover:underline">
                      Raw JSON response
                    </summary>
                    <pre className="mt-2 max-h-64 overflow-auto whitespace-pre-wrap break-all rounded-md border border-slate-800 bg-black/40 p-2 text-[10px] leading-relaxed text-slate-300">
                      {(() => {
                        const raw = JSON.stringify(r.rawPreview, null, 2);
                        return raw.length > 6000
                          ? `${raw.slice(0, 6000)}\n… truncated for display (${raw.length.toLocaleString()} chars total)`
                          : raw;
                      })()}
                    </pre>
                  </details>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
