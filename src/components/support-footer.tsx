
import {
  AtSign,
  Mail,
  Globe,
  MessageCircle,
  ExternalLink,
  Code2,
} from "lucide-react";

const linkStyle =
  "flex items-center gap-2 text-sm text-zinc-400 transition hover:text-white";

const externalLinkProps = {
  target: "_blank",
  rel: "noopener noreferrer",
};

export default function SupportFooter() {
  return (
    <footer className="mt-16 border-t border-white/10 bg-[#080b12] px-6 py-12">
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-10 md:grid-cols-3">
          <div>
            <h2 className="text-xl font-bold text-white">
              BasePulse AI
            </h2>

            <p className="mt-3 max-w-sm text-sm leading-6 text-zinc-400">
              Financial intelligence for the Base ecosystem.
              Explore onchain portfolios, verified research,
              tokenized assets and DeFi analytics.
            </p>

            <p className="mt-4 text-xs text-zinc-500">
              Understand your assets. Think beyond the market.
            </p>
          </div>

          <div>
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-white">
              Base Ecosystem
            </h3>

            <div className="flex flex-col gap-4">
              <a className={linkStyle} href="https://base.org" {...externalLinkProps}>
                <Globe size={16} />
                Base Website
                <ExternalLink size={13} />
              </a>

              <a className={linkStyle} href="https://discord.gg/buildonbase" {...externalLinkProps}>
                <MessageCircle size={16} />
                Base Discord
                <ExternalLink size={13} />
              </a>

              <a className={linkStyle} href="https://github.com/base-org" {...externalLinkProps}>
                <Code2 size={16} />
                Base GitHub
                <ExternalLink size={13} />
              </a>

              <a className={linkStyle} href="https://docs.base.org" {...externalLinkProps}>
                <Code2 size={16} />
                Base Documentation
                <ExternalLink size={13} />
              </a>
            </div>
          </div>

          <div>
            <h3 className="mb-4 text-sm font-semibold uppercase tracking-wider text-white">
              Creator & Support
            </h3>

            <p className="text-base font-semibold text-white">
              Joydeep Barik
            </p>

            <p className="mt-1 text-sm text-zinc-400">
              Web3 Community Builder
            </p>

            <div className="mt-5 flex flex-col gap-4">
              <a className={linkStyle} href="https://x.com/joydeepbrik12" {...externalLinkProps}>
                <AtSign size={16} />
                @joydeepbrik12
                <ExternalLink size={13} />
              </a>

              <a className={linkStyle} href="mailto:joydeep.mf@gmail.com">
                <Mail size={16} />
                joydeep.mf@gmail.com
              </a>

              <a className={linkStyle} href="https://github.com/barikjoydeep/basepulse-ai" {...externalLinkProps}>
                <Code2 size={16} />
                BasePulse AI on GitHub
                <ExternalLink size={13} />
              </a>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col justify-between gap-3 border-t border-white/10 pt-6 text-xs text-zinc-500 md:flex-row">
          <p>
            Built independently for the open Base ecosystem.
          </p>

          <p>
            Open Source · © 2026 BasePulse AI · All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  );
}
