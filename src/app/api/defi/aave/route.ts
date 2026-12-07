
import { NextRequest, NextResponse } from "next/server";
import { isAddress } from "viem";

const AAVE_API = "https://api.v3.aave.com/graphql";
const BASE_CHAIN_ID = 8453;

const BASE_AAVE_POOL = "0xA238Dd80C259a72e81d7e4664a9801593F98d1c5";

type AaveGraphQLResponse = {
  data?: {
    userSupplies?: unknown[];
    userBorrows?: unknown[];
  };
  errors?: Array<{
    message?: string;
  }>;
};

export async function GET(request: NextRequest) {
  const address = request.nextUrl.searchParams.get("address");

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
    const response = await fetch(AAVE_API, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ query }),
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });

    if (!response.ok) {
      throw new Error(
        `Aave API returned status ${response.status}.`
      );
    }

    const result =
      (await response.json()) as AaveGraphQLResponse;

    if (result.errors?.length) {
      console.error("[Aave API GraphQL]", result.errors);

      throw new Error("Aave API returned GraphQL errors.");
    }

    if (
      !result.data ||
      !Array.isArray(result.data.userSupplies) ||
      !Array.isArray(result.data.userBorrows)
    ) {
      throw new Error("Invalid Aave API response.");
    }

    const supplies = result.data.userSupplies;
    const borrows = result.data.userBorrows;

    return NextResponse.json(
      {
        success: true,
        source: "Aave V3 API",
        protocol: "Aave V3",
        chainId: BASE_CHAIN_ID,
        walletAddress: address,
        poolAddress: BASE_AAVE_POOL,
        supplyCount: supplies.length,
        borrowCount: borrows.length,
        positionCount: supplies.length + borrows.length,
        supplies,
        borrows,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (error) {
    console.error("[Aave Positions API]", error);

    return NextResponse.json(
      {
        success: false,
        error: "Unable to retrieve Aave positions.",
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
