import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import {
  ChevronLeft,
  ChevronRight,
  HelpCircle,
  X,
} from 'lucide-react';

export interface PageDemoBeat {
  id: string;
  title: string;
  description: string;
  readout?: string;
  highlightTarget: string;
  /** Optional hint on preferred tooltip placement relative to the target */
  placement?: 'auto' | 'bottom' | 'top' | 'left' | 'right';
}

interface UsePageDemoOptions {
  pageId: string;
  beats: PageDemoBeat[];
  onBeatChange?: (beatIndex: number, beat: PageDemoBeat) => void;
  onDemoEnd?: () => void;
}

export interface PageDemoController {
  isActive: boolean;
  beatIndex: number;
  activeBeat: PageDemoBeat | null;
  totalBeats: number;
  hasPrevious: boolean;
  hasNext: boolean;
  reducedMotion: boolean;
  goToBeat: (index: number) => void;
  prevBeat: () => void;
  nextBeat: () => void;
  skipDemo: () => void;
  completeDemo: () => void;
  replayDemo: () => void;
  isHighlighted: (target: string) => boolean;
}

const DEMO_STORAGE_PREFIX = 'cascade_guided_tour_v2_';

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Interactive step-by-step guided tour hook.
 * - Automatically starts ONCE per page on first visit in a session.
 * - NEVER auto-advances: strictly waits for manual Next / Previous / Skip interaction.
 * - Does not mutate simulation data or saved records.
 */
export function usePageDemo({
  pageId,
  beats,
  onBeatChange,
  onDemoEnd,
}: UsePageDemoOptions): PageDemoController {
  const [isActive, setIsActive] = useState<boolean>(false);
  const [beatIndex, setBeatIndex] = useState<number>(0);
  const [reducedMotion, setReducedMotion] = useState<boolean>(false);

  const onBeatChangeRef = useRef(onBeatChange);
  const onDemoEndRef = useRef(onDemoEnd);
  onBeatChangeRef.current = onBeatChange;
  onDemoEndRef.current = onDemoEnd;

  const beatsRef = useRef(beats);
  beatsRef.current = beats;

  const markSeen = useCallback(() => {
    if (typeof window === 'undefined') return;
    try {
      window.sessionStorage.setItem(`${DEMO_STORAGE_PREFIX}${pageId}`, '1');
    } catch {
      // Ignore storage restrictions
    }
  }, [pageId]);

  const finishDemo = useCallback(() => {
    markSeen();
    setIsActive(false);
    setBeatIndex(0);
    onDemoEndRef.current?.();
  }, [markSeen]);

  // Trigger automatically ONLY on first visit to this page in the browser session,
  // with a short gentle delay so the page settles first.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const rm = prefersReducedMotion();
    setReducedMotion(rm);

    let alreadySeen = false;
    try {
      alreadySeen =
        window.sessionStorage.getItem(`${DEMO_STORAGE_PREFIX}${pageId}`) ===
        '1';
    } catch {
      alreadySeen = false;
    }

    let openTimer: number | null = null;
    if (!alreadySeen && beatsRef.current.length > 0) {
      const delayMs = rm ? 0 : 280;
      openTimer = window.setTimeout(() => {
        setBeatIndex(0);
        setIsActive(true);
      }, delayMs);
    }

    return () => {
      if (openTimer !== null) {
        window.clearTimeout(openTimer);
      }
      onDemoEndRef.current?.();
    };
  }, [pageId]);

  // Notify caller whenever active step changes (read-only hook)
  useEffect(() => {
    if (!isActive) return;
    const beat = beatsRef.current[beatIndex];
    if (beat) {
      onBeatChangeRef.current?.(beatIndex, beat);
    }
  }, [isActive, beatIndex]);

  const replayDemo = useCallback(() => {
    setReducedMotion(prefersReducedMotion());
    setBeatIndex(0);
    setIsActive(true);
  }, []);

  const goToBeat = useCallback((idx: number) => {
    const clamped = Math.max(0, Math.min(beatsRef.current.length - 1, idx));
    setBeatIndex(clamped);
  }, []);

  const prevBeat = useCallback(() => {
    setBeatIndex((prev) => Math.max(0, prev - 1));
  }, []);

  const nextBeat = useCallback(() => {
    if (beatIndex + 1 >= beatsRef.current.length) {
      finishDemo();
    } else {
      setBeatIndex((prev) => prev + 1);
    }
  }, [beatIndex, finishDemo]);

  // Escape / Arrow keyboard shortcuts while tour is open
  useEffect(() => {
    if (!isActive || typeof window === 'undefined') return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        finishDemo();
      } else if (e.key === 'ArrowRight') {
        // Ignore if user is typing in an input/textarea
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        nextBeat();
      } else if (e.key === 'ArrowLeft') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        prevBeat();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isActive, finishDemo, nextBeat, prevBeat]);

  const activeBeat = isActive ? (beats[beatIndex] ?? null) : null;

  const isHighlighted = useCallback(
    (target: string) =>
      Boolean(isActive && activeBeat?.highlightTarget === target),
    [isActive, activeBeat]
  );

  return {
    isActive,
    beatIndex,
    activeBeat,
    totalBeats: beats.length,
    hasPrevious: beatIndex > 0,
    hasNext: beatIndex < beats.length - 1,
    reducedMotion,
    goToBeat,
    prevBeat,
    nextBeat,
    skipDemo: finishDemo,
    completeDemo: finishDemo,
    replayDemo,
    isHighlighted,
  };
}

