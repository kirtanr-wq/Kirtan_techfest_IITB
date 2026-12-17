import { ArrowRight, ArrowUpRight, Menu, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ModuleTab } from './WorkflowChrome.tsx';
import { HeroCityTwin } from './landing/HeroCityTwin.tsx';
import { getLandingEngineSnapshot } from './landing/landingData.ts';

interface LandingPageProps {
  onEnterPlatform: (targetTab?: ModuleTab) => void;
}

const NAV_ITEMS: Array<{
  label: string;
  scrollId?: string;
  targetTab?: ModuleTab;
}> = [
  { label: 'Platform', scrollId: 'platform' },
  { label: 'Methodology', targetTab: 'methodology' },
  { label: 'About', scrollId: 'about' },
];

const CORE_CAPABILITIES = [
  {
    code: '01',
    title: 'INFRASTRUCTURE DEPENDENCIES',
    detail:
      'Directed links across power, water, healthcare, transport, telecom, and emergency assets.',
    diagram: (
      <svg viewBox="0 0 64 28" className="h-7 w-16 shrink-0" aria-hidden="true">
        <line x1="8" y1="14" x2="32" y2="6" stroke="#777B59" strokeWidth="1.3" />
        <line x1="8" y1="14" x2="32" y2="22" stroke="#777B59" strokeWidth="1.3" />
        <line x1="32" y1="6" x2="56" y2="14" stroke="#292D25" strokeWidth="1.2" />
        <line x1="32" y1="22" x2="56" y2="14" stroke="#B66D50" strokeWidth="1.2" />
        <circle cx="8" cy="14" r="3.2" fill="#292D25" />
        <circle cx="32" cy="6" r="2.8" fill="#FFFEFA" stroke="#777B59" strokeWidth="1.3" />
        <circle cx="32" cy="22" r="2.8" fill="#FFFEFA" stroke="#777B59" strokeWidth="1.3" />
        <circle cx="56" cy="14" r="3.2" fill="#B66D50" />
      </svg>
    ),
  },
  {
    code: '02',
    title: 'CASCADING FAILURE SIMULATION',
    detail:
      'Tick-by-tick propagation tracking reserves, buffer inertia, and downstream disruption.',
    diagram: (
      <svg viewBox="0 0 64 28" className="h-7 w-16 shrink-0" aria-hidden="true">
        <line x1="6" y1="22" x2="58" y2="22" stroke="#DCD9CE" strokeWidth="1" />
        <path
          d="M 6 8 L 20 8 L 32 17 L 45 20 L 58 21"
          fill="none"
          stroke="#B66D50"
          strokeWidth="1.5"
        />
        <circle cx="20" cy="8" r="2.6" fill="#B34237" />
        <circle cx="32" cy="17" r="2.4" fill="#B57B2E" />
      </svg>
    ),
  },
  {
    code: '03',
    title: 'INTELLIGENT RECOVERY',
    detail:
      'Crew skill matching, road access awareness, and dependency-first repair sequencing.',
    diagram: (
      <svg viewBox="0 0 64 28" className="h-7 w-16 shrink-0" aria-hidden="true">
        <rect x="6" y="7" width="18" height="5" fill="#777B59" />
        <rect x="26" y="7" width="22" height="5" fill="#3F7D58" />
        <rect x="14" y="16" width="16" height="5" fill="#B66D50" />
        <rect x="32" y="16" width="24" height="5" fill="#777B59" />
      </svg>
    ),
  },
];

