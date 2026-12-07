
const DEFILLAMA_CHAINS_URL =
  "https://api.llama.fi/v2/chains";

export type ChainTvlData = {
  name: string;
  tvlUsd: number;
  source: string;
  fetchedAt: string;
};

type DefiLlamaChain = {
  name?: string;
  tvl?: number;
};

export async function getBaseTvl(): Promise<ChainTvlData> {
  const response = await fetch(DEFILLAMA_CHAINS_URL, {
    method: "GET",
    cache: "no-store",
    headers: {
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(
      `DeFiLlama API request failed with status ${response.status}.`
    );
  }

  const data: unknown = await response.json();

  if (!Array.isArray(data)) {
    throw new Error("Invalid DeFiLlama API response.");
  }

  const base = (data as DefiLlamaChain[]).find(
    (chain) => chain.name?.toLowerCase() === "base"
  );

  if (
    !base ||
    typeof base.tvl !== "number" ||
    !Number.isFinite(base.tvl) ||
    base.tvl <= 0
  ) {
    throw new Error("Base TVL data is unavailable.");
  }

  return {
    name: "Base",
    tvlUsd: base.tvl,
    source: DEFILLAMA_CHAINS_URL,
    fetchedAt: new Date().toISOString(),
  };
}
