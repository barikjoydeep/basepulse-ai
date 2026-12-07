
const DEFILLAMA_PROTOCOLS_URL =
  "https://api.llama.fi/protocols";

export type BaseLendingProtocol = {
  name: string;
  slug: string;
  tvlUsd: number;
  websiteUrl: string | null;
  defillamaUrl: string;
};

export type BaseLendingData = {
  network: string;
  provider: string;
  protocolCount: number;
  aggregateProtocolTvlUsd: number;
  source: string;
  fetchedAt: string;
  methodologyNote: string;
  protocols: BaseLendingProtocol[];
};

type DefiLlamaProtocol = {
  name?: string;
  slug?: string;
  url?: string;
  category?: string;
  chainTvls?: Record<string, number>;
};

export async function getBaseLendingData(): Promise<BaseLendingData> {
  const response = await fetch(DEFILLAMA_PROTOCOLS_URL, {
    method: "GET",
    cache: "no-store",
    headers: {
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(20000),
  });

  if (!response.ok) {
    throw new Error(
      `DeFiLlama protocols API failed with status ${response.status}.`
    );
  }

  const data: unknown = await response.json();

  if (!Array.isArray(data)) {
    throw new Error("Invalid DeFiLlama protocols response.");
  }

  const lendingProtocols = (data as DefiLlamaProtocol[])
    .filter((protocol) => {
      const tvl = protocol.chainTvls?.Base;

      return (
        protocol.category?.toLowerCase() === "lending" &&
        typeof protocol.name === "string" &&
        protocol.name.trim().length > 0 &&
        typeof protocol.slug === "string" &&
        protocol.slug.trim().length > 0 &&
        typeof tvl === "number" &&
        Number.isFinite(tvl) &&
        tvl > 0
      );
    })
    .map((protocol) => {
      const slug = protocol.slug!.trim();

      const websiteUrl =
        typeof protocol.url === "string" &&
        protocol.url.trim().length > 0
          ? protocol.url.trim()
          : null;

      return {
        name: protocol.name!.trim(),
        slug,
        tvlUsd: protocol.chainTvls!.Base,
        websiteUrl,
        defillamaUrl: `https://defillama.com/protocol/${encodeURIComponent(slug)}`,
      };
    })
    .sort((a, b) => b.tvlUsd - a.tvlUsd);

  const aggregateProtocolTvlUsd = lendingProtocols.reduce(
    (total, protocol) => total + protocol.tvlUsd,
    0
  );

  if (
    lendingProtocols.length === 0 ||
    !Number.isFinite(aggregateProtocolTvlUsd)
  ) {
    throw new Error("Base lending protocol data is unavailable.");
  }

  return {
    network: "Base",
    provider: "DeFiLlama",
    protocolCount: lendingProtocols.length,
    aggregateProtocolTvlUsd,
    source: DEFILLAMA_PROTOCOLS_URL,
    fetchedAt: new Date().toISOString(),
    methodologyNote:
      "Aggregate protocol TVL may overlap due to composability and is not equivalent to unique supplied capital.",
    protocols: lendingProtocols,
  };
}
