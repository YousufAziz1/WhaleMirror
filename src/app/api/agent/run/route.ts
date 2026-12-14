import { NextRequest, NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { runForensicInvestigation } from "@/lib/agentEngine";

export const dynamic = "force-dynamic";

// One autonomous agent cycle, invocable by an external scheduler/cron:
//   GET /api/agent/run?wallet=<solana-address>
// Optional policy params: maxPositionUsd, maxSlippageBps, minPoolLiquidityUsd.
// Runs the same server-side investigation as the UI (CoinGecko keys stay
// server-side) and returns the decision plus a receipts summary so every
// number can be traced to its source call.
const DEFAULT_WALLET = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";

function clampParam(
  raw: string | null,
  fallback: number,
  min: number,
  max: number
): number {
  const value = Number(raw);
  if (!Number.isFinite(value) || value <= 0) return fallback;
  return Math.min(max, Math.max(min, value));
}

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const walletAddress = (params.get("wallet") || DEFAULT_WALLET).trim();

  try {
    new PublicKey(walletAddress);
  } catch {
    return NextResponse.json(
      { error: "Invalid Solana wallet address" },
      { status: 400 }
    );
  }

  try {
    const result = await runForensicInvestigation({
      walletAddress,
      maxPositionUsd: clampParam(params.get("maxPositionUsd"), 250, 1, 100000),
      maxSlippageBps: clampParam(params.get("maxSlippageBps"), 100, 1, 5000),
      minPoolLiquidityUsd: clampParam(
        params.get("minPoolLiquidityUsd"),
        25000,
        0,
        10000000
      ),
    });

    return NextResponse.json(
      {
        agent: "WhaleMirror",
        mode: "autonomous-cycle",
        generatedAt: result.generatedAt,
        walletAddress: result.walletAddress,
        decision: {
          trustScore: result.trustScore,
          verdict: result.verdict,
          totalPortfolioUsd: result.totalPortfolioUsd,
          approved: result.mirrorPlan.safeCandidates.map((c) => ({
            symbol: c.symbol,
            mint: c.mint,
            suggestedUsd: c.suggestedUsd,
            poolReserveUsd: c.poolReserveUsd,
            buyPressurePct: c.buyPressurePct,
            reason: c.reason,
          })),
          blocked: result.mirrorPlan.rejectedCandidates.map((c) => ({
            symbol: c.symbol,
            mint: c.mint,
            reason: c.reason,
          })),
        },
        executiveBrief: result.executiveBrief,
        findings: result.findings,
        agentSteps: result.agentSteps,
        receiptsSummary: result.dataReceipts.map((r) => ({
          source: r.source,
          endpoint: r.endpoint,
          status: r.status,
          latencyMs: r.latencyMs,
          timestamp: r.timestamp,
        })),
        apiTier: result.apiTier,
        schedulerHint:
          "Invoke this endpoint on a schedule (e.g. every 5-15 minutes) to run the agent autonomously; compare trustScore/verdict between cycles to detect changes.",
      },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    console.error("Agent cycle error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to run agent cycle",
      },
      { status: 500 }
    );
  }
}