export function demoHighlightClass(highlighted: boolean): string {
  return highlighted
    ? 'ring-2 ring-[#777B59] ring-offset-2 ring-offset-[#F5F3EB] relative z-20 transition-shadow duration-200'
    : '';
}

interface TooltipCoords {
  top: number;
  left: number;
  arrowSide: 'top' | 'bottom' | 'left' | 'right' | 'none';
  arrowOffset: number;
  mobileAnchored: boolean;
}

function computeTooltipCoords(
  targetRect: DOMRect | null,
  tooltipWidth: number,
  tooltipHeight: number,
  preferred: PageDemoBeat['placement'] = 'auto'
): TooltipCoords {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  const pad = 14;
  const gap = 12;

  // On narrow screens, anchor cleanly near the bottom so it never clips horizontally or vertically
  if (vw < 640 || !targetRect || (targetRect.width === 0 && targetRect.height === 0)) {
    const width = Math.min(tooltipWidth, vw - pad * 2);
    return {
      top: Math.max(pad, vh - tooltipHeight - pad),
      left: Math.max(pad, Math.round((vw - width) / 2)),
      arrowSide: 'none',
      arrowOffset: 0,
      mobileAnchored: true,
    };
  }

  const clampLeft = (x: number) =>
    Math.max(pad, Math.min(vw - tooltipWidth - pad, x));
  const clampTop = (y: number) =>
    Math.max(pad, Math.min(vh - tooltipHeight - pad, y));

  const targetCenterX = targetRect.left + targetRect.width / 2;
  const targetCenterY = targetRect.top + targetRect.height / 2;

  const fitsBottom = targetRect.bottom + gap + tooltipHeight + pad <= vh;
  const fitsTop = targetRect.top - gap - tooltipHeight - pad >= 0;
  const fitsRight = targetRect.right + gap + tooltipWidth + pad <= vw;
  const fitsLeft = targetRect.left - gap - tooltipWidth - pad >= 0;

  let chosen: 'bottom' | 'top' | 'right' | 'left' | 'inside' = 'bottom';

  const order: Array<'bottom' | 'top' | 'right' | 'left'> =
    preferred === 'top'
      ? ['top', 'bottom', 'right', 'left']
      : preferred === 'left'
      ? ['left', 'right', 'bottom', 'top']
      : preferred === 'right'
      ? ['right', 'left', 'bottom', 'top']
      : ['bottom', 'top', 'right', 'left'];

  const fitMap = {
    bottom: fitsBottom,
    top: fitsTop,
    right: fitsRight,
    left: fitsLeft,
  };

  const matched = order.find((side) => fitMap[side]);
  chosen = matched ?? 'inside';

  if (chosen === 'bottom') {
    const left = clampLeft(targetCenterX - tooltipWidth / 2);
    const top = clampTop(targetRect.bottom + gap);
    const arrowOffset = Math.max(
      24,
      Math.min(tooltipWidth - 24, targetCenterX - left)
    );
    return { top, left, arrowSide: 'top', arrowOffset, mobileAnchored: false };
  }

  if (chosen === 'top') {
    const left = clampLeft(targetCenterX - tooltipWidth / 2);
    const top = clampTop(targetRect.top - gap - tooltipHeight);
    const arrowOffset = Math.max(
      24,
      Math.min(tooltipWidth - 24, targetCenterX - left)
    );
    return {
      top,
      left,
      arrowSide: 'bottom',
      arrowOffset,
      mobileAnchored: false,
    };
  }

  if (chosen === 'right') {
    const left = clampLeft(targetRect.right + gap);
    const top = clampTop(targetCenterY - tooltipHeight / 2);
    const arrowOffset = Math.max(
      24,
      Math.min(tooltipHeight - 24, targetCenterY - top)
    );
    return {
      top,
      left,
      arrowSide: 'left',
      arrowOffset,
      mobileAnchored: false,
    };
  }

  if (chosen === 'left') {
    const left = clampLeft(targetRect.left - gap - tooltipWidth);
    const top = clampTop(targetCenterY - tooltipHeight / 2);
    const arrowOffset = Math.max(
      24,
      Math.min(tooltipHeight - 24, targetCenterY - top)
    );
    return {
      top,
      left,
      arrowSide: 'right',
      arrowOffset,
      mobileAnchored: false,
    };
  }

  // Tall/full-viewport element (e.g., 3D Digital Twin canvas): float cleanly at bottom-left inside the highlighted area
  const left = clampLeft(targetRect.left + 16);
  const top = clampTop(Math.min(targetRect.bottom - tooltipHeight - 16, vh - tooltipHeight - pad));
  return { top, left, arrowSide: 'none', arrowOffset: 0, mobileAnchored: false };
}