export function LandingPage({ onEnterPlatform }: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const snapshot = useMemo(() => getLandingEngineSnapshot(), []);

  const getScrollBehavior = (): ScrollBehavior => {
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return 'auto';
    }
    return 'smooth';
  };

  const scrollToSection = (id: string) => {
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: getScrollBehavior(), block: 'start' });
    }
  };

  const handleNavClick = (item: (typeof NAV_ITEMS)[number]) => {
    setMobileMenuOpen(false);
    if (item.scrollId) {
      scrollToSection(item.scrollId);
    } else if (item.targetTab) {
      onEnterPlatform(item.targetTab);
    }
  };

  return (
    <div className="cascade-landing min-h-screen bg-[#F5F3EB] text-[#292D25] overflow-x-hidden">
      {/* Navigation */}
      <header className="sticky top-0 z-30 border-b border-[#DCD9CE] bg-[#F5F3EB]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4 lg:px-8">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: getScrollBehavior() });
            }}
            className="font-editorial text-lg font-medium tracking-[0.16em] text-[#292D25] whitespace-nowrap shrink-0"
          >
            CASCADE
          </a>

          <nav
            aria-label="Landing Navigation"
            className="hidden items-center gap-8 md:flex"
          >
            {NAV_ITEMS.map((item) => (
              <button
                key={item.label}
                type="button"
                onClick={() => handleNavClick(item)}
                className="text-sm text-[#5E6155] transition-colors hover:text-[#292D25] whitespace-nowrap shrink-0"
              >
                {item.label}
              </button>
            ))}

            <button
              type="button"
              onClick={() => onEnterPlatform('overview')}
              className="font-tech inline-flex items-center gap-2 border border-[#292D25] bg-[#292D25] px-4 py-2 text-[11px] font-medium tracking-[0.12em] text-[#F5F3EB] uppercase transition-colors hover:bg-[#3A4035] whitespace-nowrap shrink-0"
            >
              ENTER PLATFORM
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </nav>

          {/* Mobile Menu Trigger */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={
              mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'
            }
            className="inline-flex items-center justify-center border border-[#DCD9CE] bg-[#FFFEFA] p-2 text-[#292D25] md:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-4 w-4" />
            ) : (
              <Menu className="h-4 w-4" />
            )}
          </button>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="border-t border-[#DCD9CE] bg-[#FFFEFA] px-6 py-4 md:hidden">
            <div className="flex flex-col gap-3">
              {NAV_ITEMS.map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => handleNavClick(item)}
                  className="py-1 text-left text-sm text-[#292D25]"
                >
                  {item.label}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onEnterPlatform('overview');
                }}
                className="font-tech mt-1 inline-flex items-center justify-center gap-2 bg-[#292D25] px-4 py-2.5 text-[11px] font-medium tracking-[0.12em] text-[#F5F3EB] uppercase"
              >
                ENTER PLATFORM
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="top">
        {/* 1. Dominant Navapur Urban Digital Twin Hero */}
        <section
          id="platform"
          className="border-b border-[#DCD9CE] bg-[#F5F3EB]"
        >
          <div className="mx-auto max-w-7xl px-6 pt-8 pb-14 lg:px-8 lg:pt-10 lg:pb-16">
            <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <p className="font-tech text-[11px] tracking-[0.16em] text-[#77796E] uppercase">
                  INFRASTRUCTURE INTELLIGENCE · NAVAPUR DIGITAL TWIN
                </p>
                <h1 className="font-editorial mt-2 text-[clamp(1.85rem,3.1vw,2.75rem)] font-medium leading-[1.08] tracking-[-0.025em] text-[#292D25]">
                  NAVAPUR URBAN DIGITAL TWIN — ELEVATED ISOMETRIC OVERLAY
                </h1>
              </div>

              <button
                type="button"
                onClick={() => onEnterPlatform('overview')}
                className="font-tech inline-flex items-center gap-2 self-start border border-[#777B59] bg-[#777B59] px-5 py-2.5 text-xs font-medium tracking-[0.12em] text-[#FFFEFA] uppercase transition-colors hover:border-[#292D25] hover:bg-[#292D25] whitespace-nowrap shrink-0 sm:self-auto"
              >
                OPEN WORKSPACE
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>

            <HeroCityTwin
              nodes={snapshot.nodes}
              edgeCount={snapshot.edges.length}
              demoSimulation={snapshot.powerCascadeSim}
            />
          </div>
        </section>

        {/* 2. Compact Introductory & Capabilities Section */}
        <section
          id="about"
          className="border-b border-[#DCD9CE] bg-[#FFFEFA]"
        >
          <div className="mx-auto max-w-7xl px-6 py-16 lg:px-8 lg:py-20">
            <div className="grid grid-cols-1 gap-8 border-b border-[#DCD9CE] pb-12 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-6">
                <h2 className="font-editorial text-3xl font-medium tracking-[-0.025em] text-[#292D25] sm:text-4xl">
                  Understand the city. Anticipate the impact.
                </h2>
              </div>
              <div className="lg:col-span-6">
                <p className="text-base leading-relaxed text-[#5E6155]">
                  CASCADE models the hidden dependencies connecting essential
                  urban infrastructure, simulates cascading failures and helps
                  decision-makers make better recovery decisions.
                </p>
              </div>
            </div>

            {/* Three Compact Capabilities (Hairline editorial strip, not bulky cards) */}
            <div className="grid grid-cols-1 divide-y divide-[#DCD9CE] md:grid-cols-3 md:divide-x md:divide-y-0">
              {CORE_CAPABILITIES.map((cap, idx) => (
                <div
                  key={cap.code}
                  className={`py-7 ${
                    idx === 0
                      ? 'md:pr-8'
                      : idx === 1
                      ? 'md:px-8'
                      : 'md:pl-8'
                  }`}
                >
                  <div className="flex items-center justify-between gap-4">
                    <span className="font-tech text-[11px] font-medium tracking-[0.12em] text-[#292D25] uppercase">
                      {cap.title}
                    </span>
                    {cap.diagram}
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-[#5E6155]">
                    {cap.detail}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Small Final Call to Action */}
        <section className="border-b border-[#3F4539] bg-[#292D25] text-[#F5F3EB]">
          <div className="mx-auto max-w-7xl px-6 py-16 lg:px-8 lg:py-20">
            <div className="flex flex-col justify-between gap-8 sm:flex-row sm:items-center">
              <h2 className="font-editorial text-2xl font-medium tracking-[-0.02em] text-[#FFFEFA] sm:text-4xl">
                See the city as one connected system.
              </h2>

              <button
                type="button"
                onClick={() => onEnterPlatform('overview')}
                className="font-tech inline-flex items-center gap-2.5 self-start border border-[#A7AC84] bg-[#777B59] px-6 py-3.5 text-xs font-medium tracking-[0.14em] text-[#FFFEFA] uppercase transition-colors hover:bg-[#8E936D] whitespace-nowrap shrink-0 sm:self-auto"
              >
                ENTER PLATFORM
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="bg-[#F5F3EB] text-[#292D25]">
        <div className="mx-auto flex max-w-7xl flex-col justify-between gap-4 px-6 py-8 sm:flex-row sm:items-center lg:px-8">
          <div className="flex flex-wrap items-baseline gap-3">
            <span className="font-editorial text-base font-medium tracking-[0.16em] text-[#292D25]">
              CASCADE
            </span>
            <span aria-hidden="true" className="text-[#DCD9CE]">
              ·
            </span>
            <span className="font-tech text-[10.5px] tracking-[0.14em] text-[#77796E] uppercase">
              Infrastructure Intelligence
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-6 font-tech text-[11px] text-[#77796E]">
            <button
              type="button"
              onClick={() => onEnterPlatform('methodology')}
              className="transition-colors hover:text-[#292D25] whitespace-nowrap"
            >
              Methodology
            </button>
            <span>© 2026 CASCADE</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
