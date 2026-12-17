
import { NextRequest, NextResponse } from "next/server";
import { isAddress } from "viem";

const AAVE_API = "https://api.v3.aave.com/graphql";
const BASE_CHAIN_ID = 8453;

const BASE_AAVE_POOL =
  "0xA238Dd80C259a72e81d7e4664a9801593F98d1c5";

const MAX_RETRIES = 4;
const REQUEST_TIMEOUT = 20000;

type AaveGraphQLResponse = {
  data?: {
    userSupplies?: unknown[];
    userBorrows?: unknown[];
  };
  errors?: Array<{
    message?: string;
  }>;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    const cause = (error as Error & { cause?: unknown }).cause;

    return [
      error.message,
      cause instanceof Error ? cause.message : "",
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
  }

  return String(error).toLowerCase();
}

function isRetryableStatus(status: number): boolean {
  return (
    status === 408 ||
    status === 425 ||
    status === 429 ||
    status === 500 ||
    status === 502 ||
    status === 503 ||
    status === 504
  );
}

function isRetryableError(error: unknown): boolean {
  const message = getErrorMessage(error);

  return (
    message.includes("timeout") ||
    message.includes("timed out") ||
    message.includes("abort") ||
    message.includes("fetch failed") ||
    message.includes("network") ||
    message.includes("connection reset") ||
    message.includes("socket")
  );
}

function getRetryDelay(
  attempt: number,
  retryAfter: string | null
): number {
  if (retryAfter) {
    const seconds = Number(retryAfter);

    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.min(seconds * 1000, 15000);
    }

    const retryDate = Date.parse(retryAfter);

    if (!Number.isNaN(retryDate)) {
      return Math.min(
        Math.max(retryDate - Date.now(), 0),
        15000
      );
    }
  }

  return Math.min(
    1000 * Math.pow(2, attempt),
    10000
  );
}

async function fetchAaveWithRetry(
  query: string
): Promise<{
  result: AaveGraphQLResponse;
  attempts: number;
}> {
  let lastError: unknown;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const response = await fetch(AAVE_API, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ query }),
        cache: "no-store",
        signal: AbortSignal.timeout(REQUEST_TIMEOUT),
      });

      if (!response.ok) {
        const error = new Error(
          `Aave API returned HTTP ${response.status}.`
        );

        if (
          !isRetryableStatus(response.status) ||
          attempt >= MAX_RETRIES
        ) {
          throw error;
        }

        const delay = getRetryDelay(
          attempt,
          response.headers.get("Retry-After")
        );

        console.warn(
          `[Aave API] HTTP ${response.status}. Retry ${attempt + 1}/${MAX_RETRIES} after ${delay}ms.`
        );

        await response.body?.cancel().catch(() => {});
        await sleep(delay);
        continue;
      }

      const result =
        (await response.json()) as AaveGraphQLResponse;

      return {
        result,
        attempts: attempt + 1,
      };
    } catch (error) {
      lastError = error;

      if (
        attempt >= MAX_RETRIES ||
        !isRetryableError(error)
      ) {
        throw error;
      }

      const delay = getRetryDelay(attempt, null);

      console.warn(
        `[Aave API] Network retry ${attempt + 1}/${MAX_RETRIES} after ${delay}ms.`
      );

      await sleep(delay);
    }
  }

  throw lastError;
}

export async function GET(request: NextRequest) {
  const address =
    request.nextUrl.searchParams.get("address");

  if (!address || !isAddress(address)) {
    return NextResponse.json(
      {
        success: false,
        error: "A valid wallet address is required.",
      },
      { status: 400 }
    );
  }

  const query = `
    query {
      userSupplies(
        request: {
          markets: [
            {
              address: "${BASE_AAVE_POOL}"
              chainId: ${BASE_CHAIN_ID}
            }
          ]
          user: "${address}"
        }
      ) {
        market {
          name
          chain {
            chainId
          }
        }
        currency {
          symbol
          name
          address
        }
        balance {
          amount {
            value
          }
          usd
        }
        apy {
          formatted
        }
        isCollateral
        canBeCollateral
      }

      userBorrows(
        request: {
          markets: [
            {
              address: "${BASE_AAVE_POOL}"
              chainId: ${BASE_CHAIN_ID}
            }
          ]
          user: "${address}"
        }
      ) {
        market {
          name
          chain {
            chainId
          }
        }
        currency {
          symbol
          name
          address
        }
        debt {
          amount {
            value
          }
          usd
        }
        apy {
          formatted
        }
      }
    }
  `;

  try {
    const { result, attempts } =
      await fetchAaveWithRetry(query);

    const suppliesAvailable = Array.isArray(
      result.data?.userSupplies
    );

    const borrowsAvailable = Array.isArray(
      result.data?.userBorrows
    );

    const supplies = suppliesAvailable
      ? result.data!.userSupplies!
      : null;

    const borrows = borrowsAvailable
      ? result.data!.userBorrows!
      : null;

    const hasGraphQLErrors =
      Boolean(result.errors?.length);

    const dataComplete =
      suppliesAvailable &&
      borrowsAvailable &&
      !hasGraphQLErrors;

    if (
      !suppliesAvailable ||
      !borrowsAvailable
    ) {
      console.error(
        "[Aave API] Incomplete GraphQL response:",
        result.errors
      );
    }

    if (hasGraphQLErrors) {
      console.error(
        "[Aave API GraphQL]",
        result.errors
      );
    }

    const supplyCount = supplies?.length ?? null;
    const borrowCount = borrows?.length ?? null;

    const positionCount =
      supplyCount !== null &&
      borrowCount !== null
        ? supplyCount + borrowCount
        : null;

    return NextResponse.json(
      {
        success: true,
        dataComplete,
        status: dataComplete
          ? "complete"
          : "partial",

        source: "Aave V3 GraphQL API",
        protocol: "Aave V3",
        chainId: BASE_CHAIN_ID,

        walletAddress: address,
        poolAddress: BASE_AAVE_POOL,

        supplyCount,
        borrowCount,
        positionCount,

        supplies,
        borrows,

        scan: {
          suppliesAvailable,
          borrowsAvailable,
          graphQLErrors: result.errors ?? [],
          dataComplete,
        },

        request: {
          retryEnabled: true,
          attempts,
          maxRetries: MAX_RETRIES,
        },
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error(
      "[Aave Positions API]",
      error
    );

    const message =
      error instanceof Error
        ? error.message
        : "Unknown Aave API error";

    return NextResponse.json(
      {
        success: false,
        dataComplete: false,
        status: "unavailable",
        error: "Unable to retrieve Aave positions.",
        details: message,
        retryable: isRetryableError(error),
      },
      {
        status: 502,
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  }
}
