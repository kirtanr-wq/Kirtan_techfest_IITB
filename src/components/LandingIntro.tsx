import { useEffect, useRef, useState } from 'react';

interface LandingIntroProps {
  onComplete: () => void;
}

export function LandingIntro({ onComplete }: LandingIntroProps) {
  const [phase, setPhase] = useState<'entering' | 'visible' | 'exiting'>('entering');
  const completedRef = useRef(false);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    completedRef.current = false;

    const clearAll = () => {
      for (const id of timersRef.current) {
        window.clearTimeout(id);
      }
      timersRef.current = [];
    };

    const enterTimer = window.setTimeout(() => {
      setPhase('visible');
    }, 30);

    const fadeOutTimer = window.setTimeout(() => {
      setPhase('exiting');
    }, 4300);

    const doneTimer = window.setTimeout(() => {
      if (!completedRef.current) {
        completedRef.current = true;
        onComplete();
      }
    }, 5000);

    timersRef.current = [enterTimer, fadeOutTimer, doneTimer];

    return clearAll;
  }, [onComplete]);

  const handleSkip = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
    setPhase('exiting');
    const skipTimer = window.setTimeout(() => {
      if (!completedRef.current) {
        completedRef.current = true;
        onComplete();
      }
    }, 240);
    timersRef.current.push(skipTimer);
  };

  return (
    <div
      role="status"
      aria-label="CASCADE Infrastructure Intelligence"
      className={`cascade-landing fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#F5F3EB] px-6 transition-opacity duration-700 ease-out ${
        phase === 'visible'
          ? 'opacity-100'
          : 'opacity-0 pointer-events-none'
      }`}
    >
      {/* Subtle architectural framing hairline */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-6 border border-[#DCD9CE]/80 sm:inset-10"
      />

      {/* Centered Logo & Architectural Motif */}
      <div className="relative flex max-w-md flex-col items-center text-center">
        <svg
          viewBox="0 0 320 64"
          className="mb-8 h-16 w-72 overflow-visible"
          aria-hidden="true"
        >
          {/* Baseline architectural datum */}
          <line
            x1="16"
            y1="32"
            x2="304"
            y2="32"
            stroke="#DCD9CE"
            strokeWidth="1"
          />

          {/* Subtle connected topology line */}
          <path
            d="M 32 32 L 96 16 L 160 32 L 224 48 L 288 20"
            fill="none"
            stroke="#777B59"
            strokeWidth="1.25"
            className="landing-line-draw"
          />
          <path
            d="M 32 32 L 160 32 L 288 20"
            fill="none"
            stroke="#292D25"
            strokeWidth="1"
            strokeOpacity="0.35"
            className="landing-line-draw"
            style={{ animationDelay: '0.25s' }}
          />

          {[
            { cx: 32, cy: 32, fill: '#292D25', delay: '0.2s' },
            { cx: 96, cy: 16, fill: '#B66D50', delay: '0.6s' },
            { cx: 160, cy: 32, fill: '#777B59', delay: '1.0s' },
            { cx: 224, cy: 48, fill: '#777B59', delay: '1.4s' },
            { cx: 288, cy: 20, fill: '#292D25', delay: '1.8s' },
          ].map((node, idx) => (
            <g
              key={idx}
              className="landing-node-fade"
              style={{ animationDelay: node.delay }}
            >
              <circle
                cx={node.cx}
                cy={node.cy}
                r="6.5"
                fill="#F5F3EB"
                stroke={node.fill}
                strokeWidth="1"
                strokeOpacity="0.35"
              />
              <circle cx={node.cx} cy={node.cy} r="2.8" fill={node.fill} />
            </g>
          ))}
        </svg>

        <h1
          className={`font-editorial text-4xl font-medium text-[#292D25] transition-all duration-1000 ease-out sm:text-5xl ${
            phase === 'visible'
              ? 'tracking-[0.24em] opacity-100'
              : 'tracking-[0.16em] opacity-0'
          }`}
        >
          CASCADE
        </h1>

        <p
          className={`font-tech mt-4 text-[11px] tracking-[0.22em] text-[#77796E] uppercase transition-opacity delay-200 duration-1000 ${
            phase === 'visible' ? 'opacity-100' : 'opacity-0'
          }`}
        >
          INFRASTRUCTURE INTELLIGENCE
        </p>

        {/* Minimalist centered architectural rule */}
        <div
          aria-hidden="true"
          className="mt-8 h-px w-40 overflow-hidden bg-[#DCD9CE]"
        >
          <div
            className={`h-full origin-left bg-[#777B59] transition-transform duration-[4000ms] ease-out ${
              phase === 'entering' ? 'scale-x-0' : 'scale-x-100'
            }`}
          />
        </div>
      </div>

      <button
        type="button"
        onClick={handleSkip}
        className="font-tech absolute bottom-10 right-10 border border-[#DCD9CE] bg-[#FFFEFA] px-3 py-1.5 text-[11px] tracking-[0.14em] text-[#77796E] uppercase transition-colors hover:border-[#777B59] hover:text-[#292D25]"
      >
        Skip Intro →
      </button>
    </div>
  );
}
