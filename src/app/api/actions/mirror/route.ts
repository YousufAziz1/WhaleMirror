import { NextRequest, NextResponse } from "next/server";
import {
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
} from "@solana/web3.js";

const MEMO_PROGRAM_ID = new PublicKey(
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr"
);

const ACTION_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Authorization, Content-Encoding, Accept-Encoding",
  "X-Action-Version": "2.1.3",
  "X-Blockchain-Ids": "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: ACTION_CORS_HEADERS });
}

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const wallet = searchParams.get("wallet") || "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4";
  const token = searchParams.get("token") || "SOL";
  const score = searchParams.get("score") || "80";

  const payload = {
    type: "action",
    icon: "https://www.coingecko.com/favicon.ico",
    title: `WhaleMirror Guarded Intent: ${token}`,
    description: `Log verified CoinGecko-backed copy-execution intent for wallet ${wallet.slice(0, 6)}...${wallet.slice(-4)} (Trust Score: ${score}/100) on Solana.`,
    label: `Log ${token} Mirror Intent`,
    links: {
      actions: [
        {
          label: `Log ${token} Mirror Intent ($250 Max)`,
          href: `/api/actions/mirror?wallet=${encodeURIComponent(wallet)}&token=${encodeURIComponent(token)}&score=${encodeURIComponent(score)}`,
        },
      ],
    },
  };

  return NextResponse.json(payload, { headers: ACTION_CORS_HEADERS });
}

export async function POST(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const wallet = searchParams.get("wallet") || "unknown";
    const token = searchParams.get("token") || "SOL";
    const score = searchParams.get("score") || "0";

    const body = await req.json();
    const accountStr = String(body?.account || "").trim();
    if (!accountStr) {
      return NextResponse.json(
        { error: "Missing account public key" },
        { status: 400, headers: ACTION_CORS_HEADERS }
      );
    }

    const account = new PublicKey(accountStr);
    const rpcUrl =
      process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";
    const connection = new Connection(rpcUrl, "confirmed");
    const { blockhash } = await connection.getLatestBlockhash();

    const memoText = `WhaleMirror|target=${wallet}|token=${token}|trust=${score}|ts=${new Date().toISOString()}`;
    const tx = new Transaction({
      feePayer: account,
      recentBlockhash: blockhash,
    }).add(
      new TransactionInstruction({
        keys: [{ pubkey: account, isSigner: true, isWritable: true }],
        programId: MEMO_PROGRAM_ID,
        data: Buffer.from(memoText, "utf-8"),
      })
    );

    const serialized = tx
      .serialize({ requireAllSignatures: false, verifySignatures: false })
      .toString("base64");

    return NextResponse.json(
      {
        transaction: serialized,
        message: `WhaleMirror: Sign to log ${token} mirror intent (Trust ${score}/100) on Solana.`,
      },
      { headers: ACTION_CORS_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "Failed to build Solana Action",
      },
      { status: 400, headers: ACTION_CORS_HEADERS }
    );
  }
}
