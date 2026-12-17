import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/app/providers";
import SupportFooter from "@/components/support-footer";
import WorkspaceNav from "@/components/workspace-nav";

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
          <WorkspaceNav />
          {children}
          <SupportFooter />
        </Providers>
      </body>
    </html>
  );
}