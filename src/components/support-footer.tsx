
import {
  ArrowUpRight,
  BookOpen,
  Mail,
} from "lucide-react";

const BASE_LOGO =
  "https://raw.githubusercontent.com/base/brand-kit/main/logo/TheSquare/Digital/Base_square_blue.svg";

const footerLinks = [
  {
    title: "Base Website",
    href: "https://www.base.org/",
    icon: "base",
  },
  {
    title: "Base Discord",
    href: "https://discord.gg/buildonbase",
    icon: "discord",
  },
  {
    title: "Base GitHub",
    href: "https://github.com/base",
    icon: "github",
  },
  {
    title: "Base Documentation",
    href: "https://docs.base.org/",
    icon: "docs",
  },
  {
    title: "Project Repository",
    href: "https://github.com/barikjoydeep/basepulse-ai",
    icon: "github",
  },
  {
    title: "Follow on X",
    href: "https://x.com/joydeepbarik12",
    icon: "x",
  },
];

const iconUrls: Record<string, string> = {
  discord: "https://cdn.simpleicons.org/discord/5865F2",
  github: "https://cdn.simpleicons.org/github/FFFFFF",
  x: "https://cdn.simpleicons.org/x/FFFFFF",
};

function BrandIcon({ type }: { type: string }) {
  if (type === "base") {
    return (
      <img
        src={BASE_LOGO}
        alt="Base official logo"
        width={21}
        height={21}
        className="h-[21px] w-[21px] object-contain"
      />
    );
  }

  if (type === "docs") {
    return <BookOpen size={20} />;
  }

  const src = iconUrls[type];

  if (!src) return null;

  return (
    <img
      src={src}
      alt={`${type} logo`}
      width={20}
      height={20}
      className="h-5 w-5 object-contain"
    />
  );
}

function FooterLink({
  link,
}: {
  link: (typeof footerLinks)[number];
}) {
  return (
    <a
      href={link.href}
      target="_blank"
      rel="noopener noreferrer"
      className="group flex items-center gap-3 text-sm text-slate-400 transition hover:text-white"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] transition group-hover:border-blue-400/40 group-hover:bg-blue-500/10">
        <BrandIcon type={link.icon} />
      </span>

      <span>{link.title}</span>

      <ArrowUpRight
        size={14}
        className="ml-auto opacity-0 transition group-hover:opacity-100"
      />
    </a>
  );
}

export default function SupportFooter() {
  return (
    <footer className="relative mt-20 overflow-hidden border-t border-white/10 bg-[#080d19]">
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_bottom_left,rgba(0,82,255,0.10),transparent_55%)]" />

      <div className="relative mx-auto max-w-7xl px-6 py-14 lg:px-10">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-2 lg:grid-cols-4">

          <div className="lg:col-span-2">
            <div className="mb-6 flex items-center gap-4">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-blue-400/20 bg-blue-500/10">
                <img
                  src={BASE_LOGO}
                  alt="Base official logo"
                  width={32}
                  height={32}
                  className="h-8 w-8 object-contain"
                />
              </div>

              <div>
                <h2 className="text-xl font-bold tracking-tight text-white">
                  BasePulse AI
                </h2>
                <p className="text-sm text-slate-500">
                  Financial Intelligence
                </p>
              </div>
            </div>

            <p className="max-w-lg text-sm leading-8 text-slate-400">
              One intelligence platform for onchain portfolios,
              verified financial research, tokenized assets and
              DeFi analytics.
            </p>

            <p className="mt-6 text-sm font-medium text-blue-400">
              Understand your assets. Think beyond the market.
            </p>
          </div>

          <div>
            <h3 className="mb-6 text-sm font-bold uppercase tracking-wider text-white">
              Base Ecosystem
            </h3>

            <div className="space-y-4">
              {footerLinks.slice(0, 4).map((link) => (
                <FooterLink key={link.title} link={link} />
              ))}
            </div>
          </div>

          <div>
            <h3 className="mb-6 text-sm font-bold uppercase tracking-wider text-white">
              Connect
            </h3>

            <div className="space-y-4">
              {footerLinks.slice(4).map((link) => (
                <FooterLink key={link.title} link={link} />
              ))}

              <a
                href="mailto:YOUR_EMAIL@example.com"
                className="group flex items-center gap-3 text-sm text-slate-400 transition hover:text-white"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] transition group-hover:border-blue-400/40 group-hover:bg-blue-500/10">
                  <Mail size={20} />
                </span>

                <span>Email Support</span>

                <ArrowUpRight
                  size={14}
                  className="ml-auto opacity-0 transition group-hover:opacity-100"
                />
              </a>
            </div>
          </div>
        </div>

        <div className="mt-14 flex flex-col justify-between gap-4 border-t border-white/10 pt-7 sm:flex-row sm:items-center">
          <p className="text-xs text-slate-500">
            © 2026 BasePulse AI. All rights reserved.
          </p>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            Built for the Base ecosystem
          </div>
        </div>
      </div>
    </footer>
  );
}