interface PageDemoBarProps {
  pageTitle: string;
  purpose: string;
  demo: PageDemoController;
  beats: PageDemoBeat[];
  compact?: boolean;
}

/**
 * Floating contextual walkthrough tooltip anchored near the highlighted UI element.
 * Keeps position synced on scroll and resize, pauses with a subtle entrance delay,
 * and waits strictly for manual Next / Previous / Skip interaction.
 */
export const PageDemoBar: React.FC<PageDemoBarProps> = ({
  pageTitle,
  purpose,
  demo,
  beats,
}) => {
  const tooltipRef = useRef<HTMLElement | null>(null);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);
  const [revealed, setRevealed] = useState<boolean>(
    typeof window === 'undefined'
  );

  const activeTarget = demo.activeBeat?.highlightTarget ?? null;
  const activePlacement = demo.activeBeat?.placement ?? 'auto';

  const updatePosition = useCallback(() => {
    if (typeof window === 'undefined' || !activeTarget) return;
    const targetEl = document.querySelector(
      `[data-demo-target="${activeTarget}"]`
    ) as HTMLElement | null;
    const tipEl = tooltipRef.current;
    const tipWidth = tipEl?.offsetWidth || Math.min(360, window.innerWidth - 28);
    const tipHeight = tipEl?.offsetHeight || 210;
    const rect = targetEl ? targetEl.getBoundingClientRect() : null;
    setCoords(computeTooltipCoords(rect, tipWidth, tipHeight, activePlacement));
  }, [activeTarget, activePlacement]);

  // Smoothly bring the highlighted element into view and gently reveal the tooltip after a short delay
  useEffect(() => {
    if (!demo.isActive || !activeTarget || typeof window === 'undefined') {
      return;
    }

    const targetEl = document.querySelector(
      `[data-demo-target="${activeTarget}"]`
    ) as HTMLElement | null;
    if (targetEl && typeof targetEl.scrollIntoView === 'function') {
      const rect = targetEl.getBoundingClientRect();
      const outOfView =
        rect.top < 72 || rect.bottom > window.innerHeight - 60;
      if (outOfView) {
        targetEl.scrollIntoView({
          behavior: demo.reducedMotion ? 'auto' : 'smooth',
          block: 'nearest',
        });
      }
    }

    setRevealed(demo.reducedMotion);
    const delayMs = demo.reducedMotion ? 0 : 180;
    const timer = window.setTimeout(() => {
      updatePosition();
      setRevealed(true);
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [demo.isActive, demo.beatIndex, activeTarget, demo.reducedMotion, updatePosition]);

  // Keep anchored during scroll (capture catches inner scroll containers) & resize
  useLayoutEffect(() => {
    if (!demo.isActive || !activeTarget || typeof window === 'undefined') {
      return;
    }

    updatePosition();
    const rafId = window.requestAnimationFrame(updatePosition);

    const handleViewportChange = () => updatePosition();
    window.addEventListener('scroll', handleViewportChange, true);
    window.addEventListener('resize', handleViewportChange);

    let observer: ResizeObserver | null = null;
    const targetEl = document.querySelector(
      `[data-demo-target="${activeTarget}"]`
    );
    if (typeof ResizeObserver !== 'undefined' && targetEl) {
      observer = new ResizeObserver(handleViewportChange);
      observer.observe(targetEl);
      if (tooltipRef.current) {
        observer.observe(tooltipRef.current);
      }
    }

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('scroll', handleViewportChange, true);
      window.removeEventListener('resize', handleViewportChange);
      observer?.disconnect();
    };
  }, [demo.isActive, demo.beatIndex, activeTarget, updatePosition]);

  if (!demo.isActive || !demo.activeBeat) return null;

  const isFirstBeat = demo.beatIndex <= 0;
  const isLastBeat = demo.beatIndex >= demo.totalBeats - 1;

  const positioningStyle: React.CSSProperties = coords
    ? {
        position: 'fixed',
        top: `${coords.top}px`,
        left: `${coords.left}px`,
        width: coords.mobileAnchored ? 'calc(100vw - 28px)' : '360px',
        maxWidth: 'calc(100vw - 28px)',
        zIndex: 60,
      }
    : {
        position: 'fixed',
        bottom: '20px',
        right: '20px',
        width: '360px',
        maxWidth: 'calc(100vw - 28px)',
        zIndex: 60,
      };

  return (
    <aside
      ref={tooltipRef}
      role="dialog"
      aria-live="polite"
      aria-label={`${pageTitle} Guided Walkthrough`}
      style={positioningStyle}
      className={`rounded-md border border-[#777B59] bg-[#FFFEFA] p-4 shadow-xl transition-opacity duration-200 ${
        revealed ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Directional Pointer Arrow */}
      {coords && coords.arrowSide === 'top' && (
        <span
          aria-hidden="true"
          style={{ left: `${coords.arrowOffset - 6}px` }}
          className="pointer-events-none absolute -top-[7px] h-3 w-3 rotate-45 border-l border-t border-[#777B59] bg-[#FFFEFA]"
        />
      )}
      {coords && coords.arrowSide === 'bottom' && (
        <span
          aria-hidden="true"
          style={{ left: `${coords.arrowOffset - 6}px` }}
          className="pointer-events-none absolute -bottom-[7px] h-3 w-3 rotate-45 border-b border-r border-[#777B59] bg-[#FFFEFA]"
        />
      )}
      {coords && coords.arrowSide === 'left' && (
        <span
          aria-hidden="true"
          style={{ top: `${coords.arrowOffset - 6}px` }}
          className="pointer-events-none absolute -left-[7px] h-3 w-3 rotate-45 border-b border-l border-[#777B59] bg-[#FFFEFA]"
        />
      )}
      {coords && coords.arrowSide === 'right' && (
        <span
          aria-hidden="true"
          style={{ top: `${coords.arrowOffset - 6}px` }}
          className="pointer-events-none absolute -right-[7px] h-3 w-3 rotate-45 border-r border-t border-[#777B59] bg-[#FFFEFA]"
        />
      )}

      <div className="space-y-2.5">
        {/* Header Row: Step counter + Skip */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono text-[11px] font-semibold text-[#777B59] tabular-nums whitespace-nowrap">
              {demo.beatIndex + 1} of {demo.totalBeats}
            </span>
            <span className="text-[#DCD9CE]" aria-hidden="true">
              ·
            </span>
            <span className="truncate text-[11px] font-medium text-[#77796E]">
              {pageTitle}
            </span>
          </div>

          <button
            type="button"
            onClick={demo.skipDemo}
            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#77796E] hover:bg-[#F5F3EB] hover:text-[#292D25] transition-colors whitespace-nowrap shrink-0"
          >
            <X className="h-3 w-3" />
            Skip Demo
          </button>
        </div>

        {/* Title & Live Readout */}
        <div className="space-y-1">
          <h3 className="font-display text-sm font-medium text-[#292D25] leading-snug">
            {demo.activeBeat.title}
          </h3>
          {demo.activeBeat.readout && (
            <div className="font-mono text-[11px] font-medium text-[#3F6E4F] tabular-nums">
              {demo.activeBeat.readout}
            </div>
          )}
          <p className="text-xs leading-relaxed text-[#292D25]/90">
            {demo.activeBeat.description}
          </p>
          {demo.beatIndex === 0 && (
            <p className="text-[11px] leading-relaxed text-[#77796E] pt-0.5">
              {purpose}
            </p>
          )}
        </div>

        {/* Step Progress Strip */}
        <div
          className="grid gap-1 pt-0.5"
          style={{
            gridTemplateColumns: `repeat(${beats.length}, minmax(0, 1fr))`,
          }}
        >
          {beats.map((b, idx) => {
            const done = idx < demo.beatIndex;
            const active = idx === demo.beatIndex;
            return (
              <button
                key={b.id}
                type="button"
                onClick={() => demo.goToBeat(idx)}
                title={`${idx + 1} of ${beats.length}: ${b.title}`}
                aria-label={`Go to step ${idx + 1} of ${beats.length}: ${b.title}`}
                className="py-1 focus:outline-none group"
              >
                <span
                  className={`block h-1 w-full rounded-full transition-colors ${
                    active
                      ? 'bg-[#777B59]'
                      : done
                      ? 'bg-[#A6AA8C]'
                      : 'bg-[#ECEAE0] group-hover:bg-[#DCD9CE]'
                  }`}
                />
              </button>
            );
          })}
        </div>

        {/* Manual Navigation Controls (Wait for User) */}
        <div className="flex items-center justify-between gap-2 border-t border-[#ECEAE0] pt-2.5">
          <button
            type="button"
            onClick={demo.prevBeat}
            disabled={isFirstBeat}
            className="inline-flex items-center gap-1 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1 text-xs font-medium text-[#292D25] hover:border-[#BDB9AA] disabled:opacity-40 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
          >
            <ChevronLeft className="h-3.5 w-3.5 text-[#77796E]" />
            Previous
          </button>

          <button
            type="button"
            onClick={demo.nextBeat}
            className="inline-flex items-center gap-1 rounded bg-[#777B59] px-3 py-1 text-xs font-medium text-[#FFFEFA] hover:bg-[#63674A] transition-colors whitespace-nowrap"
          >
            {isLastBeat ? 'Finish' : 'Next'}
            {!isLastBeat && <ChevronRight className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    </aside>
  );
};

interface ReplayDemoButtonProps {
  onClick: () => void;
  label?: string;
}

export const ReplayDemoButton: React.FC<ReplayDemoButtonProps> = ({
  onClick,
  label = 'Page Guide',
}) => (
  <button
    type="button"
    onClick={onClick}
    aria-label="Open interactive page guide"
    className="inline-flex items-center gap-1.5 rounded border border-[#DCD9CE] bg-[#FFFEFA] px-2.5 py-1.5 text-xs font-medium text-[#77796E] hover:border-[#777B59] hover:text-[#292D25] transition-colors whitespace-nowrap shrink-0"
  >
    <HelpCircle className="h-3.5 w-3.5 text-[#777B59]" />
    {label}
  </button>
);
