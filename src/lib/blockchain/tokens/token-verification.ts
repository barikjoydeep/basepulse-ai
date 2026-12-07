
export type TokenVerificationStatus =
  | "verified"
  | "unverified"
  | "suspicious-metadata"
  | "contract-mismatch";

type VerifiedToken = {
  name: string;
  symbol: string;
  website: string;
  source: string;
};

type TokenIdentity = {
  address: string;
  name: string;
  symbol: string;
};

type TokenVerificationResult = {
  status: TokenVerificationStatus;
  reason: string | null;
  verifiedDetails: VerifiedToken | null;
};

const VERIFIED_TOKEN_CONTRACTS: Record<string, VerifiedToken> = {};

const KNOWN_MISMATCHED_CONTRACTS: Record<string, string> = {
  "0xf6b53ec90128b252ebb03026cd56f5219d793043":
    "Address differs from the official Rainbow contract reference reviewed.",

  "0x06c09ada7fbee2044f210629d4a0528c28d41646":
    "Address differs from the official Keeta contract reference reviewed.",

  "0x7dbb044907a185cc37dfd38659d5c1e21f76624c":
    "Address differs from the official Coinbase NFLXc contract reference reviewed.",
};

const SUSPICIOUS_METADATA_PATTERNS: Array<{
  pattern: RegExp;
  reason: string;
}> = [
  {
    pattern: /https?:\/\//i,
    reason: "Contains a URL in token metadata.",
  },
  {
    pattern: /www\./i,
    reason: "Contains a website address in token metadata.",
  },
  {
    pattern: /(?:^|[\s@])(?:[a-z0-9-]+\.)+(?:com|xyz|net|org|io|cash)(?:\b|\/)/i,
    reason: "Contains domain-like text in token metadata.",
  },
  {
    pattern: /telegram|t\.me/i,
    reason: "Contains a Telegram reference.",
  },
  {
    pattern: /discord|discord\.gg/i,
    reason: "Contains a Discord reference.",
  },
  {
    pattern: /airdrop|giveaway|free token/i,
    reason: "Contains promotional or airdrop-related wording.",
  },
  {
    pattern: /claim|reward|visit/i,
    reason: "Contains claim, reward, or visit-related wording.",
  },
  {
    pattern: /injectmemore/i,
    reason: "Matches a known suspicious metadata pattern.",
  },
  {
    pattern: /baseappisbuiltonethereum/i,
    reason: "Matches a known suspicious metadata pattern.",
  },
];

export function getTokenVerification(
  token: TokenIdentity
): TokenVerificationResult {
  const normalizedAddress = token.address.toLowerCase();

  const verifiedToken =
    VERIFIED_TOKEN_CONTRACTS[normalizedAddress];

  if (verifiedToken) {
    return {
      status: "verified",
      reason: null,
      verifiedDetails: verifiedToken,
    };
  }

  const mismatchReason =
    KNOWN_MISMATCHED_CONTRACTS[normalizedAddress];

  if (mismatchReason) {
    return {
      status: "contract-mismatch",
      reason: mismatchReason,
      verifiedDetails: null,
    };
  }

  const searchableText = `${token.name} ${token.symbol}`;

  const matchedPattern = SUSPICIOUS_METADATA_PATTERNS.find(
    (item) => item.pattern.test(searchableText)
  );

  if (matchedPattern) {
    return {
      status: "suspicious-metadata",
      reason: matchedPattern.reason,
      verifiedDetails: null,
    };
  }

  return {
    status: "unverified",
    reason: "No reviewed official contract reference is available.",
    verifiedDetails: null,
  };
}
