import { NextResponse } from "next/server";
import { fetchSolanaMegafilterPools, getApiTier } from "@/lib/coingecko";
import type { DataReceipt } from "@/lib/types";

const PRESET_WALLETS = [
  {
    label: "Mega Whale",
    address: "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM",
    tag: "~9M SOL",
  },
  {
    label: "Jupiter Program Account",
    address: "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4",
    tag: "DeFi Infrastructure",
  },
  {
    label: "Raydium AMM Authority",
    address: "5Q544fKrFoe6tsEbD7S8EmxGTJYAKtTVhAW5Q5pge4j1",
    tag: "DEX Liquidity",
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
