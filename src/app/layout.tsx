
import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "./providers";
import SupportFooter from "@/components/support-footer";

export const metadata: Metadata = {
  title: "BasePulse AI | Financial Intelligence",
  description:
    "AI-powered financial intelligence for the Base ecosystem.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>
        <Providers>
          {children}
          <SupportFooter />
        </Providers>
      </body>
    </html>
  );
}
