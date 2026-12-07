
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { isAddress } from "viem";

const SESSION_COOKIE_NAME = "basepulse_session";
const SESSION_DURATION_SECONDS = 60 * 60 * 24;

function getSessionSecret() {
  const secret = process.env.SESSION_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error(
      "SESSION_SECRET must contain at least 32 characters."
    );
  }

  return new TextEncoder().encode(secret);
}

export async function createWalletSession(
  walletAddress: string
) {
  if (!isAddress(walletAddress)) {
    throw new Error("Invalid wallet address.");
  }

  const normalizedAddress = walletAddress.toLowerCase();

  const token = await new SignJWT({
    walletAddress: normalizedAddress,
    chainId: 8453,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("24h")
    .setIssuer("basepulse-ai")
    .setAudience("basepulse-wallet")
    .sign(getSessionSecret());

  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: SESSION_DURATION_SECONDS,
  });
}

export async function getWalletSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;

  if (!token) {
    return null;
  }

  try {
    const { payload } = await jwtVerify(
      token,
      getSessionSecret(),
      {
        issuer: "basepulse-ai",
        audience: "basepulse-wallet",
        algorithms: ["HS256"],
      }
    );

    if (
      typeof payload.walletAddress !== "string" ||
      !isAddress(payload.walletAddress) ||
      payload.chainId !== 8453
    ) {
      return null;
    }

    return {
      walletAddress: payload.walletAddress,
      chainId: 8453,
    };
  } catch {
    return null;
  }
}

export async function clearWalletSession() {
  const cookieStore = await cookies();

  cookieStore.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
    maxAge: 0,
  });
}
