
"use client";

import { useEffect, useState } from "react";
import {
  useAccount,
  useConnect,
  useDisconnect,
  useSwitchChain,
  useSignMessage,
} from "wagmi";
import { base } from "wagmi/chains";
import {
  Wallet,
  LogOut,
  ChevronDown,
  Check,
  Network,
  ShieldCheck,
} from "lucide-react";

export default function ConnectWallet() {
  const [isOpen, setIsOpen] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isCheckingSession, setIsCheckingSession] = useState(false);
  const [authError, setAuthError] = useState("");

  const { address, isConnected, chain } = useAccount();
  const { connectors, connect, isPending } = useConnect();
  const { disconnect } = useDisconnect();
  const { switchChain, isPending: isSwitching } = useSwitchChain();
  const {
    signMessageAsync,
    isPending: isSigning,
  } = useSignMessage();

  const isWrongNetwork = chain?.id !== base.id;

  useEffect(() => {
    let cancelled = false;

    async function restoreSession() {
      if (!isConnected || !address || chain?.id !== base.id) {
        setIsAuthenticated(false);
        setIsCheckingSession(false);
        return;
      }

      setIsCheckingSession(true);

      try {
        const response = await fetch("/api/auth/session", {
          method: "GET",
          cache: "no-store",
        });

        const data = await response.json();

        if (cancelled) return;

        const sessionMatches =
          response.ok &&
          data.authenticated === true &&
          typeof data.walletAddress === "string" &&
          data.walletAddress.toLowerCase() === address.toLowerCase();

        setIsAuthenticated(sessionMatches);

        if (
          response.ok &&
          data.authenticated === true &&
          !sessionMatches
        ) {
          await fetch("/api/auth/logout", {
            method: "POST",
          });
        }
      } catch {
        if (!cancelled) {
          setIsAuthenticated(false);
        }
      } finally {
        if (!cancelled) {
          setIsCheckingSession(false);
        }
      }
    }

    void restoreSession();

    return () => {
      cancelled = true;
    };
  }, [isConnected, address, chain?.id]);

  async function handleSignIn() {
    setAuthError("");

    if (!address || !isConnected || chain?.id !== base.id) {
      setAuthError("Connect your wallet to Base Mainnet first.");
      return;
    }

    try {
      const nonceResponse = await fetch("/api/auth/nonce", {
        method: "GET",
        cache: "no-store",
      });

      const nonceData = await nonceResponse.json();

      if (!nonceResponse.ok || !nonceData.nonce) {
        throw new Error(
          nonceData.error || "Unable to generate authentication nonce."
        );
      }

      const domain = window.location.host;
      const origin = window.location.origin;
      const issuedAt = new Date().toISOString();

      const message = [
        `${domain} wants you to sign in with your Ethereum account:`,
        address,
        "",
        "Sign in to BasePulse AI.",
        "",
        `URI: ${origin}`,
        "Version: 1",
        `Chain ID: ${base.id}`,
        `Nonce: ${nonceData.nonce}`,
        `Issued At: ${issuedAt}`,
      ].join("\n");

      const signature = await signMessageAsync({
        message,
      });

      const verifyResponse = await fetch("/api/auth/verify", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          message,
          signature,
        }),
      });

      const verifyData = await verifyResponse.json();

      if (!verifyResponse.ok || !verifyData.verified) {
        throw new Error(
          verifyData.error || "Wallet authentication failed."
        );
      }

      if (
        typeof verifyData.walletAddress !== "string" ||
        verifyData.walletAddress.toLowerCase() !== address.toLowerCase()
      ) {
        await fetch("/api/auth/logout", {
          method: "POST",
        });

        throw new Error("Authenticated wallet does not match.");
      }

      setIsAuthenticated(true);
    } catch (error) {
      setIsAuthenticated(false);

      setAuthError(
        error instanceof Error
          ? error.message
          : "Unable to authenticate wallet."
      );
    }
  }

  async function handleDisconnect() {
    setAuthError("");

    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
      });

      if (!response.ok) {
        throw new Error("Server session could not be cleared.");
      }

      setIsAuthenticated(false);
      disconnect();
    } catch {
      setAuthError(
        "Unable to clear server session. Please try again."
      );
    }
  }

  if (isConnected && address) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        {isWrongNetwork ? (
          <button
            type="button"
            onClick={() => switchChain({ chainId: base.id })}
            disabled={isSwitching}
            className="flex items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2.5 text-xs font-medium text-amber-300 transition hover:bg-amber-500/20 disabled:opacity-50"
          >
            <Network className="h-4 w-4" />
            {isSwitching ? "Switching..." : "Switch to Base"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void handleSignIn()}
            disabled={
              isSigning ||
              isAuthenticated ||
              isCheckingSession
            }
            className="flex items-center gap-2 rounded-xl border border-blue-500/30 bg-blue-500/10 px-3 py-2.5 text-xs font-medium text-blue-300 transition hover:bg-blue-500/20 disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" />
            {isSigning
              ? "Signing..."
              : isCheckingSession
                ? "Checking..."
                : isAuthenticated
                  ? "Authenticated"
                  : "Sign In"}
          </button>
        )}

        <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-2.5">
          <span
            className={`h-2 w-2 rounded-full ${
              isWrongNetwork
                ? "bg-amber-400"
                : isAuthenticated
                  ? "bg-emerald-400"
                  : "bg-zinc-500"
            }`}
          />

          <div className="flex flex-col">
            <span className="text-xs font-medium text-white">
              {address.slice(0, 6)}...{address.slice(-4)}
            </span>

            <span className="text-[10px] text-zinc-500">
              {isWrongNetwork
                ? chain?.name || "Unknown Network"
                : isAuthenticated
                  ? "Base · Authenticated"
                  : "Base · Not signed in"}
            </span>
          </div>

          <button
            type="button"
            onClick={() => void handleDisconnect()}
            aria-label="Disconnect wallet"
            className="ml-1 rounded-lg p-1 text-zinc-400 transition hover:bg-red-500/10 hover:text-red-400"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>

        {authError && (
          <p className="w-full text-xs text-red-400">
            {authError}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((previous) => !previous)}
        disabled={isPending}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        className="flex items-center gap-2 rounded-xl bg-[#1652f0] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-600 disabled:opacity-50"
      >
        <Wallet className="h-4 w-4" />

        {isPending ? "Connecting..." : "Connect Wallet"}

        <ChevronDown
          className={`h-4 w-4 transition-transform ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </button>

      {isOpen && (
        <>
          <button
            type="button"
            aria-label="Close wallet menu"
            onClick={() => setIsOpen(false)}
            className="fixed inset-0 z-40 cursor-default"
          />

          <div
            role="menu"
            className="absolute right-0 top-full z-50 mt-2 w-60 rounded-xl border border-white/10 bg-[#15161d] p-2 shadow-2xl"
          >
            <p className="px-3 py-2 text-xs font-medium text-zinc-500">
              CONNECT YOUR WALLET
            </p>

            {connectors.map((connector) => (
              <button
                key={connector.uid}
                type="button"
                role="menuitem"
                onClick={() => {
                  connect(
                    {
                      connector,
                      chainId: base.id,
                    },
                    {
                      onSuccess: () => setIsOpen(false),
                    }
                  );
                }}
                disabled={isPending}
                className="flex w-full items-center justify-between rounded-lg px-3 py-3 text-left text-sm text-zinc-200 transition hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span>{connector.name}</span>
                <Check className="h-4 w-4 text-zinc-600" />
              </button>
            ))}

            <div className="mt-2 border-t border-white/10 px-3 py-2">
              <p className="text-[11px] text-zinc-400">
                Network: Base Mainnet
              </p>
              <p className="mt-1 text-[10px] text-zinc-600">
                Chain ID: 8453
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
