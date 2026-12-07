
import { NextResponse } from "next/server";
import { formatUnits, isAddress } from "viem";
import { getTokenPrices } from "@/lib/prices/get-token-prices";

const ALCHEMY_API_KEY = process.env.ALCHEMY_API_KEY;

const ALCHEMY_URL = ALCHEMY_API_KEY
  ? `https://base-mainnet.g.alchemy.com/v2/${ALCHEMY_API_KEY}`
  : null;

type AlchemyBalance = {
  contractAddress: string;
  tokenBalance: string;
  error?: string | null;
};

type AlchemyMetadata = {
  name?: string | null;
  symbol?: string | null;
  decimals?: number | null;
  logo?: string | null;
};

type TokenResult = {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  rawBalance: string;
  formattedBalance: string;
  logo: string | null;
};

async function alchemyRequest(
  method: string,
  params: unknown[]
) {
  if (!ALCHEMY_URL) {
    throw new Error("Alchemy API key is not configured");
  }

  const response = await fetch(ALCHEMY_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method,
      params,
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("Alchemy API request failed");
  }

  const data = await response.json();

  if (data.error) {
    throw new Error("Alchemy API returned an error");
  }

  return data.result;
}

async function getTokenMetadata(
  contractAddress: string
): Promise<AlchemyMetadata> {
  return alchemyRequest("alchemy_getTokenMetadata", [
    contractAddress,
  ]);
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ address: string }> }
) {
  try {
    if (!ALCHEMY_URL) {
      return NextResponse.json(
        { error: "Alchemy API key is not configured" },
        { status: 500 }
      );
    }

    const { address } = await params;

    if (!isAddress(address)) {
      return NextResponse.json(
        { error: "Invalid wallet address" },
        { status: 400 }
      );
    }

    const allBalances: AlchemyBalance[] = [];
    let pageKey: string | undefined;
    let pageCount = 0;

    do {
      const requestParams: unknown[] = [
        address,
        "erc20",
        {
          maxCount: 100,
          ...(pageKey ? { pageKey } : {}),
        },
      ];

      const result = await alchemyRequest(
        "alchemy_getTokenBalances",
        requestParams
      );

      allBalances.push(
        ...(result.tokenBalances as AlchemyBalance[])
      );

      pageKey = result.pageKey;
      pageCount += 1;
    } while (pageKey && pageCount < 10);

    const nonZeroBalances = allBalances.filter((token) => {
      if (!token.tokenBalance || token.error) {
        return false;
      }

      try {
        return BigInt(token.tokenBalance) > BigInt(0);
      } catch {
        return false;
      }
    });

    const tokens: TokenResult[] = [];

    for (
      let index = 0;
      index < nonZeroBalances.length;
      index += 10
    ) {
      const batch = nonZeroBalances.slice(index, index + 10);

      const metadataResults = await Promise.all(
        batch.map(async (token) => {
          try {
            const metadata = await getTokenMetadata(
              token.contractAddress
            );

            const decimals = metadata.decimals;

            if (
              typeof decimals !== "number" ||
              !Number.isInteger(decimals) ||
              decimals < 0 ||
              decimals > 255
            ) {
              return null;
            }

            const rawBalance = BigInt(token.tokenBalance);

            return {
              address: token.contractAddress,
              name: metadata.name || "Unknown Token",
              symbol: metadata.symbol || "UNKNOWN",
              decimals,
              rawBalance: rawBalance.toString(),
              formattedBalance: formatUnits(
                rawBalance,
                decimals
              ),
              logo: metadata.logo || null,
            };
          } catch {
            return null;
          }
        })
      );

      tokens.push(
        ...metadataResults.filter(
          (token): token is NonNullable<typeof token> =>
            token !== null
        )
      );
    }

    const prices = await getTokenPrices(
      tokens.map((token) => token.address)
    );

    const tokensWithPrices = tokens.map((token) => {
      const price = prices[token.address.toLowerCase()];

      if (!price) {
        return {
          ...token,
          priceUsd: null,
          valueUsd: null,
          liquidityUsd: null,
          dexId: null,
          pairUrl: null,
        };
      }

      const balance = Number(token.formattedBalance);
      const valueUsd = balance * price.priceUsd;

      return {
        ...token,
        priceUsd: price.priceUsd,
        valueUsd: Number.isFinite(valueUsd) ? valueUsd : null,
        liquidityUsd: price.liquidityUsd,
        dexId: price.dexId,
        pairUrl: price.pairUrl,
      };
    });

    return NextResponse.json(
      {
        address,
        network: "Base Mainnet",
        tokens: tokensWithPrices,
      },
      {
        headers: {
          "Cache-Control": "private, no-store",
        },
      }
    );
  } catch {
    return NextResponse.json(
      { error: "Unable to fetch token balances" },
      { status: 502 }
    );
  }
}
