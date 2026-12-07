import type { Address } from "viem";

export type TokenConfig = {
  address: Address;
  name: string;
  symbol: string;
};

export const BASE_TOKENS: TokenConfig[] = [];