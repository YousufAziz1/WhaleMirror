import { NextRequest, NextResponse } from "next/server";
import { PublicKey } from "@solana/web3.js";
import { runForensicInvestigation } from "@/lib/agentEngine";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const walletAddress = String(body?.walletAddress || "").trim();

    if (!walletAddress) {
      return NextResponse.json(
        { error: "walletAddress is required" },
        { status: 400 }
      );
    }

    try {
      new PublicKey(walletAddress);
    } catch {
      return NextResponse.json(
        { error: "Invalid Solana wallet address" },
        { status: 400 }
      );
    }

    const maxPositionUsd = Number(body?.maxPositionUsd || 250);
    const maxSlippageBps = Number(body?.maxSlippageBps || 100);
    const minPoolLiquidityUsd = Number(body?.minPoolLiquidityUsd || 25000);

    const result = await runForensicInvestigation({
      walletAddress,
      maxPositionUsd: Number.isFinite(maxPositionUsd) ? maxPositionUsd : 250,
      maxSlippageBps: Number.isFinite(maxSlippageBps) ? maxSlippageBps : 100,
      minPoolLiquidityUsd: Number.isFinite(minPoolLiquidityUsd)
        ? minPoolLiquidityUsd
        : 25000,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("Investigation error:", err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Failed to run forensic investigation",
      },
      { status: 500 }
    );
  }
}
