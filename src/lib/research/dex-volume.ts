
const DEFILLAMA_DEX_URL =
  "https://api.llama.fi/overview/dexs/Base";

export type DexVolumeData = {
  network: string;
  provider: string;
  volume24hUsd: number;
  volume7dUsd: number;
  volume30dUsd: number;
  volume1yUsd: number;
  volumeAllTimeUsd: number;
  protocolCount: number;
  dailyHistory: {
    timestamp: number;
    volumeUsd: number;
  }[];
  source: string;
  fetchedAt: string;
};

type DefiLlamaDexResponse = {
  total24h?: number;
  total7d?: number;
  total30d?: number;
  total1y?: number;
  totalAllTime?: number;
  totalDataChart?: [number, number][];
  protocols?: unknown[];
};

function isValidNumber(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value >= 0
  );
}

export async function getBaseDexVolume(): Promise<DexVolumeData> {
  const response = await fetch(DEFILLAMA_DEX_URL, {
    method: "GET",
    cache: "no-store",
    headers: {
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(
      `DeFiLlama DEX API request failed with status ${response.status}.`
    );
  }

  const data: unknown = await response.json();

  if (!data || typeof data !== "object") {
    throw new Error("Invalid DeFiLlama DEX API response.");
  }

  const dexData = data as DefiLlamaDexResponse;

  const volume24hUsd = dexData.total24h;
  const volume7dUsd = dexData.total7d;
  const volume30dUsd = dexData.total30d;
  const volume1yUsd = dexData.total1y;
  const volumeAllTimeUsd = dexData.totalAllTime;

  if (
    !isValidNumber(volume24hUsd) ||
    !isValidNumber(volume7dUsd) ||
    !isValidNumber(volume30dUsd) ||
    !isValidNumber(volume1yUsd) ||
    !isValidNumber(volumeAllTimeUsd)
  ) {
    throw new Error(
      "DeFiLlama DEX volume metrics are incomplete or invalid."
    );
  }

  const dailyHistory = Array.isArray(dexData.totalDataChart)
    ? dexData.totalDataChart
        .filter(
          (item): item is [number, number] =>
            Array.isArray(item) &&
            item.length >= 2 &&
            isValidNumber(item[0]) &&
            isValidNumber(item[1])
        )
        .slice(-30)
        .map(([timestamp, volumeUsd]) => ({
          timestamp,
          volumeUsd,
        }))
    : [];

  return {
    network: "Base",
    provider: "DeFiLlama",
    volume24hUsd,
    volume7dUsd,
    volume30dUsd,
    volume1yUsd,
    volumeAllTimeUsd,
    protocolCount: Array.isArray(dexData.protocols)
      ? dexData.protocols.length
      : 0,
    dailyHistory,
    source: DEFILLAMA_DEX_URL,
    fetchedAt: new Date().toISOString(),
  };
}
