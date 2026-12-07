import { NextResponse } from "next/server";
import { fetchSolanaMegafilterPools, getApiTier } from "@/lib/coingecko";
import type { DataReceipt } from "@/lib/types";

const PRESET_WALLETS = [
  {
    label: "Jupiter Aggregator Treasury",
    address: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
    tag: "DeFi Infrastructure",
  },
  {
    label: "Raydium Authority",
    address: "5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1",
    tag: "DEX Liquidity",
  },
  {
    label: "Solana Foundation / Ecosystem",
    address: "vines1vzrYbzLMRdu58ou5XTby4qAqVRLmqo36NKPTg",
    tag: "Ecosystem Whale",
  },
];

export async function GET() {
  const receipts: DataReceipt[] = [];
  const pools = await fetchSolanaMegafilterPools(receipts);

  return NextResponse.json({
    apiTier: getApiTier(),
    pools,
    presetWallets: PRESET_WALLETS,
    dataReceipts: receipts,
    fetchedAt: new Date().toISOString(),
  });
}
