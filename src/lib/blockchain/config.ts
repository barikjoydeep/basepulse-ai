
import { createConfig, http } from "wagmi";
import { base, baseSepolia } from "wagmi/chains";
import { coinbaseWallet, injected } from "wagmi/connectors";

export const wagmiConfig = createConfig({
  chains: [base, baseSepolia],

  connectors: [
    coinbaseWallet({
      appName: "BasePulse AI",
    }),
    injected(),
  ],

  transports: {
    [base.id]: http(),
    [baseSepolia.id]: http(),
  },

  ssr: true,
});
