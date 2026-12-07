import {
  createPublicClient,
  formatUnits,
  http,
  isAddress,
  type Address,
} from "viem";
import { base } from "viem/chains";
import { BASE_TOKENS } from "./token-list";

const publicClient = createPublicClient({
  chain: base,
  transport: http("https://mainnet.base.org"),
});

const erc20Abi = [
  {
    type: "function",
    name: "balanceOf",
    stateMutability: "view",
    inputs: [{ name: "account", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    type: "function",
    name: "decimals",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "uint8" }],
  },
  {
    type: "function",
    name: "symbol",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "string" }],
  },
  {
    type: "function",
    name: "name",
    stateMutability: "view",
    inputs: [],
    outputs: [{ name: "", type: "string" }],
  },
] as const;

export type TokenBalance = {
  address: Address;
  name: string;
  symbol: string;
  decimals: number;
  rawBalance: string;
  formattedBalance: string;
};

export async function getTokenBalance(
  walletAddress: string,
  tokenAddress: string
): Promise<TokenBalance> {
  if (!isAddress(walletAddress) || !isAddress(tokenAddress)) {
    throw new Error("Invalid wallet or token address");
  }

  const account = walletAddress as Address;
  const token = tokenAddress as Address;

  const [rawBalance, decimals, symbol, name] = await Promise.all([
    publicClient.readContract({
      address: token,
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [account],
    }),
    publicClient.readContract({
      address: token,
      abi: erc20Abi,
      functionName: "decimals",
    }),
    publicClient.readContract({
      address: token,
      abi: erc20Abi,
      functionName: "symbol",
    }),
    publicClient.readContract({
      address: token,
      abi: erc20Abi,
      functionName: "name",
    }),
  ]);

  return {
    address: token,
    name,
    symbol,
    decimals,
    rawBalance: rawBalance.toString(),
    formattedBalance: formatUnits(rawBalance, decimals),
  };
}

export async function getWalletTokenBalances(
  walletAddress: string
): Promise<TokenBalance[]> {
  if (!isAddress(walletAddress)) {
    throw new Error("Invalid wallet address");
  }

  const results = await Promise.allSettled(
    BASE_TOKENS.map((token) =>
      getTokenBalance(walletAddress, token.address)
    )
  );

  return results
    .filter(
      (result): result is PromiseFulfilledResult<TokenBalance> =>
        result.status === "fulfilled"
    )
    .map((result) => result.value)
    .filter((token) => BigInt(token.rawBalance) > BigInt(0));
}