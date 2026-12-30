import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import { AppearanceTheme } from '../App';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { PWAInstallBanner, PWALoginDownloadSection } from './PWAInstallShare';
import { AuthUser } from '../types/school';
import {
  isValidCapitalStartPassword,
  isValidEmail,
  normalizeEmailInput,
  normalizeLoginIdentifier,
} from '../utils/text';
import { DEFAULT_SYSTEM_LOGO } from './LogoUploader';
import {
  clearRememberedCredentials,
  clearRememberedPasswordOnly,
  getRememberedEmail,
  isRememberEnabled,
  loadRememberedCredentials,
  saveRememberedCredentials,
} from '../utils/rememberCredentials';

interface LoginScreenProps {
  needsSetup: boolean;
  onNeedsSetupChange?: (needsSetup: boolean) => void;
  lang: Lang;
  onChangeLang: (lang: Lang) => void;
  theme: AppearanceTheme;
  onChangeTheme: (theme: AppearanceTheme) => void;
  systemName?: string;
  systemLogo?: string;
  logoHash?: string;
  sessionNotice?: string | null;
  onAuthenticated: (token: string, user: AuthUser, loginPassword?: string) => void;
  onOpenParentPortal?: () => void;
  onBackToWebsite?: () => void;
}

const WavingTanzaniaFlag: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cssWidth = 96;
    const cssHeight = 72;
    const dpr = Math.min(window.devicePixelRatio || 1, 3);
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);

    // Flag geometry inside canvas (3:2 official ratio with clean room for wind flutter & flagpole)
    const poleX = 8;
    const flagX = poleX + 2;
    const flagY = 12;
    const flagW = 75;
    const flagH = 50; // exact 3:2 ratio

    // Pre-render sharp official Tanzania flag + fine woven cloth texture onto offscreen canvas
    const offscreen = document.createElement('canvas');
    offscreen.width = Math.round(flagW * dpr);
    offscreen.height = Math.round(flagH * dpr);
    const octx = offscreen.getContext('2d');
    if (!octx) return;

    octx.scale(dpr, dpr);

    // Base sky blue (#00A3DD)
    octx.fillStyle = '#00A3DD';
    octx.fillRect(0, 0, flagW, flagH);

    // Upper-left emerald green triangle (#1EB53A)
    octx.fillStyle = '#1EB53A';
    octx.beginPath();
    octx.moveTo(0, 0);
    octx.lineTo(flagW, 0);
    octx.lineTo(0, flagH);
    octx.closePath();
    octx.fill();

    // Diagonal golden-yellow border (#FCD116) & black band (#0B0E14) clipped to flag rectangle
    octx.save();
    octx.beginPath();
    octx.rect(0, 0, flagW, flagH);
    octx.clip();

    octx.lineCap = 'butt';
    octx.strokeStyle = '#FCD116';
    octx.lineWidth = flagH * 0.35;
    octx.beginPath();
    octx.moveTo(-flagW * 0.25, flagH * 1.25);
    octx.lineTo(flagW * 1.25, -flagH * 0.25);
    octx.stroke();

    octx.strokeStyle = '#0B0E14';
    octx.lineWidth = flagH * 0.225;
    octx.beginPath();
    octx.moveTo(-flagW * 0.25, flagH * 1.25);
    octx.lineTo(flagW * 1.25, -flagH * 0.25);
    octx.stroke();

    // Subtle nylon/cotton fabric weave texture so cloth looks tactile up close
    octx.fillStyle = 'rgba(255, 255, 255, 0.045)';
    for (let y = 0; y < flagH; y += 2) {
      for (let x = y % 4 === 0 ? 0 : 1; x < flagW; x += 2) {
        octx.fillRect(x, y, 1, 1);
      }
    }
    octx.restore();

    const reducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const waveOffset = (u: number, phase: number): number => {
      const env = Math.pow(u, 1.12);
      const primary = Math.sin(u * 4.9 - phase * 2.75) * (4.1 * env);
      const secondary = Math.sin(u * 9.4 - phase * 4.4) * (1.15 * Math.pow(u, 1.35));
      // Slight gentle wind lift toward the outer tip
      const lift = -1.1 * Math.pow(u, 1.4);
      return primary + secondary + lift;
    };

    const drawFrame = (timeMs: number) => {
      const t = timeMs * 0.001;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssWidth, cssHeight);

      // Lightweight soft ambient drop shadow behind the flag (fast on mobile & Safari)
      const drawShadowPass = (offsetX: number, offsetY: number, alpha: number) => {
        ctx.fillStyle = `rgba(2, 6, 16, ${alpha})`;
        ctx.beginPath();
        for (let x = 0; x <= flagW; x += 2) {
          const u = x / flagW;
          const dy = waveOffset(u, t);
          const px = flagX + offsetX + x * (1 - 0.042 * u);
          const py = flagY + offsetY + dy;
          if (x === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        for (let x = flagW; x >= 0; x -= 2) {
          const u = x / flagW;
          const dy = waveOffset(u, t);
          const px = flagX + offsetX + x * (1 - 0.042 * u);
          const py = flagY + offsetY + flagH + dy;
          ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      };
      drawShadowPass(1.8, 3.6, 0.22);
      drawShadowPass(1.0, 2.2, 0.28);

      // Render flag cloth strip-by-strip at 0.5px resolution for seamless waves and real fold lighting
      const step = 0.5;
      const topPts: Array<{ x: number; y: number }> = [];
      const bottomPts: Array<{ x: number; y: number }> = [];

      for (let x = 0; x < flagW; x += step) {
        const u = x / flagW;
        const dy = waveOffset(u, t);
        const dyNext = waveOffset(Math.min(1, (x + 1) / flagW), t);
        const slope = dyNext - dy;

        // Subtle horizontal compression in deeper folds
        const destX = flagX + x * (1 - 0.042 * u);
        const destY = flagY + dy;
        // Slight vertical perspective flutter at crests
        const pinch = Math.sin(u * 4.9 - t * 2.75) * 0.8 * u;
        const destH = flagH - pinch;

        const safeSrcX = Math.min(offscreen.width - 1, Math.max(0, x * dpr));
        const safeSrcW = Math.min(
          offscreen.width - safeSrcX,
          Math.max(1, step * dpr + 0.6)
        );

        ctx.drawImage(
          offscreen,
          safeSrcX,
          0,
          safeSrcW,
          offscreen.height,
          destX,
          destY,
          step + 0.45,
          destH
        );

        // Physically inspired specular crest highlights & valley shadows
        if (slope < 0) {
          const highlight = Math.min(0.32, Math.abs(slope) * 0.62) * (0.35 + 0.65 * u);
          ctx.fillStyle = `rgba(255, 255, 255, ${highlight.toFixed(3)})`;
          ctx.fillRect(destX, destY, step + 0.35, destH);
        } else if (slope > 0) {
          const shadow = Math.min(0.4, slope * 0.78) * (0.3 + 0.7 * u);
          ctx.fillStyle = `rgba(3, 10, 20, ${shadow.toFixed(3)})`;
          ctx.fillRect(destX, destY, step + 0.35, destH);
        }

        if (Math.round(x * 2) % 4 === 0 || x + step >= flagW) {
          topPts.push({ x: destX, y: destY });
          bottomPts.push({ x: destX, y: destY + destH });
        }
      }

      // Crisp stitched cloth hem edge highlight along top & bottom edges
      if (topPts.length > 1) {
        ctx.save();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.24)';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(topPts[0].x, topPts[0].y + 0.4);
        for (let i = 1; i < topPts.length; i++) {
          ctx.lineTo(topPts[i].x, topPts[i].y + 0.4);
        }
        ctx.stroke();

        ctx.strokeStyle = 'rgba(0, 0, 0, 0.28)';
        ctx.beginPath();
        ctx.moveTo(bottomPts[0].x, bottomPts[0].y - 0.3);
        for (let i = 1; i < bottomPts.length; i++) {
          ctx.lineTo(bottomPts[i].x, bottomPts[i].y - 0.3);
        }
        ctx.stroke();
        ctx.restore();
      }

      // Metallic brushed flagpole + golden sphere finial + brass hoist rings
      const poleGrad = ctx.createLinearGradient(poleX - 1.5, 0, poleX + 2, 0);
      poleGrad.addColorStop(0, '#64748B');
      poleGrad.addColorStop(0.42, '#F1F5F9');
      poleGrad.addColorStop(0.8, '#94A3B8');
      poleGrad.addColorStop(1, '#334155');
      ctx.fillStyle = poleGrad;
      ctx.beginPath();
      ctx.roundRect(poleX - 1.2, 8.5, 2.5, cssHeight - 10, 1.2);
      ctx.fill();

      // Golden finial orb on top of pole
      const finialGrad = ctx.createRadialGradient(poleX - 0.8, 6.2, 0.4, poleX, 7.2, 3.2);
      finialGrad.addColorStop(0, '#FEF08A');
      finialGrad.addColorStop(0.45, '#F5C451');
      finialGrad.addColorStop(1, '#92400E');
      ctx.fillStyle = finialGrad;
      ctx.beginPath();
      ctx.arc(poleX, 7.2, 2.8, 0, Math.PI * 2);
      ctx.fill();

      // Top & bottom brass hoist grommets
      ctx.fillStyle = '#FCD116';
      ctx.fillRect(poleX + 0.8, flagY + 2, 2.2, 1.8);
      ctx.fillRect(poleX + 0.8, flagY + flagH - 4, 2.2, 1.8);
    };

    if (reducedMotion) {
      drawFrame(450);
      return;
    }

    let rafId = 0;
    const tick = (now: number) => {
      drawFrame(now);
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-label="Bendera ya Jamhuri ya Muungano wa Tanzania"
      title="Jamhuri ya Muungano wa Tanzania"
      className="relative h-[64px] w-[86px] sm:h-[72px] sm:w-[96px] shrink-0 select-none flex items-center justify-center"
    >
      <canvas
        ref={canvasRef}
        className="h-full w-full block"
      />
    </div>
  );
};

const AnimatedShieldLogo: React.FC<{ systemLogo?: string; alt: string }> = ({ systemLogo, alt }) => {
  const logoSrc = systemLogo || DEFAULT_SYSTEM_LOGO;
  const isDefaultEmblem = logoSrc === DEFAULT_SYSTEM_LOGO;
  return (
    <div className="relative h-14 w-14 sm:h-16 sm:w-16 shrink-0 flex items-center justify-center">
      {/* Pulsing crimson & blue ambient glow */}
      <div
        aria-hidden="true"
        className="robema-shield-halo absolute -inset-1.5 rounded-full bg-[radial-gradient(circle,rgba(30,144,255,0.45)_0%,rgba(192,20,60,0.42)_55%,transparent_75%)] blur-[5px]"
      />

      {/* Rotating dashed outer neon ring */}
      <svg
        aria-hidden="true"
        viewBox="0 0 72 72"
        className="robema-dashed-ring absolute inset-0 h-full w-full"
        fill="none"
      >
        <circle
          cx="36"
          cy="36"
          r="33.5"
          stroke="#1E90FF"
          strokeOpacity="0.8"
          strokeWidth="1.6"
          strokeDasharray="6 5"
        />
      </svg>

      {/* Crimson #C0143C circle frame */}
      <div className="relative h-[48px] w-[48px] sm:h-[54px] sm:w-[54px] rounded-full border-[2px] border-[#C0143C] bg-[#08172E]/95 shadow-[0_0_16px_rgba(192,20,60,0.45)] flex items-center justify-center overflow-hidden">
        <img
          src={logoSrc}
          alt={alt}
          className={
            isDefaultEmblem
              ? 'h-full w-full rounded-full object-cover scale-[1.14]'
              : 'h-9 w-9 object-contain'
          }
        />
      </div>
    </div>
  );
};

interface PublicTelemetryData {
  students: number;
  teachers: number;
  resultsRate: number;
  attendanceRate: number;
  passIndex: number;
  termCoverage: number;
  examTrendDelta: number;
  classOutput: { label: string; pct: number }[];
  examTrend: number[];
}

const EMPTY_TELEMETRY: PublicTelemetryData = {
  students: 0,
  teachers: 0,
  resultsRate: 0,
  attendanceRate: 0,
  passIndex: 0,
  termCoverage: 0,
  examTrendDelta: 0,
  classOutput: [
    { label: 'II', pct: 0 },
    { label: 'III', pct: 0 },
    { label: 'IV', pct: 0 },
    { label: 'V', pct: 0 },
    { label: 'VI', pct: 0 },
    { label: 'VII', pct: 0 },
  ],
  examTrend: [],
};

function buildTrendPolylinePath(points: number[]): { path: string; endX: number; endY: number } {
  if (points.length === 0) {
    return { path: 'M8 62 L198 62', endX: 198, endY: 62 };
  }
  const normalized = points.length === 1 ? [points[0], points[0]] : points;
  const minVal = Math.max(0, Math.min(...normalized) - 8);
  const maxVal = Math.min(100, Math.max(...normalized) + 8);
  const span = Math.max(10, maxVal - minVal);
  const xStart = 8;
  const xEnd = 198;
  const yTop = 12;
  const yBottom = 64;
  const coords = normalized.map((val, idx) => {
    const x =
      normalized.length === 1
        ? xEnd
        : Math.round(xStart + (idx / (normalized.length - 1)) * (xEnd - xStart));
    const ratio = (val - minVal) / span;
    const y = Math.round(yBottom - ratio * (yBottom - yTop));
    return { x, y };
  });
  const path = coords.map((pt, i) => `${i === 0 ? 'M' : 'L'}${pt.x} ${pt.y}`).join(' ');
  const last = coords[coords.length - 1];
  return { path, endX: last.x, endY: last.y };
}

const BackgroundDashboardTelemetry: React.FC<{ lang: Lang }> = ({ lang }) => {
  const [target, setTarget] = useState<PublicTelemetryData>(EMPTY_TELEMETRY);
  const [counts, setCounts] = useState({
    students: 0,
    teachers: 0,
    resultsRate: 0,
    attendanceRate: 0,
    passIndex: 0,
    termCoverage: 0,
  });

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    fetch('/api/public/telemetry', { signal: controller.signal, cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Partial<PublicTelemetryData> | null) => {
        if (!active || !data) return;
        setTarget({
          students: typeof data.students === 'number' ? data.students : 0,
          teachers: typeof data.teachers === 'number' ? data.teachers : 0,
          resultsRate: typeof data.resultsRate === 'number' ? data.resultsRate : 0,
          attendanceRate: typeof data.attendanceRate === 'number' ? data.attendanceRate : 0,
          passIndex: typeof data.passIndex === 'number' ? data.passIndex : 0,
          termCoverage: typeof data.termCoverage === 'number' ? data.termCoverage : 0,
          examTrendDelta: typeof data.examTrendDelta === 'number' ? data.examTrendDelta : 0,
          classOutput:
            Array.isArray(data.classOutput) && data.classOutput.length > 0
              ? data.classOutput.slice(0, 6)
              : EMPTY_TELEMETRY.classOutput,
          examTrend: Array.isArray(data.examTrend) ? data.examTrend : [],
        });
      })
      .catch(() => {
        // Ignore abort/offline errors silently
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  useEffect(() => {
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) {
      setCounts({
        students: target.students,
        teachers: target.teachers,
        resultsRate: target.resultsRate,
        attendanceRate: target.attendanceRate,
        passIndex: target.passIndex,
        termCoverage: target.termCoverage,
      });
      return;
    }

    let rafId = 0;
    const duration = 1400;
    const start = performance.now();

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setCounts({
        students: Math.round(target.students * eased),
        teachers: Math.round(target.teachers * eased),
        resultsRate: Number((target.resultsRate * eased).toFixed(1)),
        attendanceRate: Math.round(target.attendanceRate * eased),
        passIndex: Math.round(target.passIndex * eased),
        termCoverage: Math.round(target.termCoverage * eased),
      });
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target]);

  const barColors = ['#1E90FF', '#C0143C', '#1E90FF', '#38BDF8', '#C0143C', '#1E90FF'];
  const barDurs = ['2.6s', '3.1s', '2.4s', '2.9s', '2.7s', '3.2s'];
  const barDelays = ['0s', '-0.6s', '-1.1s', '-0.3s', '-1.4s', '-0.8s'];
  const passRingOffset = Math.round(138 * (1 - Math.max(0, Math.min(100, target.passIndex)) / 100));
  const coverageRingOffset = Math.round(
    138 * (1 - Math.max(0, Math.min(100, target.termCoverage)) / 100)
  );
  const trendGraph = buildTrendPolylinePath(target.examTrend);
  const deltaPrefix = target.examTrendDelta > 0 ? '+' : '';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none opacity-[0.21]"
    >
      {/* Subtle architectural data grid */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(30,144,255,0.16) 1px, transparent 1px), linear-gradient(to bottom, rgba(30,144,255,0.12) 1px, transparent 1px)',
          backgroundSize: '46px 46px',
        }}
      />

      {/* Ambient corner neon glows */}
      <div className="absolute -top-28 -left-24 h-80 w-80 rounded-full bg-[#1E90FF]/25 blur-3xl" />
      <div className="absolute -bottom-28 -right-24 h-80 w-80 rounded-full bg-[#C0143C]/25 blur-3xl" />

      {/* Drifting data particles */}
      {[
        { top: '14%', left: '16%', color: '#1E90FF', dur: '6.8s', delay: '0s', size: 6 },
        { top: '28%', left: '84%', color: '#C0143C', dur: '7.4s', delay: '-1.5s', size: 7 },
        { top: '72%', left: '12%', color: '#38BDF8', dur: '8.2s', delay: '-2.2s', size: 5 },
        { top: '82%', left: '82%', color: '#1E90FF', dur: '6.5s', delay: '-0.8s', size: 6 },
        { top: '48%', left: '8%', color: '#C0143C', dur: '7.9s', delay: '-3.1s', size: 5 },
        { top: '52%', left: '91%', color: '#38BDF8', dur: '8.6s', delay: '-1.9s', size: 5 },
      ].map((p, idx) => (
        <span
          key={idx}
          className="robema-particle absolute rounded-full"
          style={
            {
              top: p.top,
              left: p.left,
              width: p.size,
              height: p.size,
              backgroundColor: p.color,
              boxShadow: `0 0 10px ${p.color}`,
              '--p-dur': p.dur,
              '--p-delay': p.delay,
            } as React.CSSProperties
          }
        />
      ))}

      {/* LEFT FLOATING ANALYTICS PANEL */}
      <div className="hidden md:flex flex-col gap-4 absolute left-4 lg:left-10 top-1/2 -translate-y-1/2 w-56 lg:w-64 robema-drift-slow">
        {/* Students & Teachers Stat Cards */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-[#1E90FF]/45 bg-[#081529]/80 p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
              {lang === 'sw' ? 'Wanafunzi' : 'Students'}
            </div>
            <div className="mt-1 font-mono text-lg font-extrabold text-white tabular-nums">
              {counts.students.toLocaleString()}
            </div>
          </div>
          <div className="rounded-xl border border-[#C0143C]/45 bg-[#081529]/80 p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">
              {lang === 'sw' ? 'Walimu' : 'Teachers'}
            </div>
            <div className="mt-1 font-mono text-lg font-extrabold text-white tabular-nums">
              {counts.teachers.toLocaleString()}
            </div>
          </div>
        </div>

        {/* Animated Bar Chart from real class performance */}
        <div className="rounded-xl border border-[#1E90FF]/40 bg-[#081529]/80 p-3.5">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-sky-200 mb-3">
            <span>{lang === 'sw' ? 'Matokeo Madarasa' : 'Class Output'}</span>
            <span className="font-mono text-[#1E90FF]">LIVE</span>
          </div>
          <div className="flex items-end justify-between gap-2 h-24 px-1">
            {target.classOutput.map((bar, i) => {
              const color = barColors[i % barColors.length];
              const heightPct = bar.pct > 0 ? Math.max(14, bar.pct) : 10;
              return (
                <div
                  key={bar.label || i}
                  className="robema-dash-bar flex-1 rounded-t-sm"
                  style={
                    {
                      height: `${heightPct}%`,
                      background: `linear-gradient(180deg, ${color}, rgba(14, 30, 56, 0.35))`,
                      '--bar-dur': barDurs[i % barDurs.length],
                      '--bar-delay': barDelays[i % barDelays.length],
                    } as React.CSSProperties
                  }
                />
              );
            })}
          </div>
        </div>

        {/* Circular Progress Ring - Pass Index */}
        <div className="rounded-xl border border-[#1E90FF]/35 bg-[#081529]/80 p-3 flex items-center gap-3">
          <svg viewBox="0 0 56 56" className="h-12 w-12 shrink-0 -rotate-90" fill="none">
            <circle cx="28" cy="28" r="22" stroke="rgba(255,255,255,0.16)" strokeWidth="4" />
            <circle
              cx="28"
              cy="28"
              r="22"
              stroke="#1E90FF"
              strokeWidth="4"
              strokeLinecap="round"
              className="robema-dash-ring"
              style={{ '--ring-target': String(passRingOffset) } as React.CSSProperties}
            />
          </svg>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-200">
              {lang === 'sw' ? 'Kiwango cha Ufaulu' : 'Pass Index'}
            </div>
            <div className="font-mono text-base font-bold text-white tabular-nums">
              {counts.passIndex}%
            </div>
          </div>
        </div>
      </div>

      {/* RIGHT FLOATING ANALYTICS PANEL */}
      <div className="hidden md:flex flex-col gap-4 absolute right-4 lg:right-10 top-1/2 -translate-y-1/2 w-56 lg:w-64 robema-drift-alt">
        {/* Results & Attendance Stat Cards */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-xl border border-[#1E90FF]/45 bg-[#081529]/80 p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-sky-300">
              {lang === 'sw' ? 'Matokeo' : 'Results'}
            </div>
            <div className="mt-1 font-mono text-lg font-extrabold text-white tabular-nums">
              {counts.resultsRate}%
            </div>
          </div>
          <div className="rounded-xl border border-[#C0143C]/45 bg-[#081529]/80 p-3">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-rose-300">
              {lang === 'sw' ? 'Ushiriki' : 'Attendance'}
            </div>
            <div className="mt-1 font-mono text-lg font-extrabold text-white tabular-nums">
              {counts.attendanceRate}%
            </div>
          </div>
        </div>

        {/* Live Line Graph from real Exam Trend */}
        <div className="rounded-xl border border-[#C0143C]/40 bg-[#081529]/80 p-3.5">
          <div className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-rose-200 mb-2">
            <span>{lang === 'sw' ? 'Mwenendo Mitihani' : 'Exam Trend'}</span>
            <span className="font-mono text-[#38BDF8]">
              {`${deltaPrefix}${target.examTrendDelta}%`}
            </span>
          </div>
          <svg viewBox="0 0 210 76" className="w-full h-20" fill="none">
            <path
              d={trendGraph.path}
              stroke="rgba(30,144,255,0.22)"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              d={trendGraph.path}
              stroke="url(#robemaLineGrad)"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="robema-dash-line"
            />
            <defs>
              <linearGradient id="robemaLineGrad" x1="8" y1="62" x2="198" y2="12" gradientUnits="userSpaceOnUse">
                <stop offset="0%" stopColor="#C0143C" />
                <stop offset="100%" stopColor="#1E90FF" />
              </linearGradient>
            </defs>
            <circle cx={trendGraph.endX} cy={trendGraph.endY} r="4" fill="#1E90FF" />
          </svg>
        </div>

        {/* Circular Progress Ring 2 - Term Coverage */}
        <div className="rounded-xl border border-[#C0143C]/35 bg-[#081529]/80 p-3 flex items-center gap-3">
          <svg viewBox="0 0 56 56" className="h-12 w-12 shrink-0 -rotate-90" fill="none">
            <circle cx="28" cy="28" r="22" stroke="rgba(255,255,255,0.16)" strokeWidth="4" />
            <circle
              cx="28"
              cy="28"
              r="22"
              stroke="#C0143C"
              strokeWidth="4"
              strokeLinecap="round"
              className="robema-dash-ring"
              style={{ '--ring-target': String(coverageRingOffset) } as React.CSSProperties}
            />
          </svg>
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-rose-200">
              {lang === 'sw' ? 'Madarasa Yaliyopimwa' : 'Term Coverage'}
            </div>
            <div className="font-mono text-base font-bold text-white tabular-nums">
              {counts.termCoverage}%
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export const LoginScreen: React.FC<LoginScreenProps> = ({
  needsSetup,
  onNeedsSetupChange,
  lang,
  onChangeLang,
  systemName,
  systemLogo,
  logoHash,
  sessionNotice,
  onAuthenticated,
  onOpenParentPortal,
  onBackToWebsite,
}) => {
  const t = TRANSLATIONS[lang];
  const activeBrandName = (systemName || '').trim() || t.brand;
  const [pwaToast, setPwaToast] = useState<string | null>(null);
  usePWAInstall({
    onInstalled: (msg) => setPwaToast(msg),
  });
  const [username, setUsername] = useState(() => getRememberedEmail());
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(() => isRememberEnabled());
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const editedUsernameRef = useRef(false);
  const editedPasswordRef = useRef(false);
  const prefilledPasswordRef = useRef(false);

  useEffect(() => {
    if (!rememberMe) return;
    let cancelled = false;
    void loadRememberedCredentials().then((creds) => {
      if (cancelled || !creds) return;
      if (creds.username && !editedUsernameRef.current) {
        setUsername((prev) => prev || creds.username);
      }
      if (creds.password && !editedPasswordRef.current) {
        setPassword((prev) => {
          if (prev) return prev;
          prefilledPasswordRef.current = true;
          return creds.password;
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [rememberMe]);

  useEffect(() => {
    if (!pwaToast) return;
    const timer = setTimeout(() => setPwaToast(null), 4000);
    return () => clearTimeout(timer);
  }, [pwaToast]);

  useEffect(() => {
    if (sessionNotice) {
      setError(sessionNotice);
    }
  }, [sessionNotice]);

  const tryBrowserCredentialStore = async (id: string, pass: string, name?: string) => {
    try {
      const nav = navigator as Navigator & {
        credentials?: {
          store?: (cred: unknown) => Promise<unknown>;
        };
      };
      const PassCredCtor = (
        window as unknown as {
          PasswordCredential?: new (data: {
            id: string;
            password: string;
            name?: string;
          }) => unknown;
        }
      ).PasswordCredential;
      if (PassCredCtor && nav.credentials?.store) {
        await nav.credentials.store(new PassCredCtor({ id, password: pass, name: name || id }));
      }
    } catch {
      // Ignore if PasswordCredential API is unsupported
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanUser = needsSetup
      ? normalizeEmailInput(username)
      : normalizeLoginIdentifier(username);
    const effectivePassword = needsSetup ? password.trim() : password;

    if (!cleanUser) {
      setError(
        lang === 'sw'
          ? 'Tafadhali weka barua pepe au jina la mtumiaji.'
          : 'Please enter your email or username.'
      );
      return;
    }
    if (needsSetup && !isValidEmail(cleanUser)) {
      setError(
        lang === 'sw'
          ? 'Weka barua pepe sahihi (mfano: gmkolokoti2016@gmail.com).'
          : 'Please enter a valid email address (e.g. gmkolokoti2016@gmail.com).'
      );
      return;
    }
    if (!effectivePassword) {
      setError(lang === 'sw' ? 'Tafadhali weka nenosiri.' : 'Please enter your password.');
      return;
    }
    if (needsSetup && !isValidCapitalStartPassword(effectivePassword)) {
      setError(
        lang === 'sw'
          ? 'Nenosiri lazima lianze na herufi kubwa (A–Z) na liwe na herufi angalau 6.'
          : 'Password must start with a capital letter (A–Z) and be at least 6 characters.'
      );
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = needsSetup ? '/api/auth/setup' : '/api/auth/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'XMLHttpRequest',
        },
        body: JSON.stringify({
          username: cleanUser,
          password: effectivePassword,
          remember: rememberMe,
        }),
      });

      const contentType = res.headers.get('content-type') || '';
      const isJson = contentType.toLowerCase().includes('application/json');
      const data = (isJson ? await res.json().catch(() => ({})) : {}) as {
        token?: string;
        user?: AuthUser;
        error?: string;
        code?: string;
        needsSetup?: boolean;
      };

      if (!isJson) {
        const isHtml = contentType.toLowerCase().includes('text/html');
        const diag = `HTTP ${res.status}${isHtml ? ' HTML' : ''}`;
        setError(
          lang === 'sw'
            ? `Seva ya mfumo (API) haijapatikana (${diag}). Hakikisha Vercel imeunganisha api/index.mjs na Environment Variables (ADMIN_USERNAME na ADMIN_PASSWORD).`
            : `Backend API is not reachable (${diag}). Ensure Vercel deploys api/index.mjs and Environment Variables (ADMIN_USERNAME and ADMIN_PASSWORD) are configured.`
        );
        return;
      }

      if (!res.ok || !data.token || !data.user) {
        if (res.status === 400 && data.needsSetup === true) {
          onNeedsSetupChange?.(true);
          setError(
            lang === 'sw'
              ? 'Seva hii haijapata usajili wa kwanza bado. Kamilisha usajili wa Admin Mkuu hapa chini.'
              : 'First-time setup is required on this server. Complete Admin setup below.'
          );
          return;
        }
        if (needsSetup && res.status === 409) {
          onNeedsSetupChange?.(false);
          setError(
            data.error ||
              (lang === 'sw'
                ? 'Akaunti ya Admin Mkuu tayari ipo. Tafadhali ingia.'
                : 'Admin account already exists. Please sign in.')
          );
          return;
        }
        if (res.status === 403 && data.code === 'USER_DISABLED') {
          setError(
            `__USER_DISABLED__:${
              lang === 'sw'
                ? 'AKAUNTI YAKO IMESIMAMISHWA KWA MUDA, TAFADHALI WASILIANA NA ADMIN - 0676625503'
                : 'YOUR ACCOUNT HAS BEEN TEMPORARILY SUSPENDED, PLEASE CONTACT ADMIN - 0676625503'
            }`
          );
          return;
        }
        if (res.status === 403 && data.code === 'SCHOOL_SUSPENDED') {
          setError(`__SUSPENDED__:${data.error || t.suspendedNotice.subtitle}`);
          return;
        }
        if (res.status === 401) {
          if (prefilledPasswordRef.current) {
            prefilledPasswordRef.current = false;
            editedPasswordRef.current = true;
            setPassword('');
            void clearRememberedPasswordOnly();
            setError(
              lang === 'sw'
                ? 'Nenosiri lililokuwa limehifadhiwa zamani halikulingana na mfumo. Andika nenosiri sahihi sasa.'
                : 'Your previously saved password did not match. Please enter your current password.'
            );
            return;
          }
        }
        setError(
          data.error ||
            (lang === 'sw'
              ? 'Jina la mtumiaji au nenosiri si sahihi.'
              : 'Invalid username or password.')
        );
        return;
      }

      const savedEmail = data.user.username || cleanUser;
      if (!data.user.mustChangePassword) {
        await saveRememberedCredentials(savedEmail, effectivePassword, rememberMe);
        if (rememberMe) {
          void tryBrowserCredentialStore(savedEmail, effectivePassword, data.user.fullName);
        }
      }
      onAuthenticated(data.token, data.user, effectivePassword);
    } catch {
      setError(
        lang === 'sw'
          ? 'Hitilafu ya mtandao. Hakikisha seva inafanya kazi.'
          : 'Network error. Please make sure the server is running.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const brandLetters = activeBrandName.split('');
  const noticeIsSuspended = Boolean(
    sessionNotice &&
      /SCHOOL_SUSPENDED|suspended|imesimamishwa|umesimamishwa/i.test(sessionNotice)
  );
  const noticeIsUserDisabled = Boolean(
    sessionNotice && /AKAUNTI YAKO IMESIMAMISHWA KWA MUDA/i.test(sessionNotice)
  );
  const errorIsUserDisabled = Boolean(error && error.startsWith('__USER_DISABLED__:'));
  const errorIsSuspended = Boolean(
    error &&
      (error.startsWith('__USER_DISABLED__:') ||
        error.startsWith('__SUSPENDED__:') ||
        /SCHOOL_SUSPENDED|suspended|imesimamishwa|umesimamishwa/i.test(error))
  );
  const visibleErrorText = error?.startsWith('__USER_DISABLED__:')
    ? error.slice('__USER_DISABLED__:'.length)
    : error?.startsWith('__SUSPENDED__:')
      ? error.slice('__SUSPENDED__:'.length)
      : error;

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#050C18] text-white flex flex-col items-center justify-center px-3.5 py-8 sm:p-6">
      {/* Side/Background Semi-Transparent Animated Dashboard Telemetry */}
      <BackgroundDashboardTelemetry lang={lang} />

      {/* Main Centered Glassmorphism Card with Double Neon Borders + Traveling Conic Beam */}
      <main className="relative z-10 w-full max-w-[454px] robema-login-card-enter">
        {/* Outer Neon Border Shell (#1E90FF + Traveling Conic Beam) */}
        <div className="relative rounded-[24px] p-[2px] overflow-hidden bg-[#1E90FF]/70 shadow-[0_0_32px_rgba(30,144,255,0.28),0_24px_60px_rgba(0,0,0,0.72)]">
          {/* Animated traveling conic-gradient edge highlight */}
          <div
            aria-hidden="true"
            className="robema-neon-orbit pointer-events-none absolute top-1/2 left-1/2 w-[220%] h-[220%]"
            style={{
              background:
                'conic-gradient(from 0deg, transparent 0deg 235deg, rgba(30,144,255,0.95) 275deg, rgba(255,255,255,0.92) 300deg, rgba(192,20,60,0.98) 330deg, transparent 360deg)',
            }}
          />

          {/* Middle Dark Navy Gap + Inner Crimson #C0143C Border */}
          <div className="relative rounded-[22px] bg-[#071224] p-[3px]">
            <div className="relative rounded-[19px] border-[1.5px] border-[#C0143C]/90 bg-gradient-to-b from-[#0D1E38]/95 via-[#09162B]/96 to-[#071223]/98 backdrop-blur-xl overflow-hidden">
              {/* Subtle Dark-Navy Schoolchildren Studying Silhouette Scene Inside Card */}
              <svg
                aria-hidden="true"
                viewBox="0 0 440 360"
                preserveAspectRatio="xMidYMid slice"
                className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.16] mix-blend-screen"
                fill="none"
              >
                <defs>
                  <radialGradient id="robemaDeskGlow" cx="50%" cy="46%" r="55%">
                    <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.45" />
                    <stop offset="100%" stopColor="#071223" stopOpacity="0" />
                  </radialGradient>
                </defs>
                <rect width="440" height="360" fill="url(#robemaDeskGlow)" />
                {/* Left student studying silhouette */}
                <circle cx="132" cy="146" r="32" fill="#94A3B8" />
                <path
                  d="M72 252c6-42 30-66 62-66 31 0 54 24 58 66H72Z"
                  fill="#64748B"
                />
                <path
                  d="M84 236h104l16 32H74l10-32Z"
                  fill="#CBD5E1"
                  opacity="0.7"
                />
                {/* Right student studying silhouette */}
                <circle cx="312" cy="152" r="30" fill="#94A3B8" />
                <path
                  d="M254 256c6-40 28-64 58-64 30 0 52 24 56 64H254Z"
                  fill="#64748B"
                />
                <path
                  d="M244 240h106l12 30H234l10-30Z"
                  fill="#CBD5E1"
                  opacity="0.7"
                />
                {/* Notebooks & pencils */}
                <path d="M188 244l32-24m64 26-26-28" stroke="#E2E8F0" strokeWidth="3" strokeLinecap="round" />
              </svg>

              {/* Soft ambient crimson/blue depth washes inside card */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_15%_12%,rgba(30,144,255,0.14),transparent_42%),radial-gradient(circle_at_88%_88%,rgba(192,20,60,0.15),transparent_46%)]"
              />

              <div className="relative z-10 px-5 sm:px-7 pt-5 pb-6">
                {/* Top row: optional Back to Website + SW / EN Toggle */}
                <div className="flex items-center justify-between gap-3 mb-4">
                  {onBackToWebsite ? (
                    <button
                      type="button"
                      onClick={onBackToWebsite}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-300 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                      <span>{lang === 'sw' ? 'Rudi Tovutini' : 'Back to Home'}</span>
                    </button>
                  ) : (
                    <span />
                  )}
                  <div
                    className="inline-flex items-center rounded-xl border border-white/10 bg-[#2C3A4E]/75 p-1 text-xs font-bold backdrop-blur-md"
                    role="group"
                    aria-label={lang === 'sw' ? 'Chagua lugha' : 'Language selector'}
                  >
                    <button
                      type="button"
                      onClick={() => onChangeLang('sw')}
                      aria-pressed={lang === 'sw'}
                      className={`min-w-[44px] py-1.5 px-3 rounded-lg transition-all duration-150 cursor-pointer ${
                        lang === 'sw'
                          ? 'bg-[#C0143C] text-white shadow-[0_2px_10px_rgba(192,20,60,0.5)]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      SW
                    </button>
                    <button
                      type="button"
                      onClick={() => onChangeLang('en')}
                      aria-pressed={lang === 'en'}
                      className={`min-w-[44px] py-1.5 px-3 rounded-lg transition-all duration-150 cursor-pointer ${
                        lang === 'en'
                          ? 'bg-[#C0143C] text-white shadow-[0_2px_10px_rgba(192,20,60,0.5)]'
                          : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      EN
                    </button>
                  </div>
                </div>

                {/* Header Row: Animated Shield Logo + ROBEMA MFUMO Title + Waving Tanzania Flag */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <AnimatedShieldLogo systemLogo={systemLogo} alt={activeBrandName} />

                    <div className="min-w-0">
                      <h1 className="robema-title-wrap font-display text-[1.28rem] sm:text-[1.48rem] font-extrabold tracking-tight leading-tight whitespace-nowrap">
                        {brandLetters.map((char, idx) =>
                          char === ' ' ? (
                            <span key={idx} className="inline-block w-[0.28em]">
                              {' '}
                            </span>
                          ) : (
                            <span
                              key={idx}
                              className="robema-title-letter"
                              style={{ '--letter-delay': `${idx * 45}ms` } as React.CSSProperties}
                            >
                              {char}
                            </span>
                          )
                        )}
                      </h1>
                      <p className="mt-1 text-xs sm:text-[13px] font-semibold tracking-[0.06em] uppercase text-[#5483D6]">
                        MFUMO WA MATOKEO
                      </p>
                    </div>
                  </div>

                  <WavingTanzaniaFlag />
                </div>

                {(sessionNotice || errorIsSuspended) && (
                  <div
                    role="alert"
                    className={`mt-5 rounded-2xl border px-3.5 py-3 text-xs space-y-1 ${
                      noticeIsSuspended || errorIsSuspended
                        ? 'border-rose-400/80 bg-rose-950/75 text-rose-100 shadow-[0_0_24px_-6px_rgba(244,63,94,0.6)]'
                        : 'border-amber-400/60 bg-amber-950/55 text-amber-100'
                    }`}
                  >
                    {noticeIsSuspended || errorIsSuspended ? (
                      <div className="flex items-start gap-2.5">
                        <Lock className="h-4 w-4 text-rose-300 shrink-0 mt-0.5" aria-hidden="true" />
                        <div className="space-y-1">
                          {!(errorIsUserDisabled || noticeIsUserDisabled) && (
                            <div className="font-extrabold uppercase tracking-wide text-rose-200">
                              {t.suspendedNotice.title}
                            </div>
                          )}
                          <p
                            className={`leading-relaxed ${
                              errorIsUserDisabled || noticeIsUserDisabled
                                ? 'font-bold text-rose-100'
                                : 'text-rose-100/95'
                            }`}
                          >
                            {visibleErrorText || sessionNotice || t.suspendedNotice.subtitle}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start gap-2.5">
                        <AlertCircle className="h-4 w-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{sessionNotice}</span>
                      </div>
                    )}
                  </div>
                )}

                {/* Login Form */}
                <form onSubmit={handleSubmit} autoComplete="on" className="mt-7 space-y-5" noValidate>
                  {needsSetup && (
                    <p className="text-xs text-sky-100 leading-relaxed bg-[#0E2240]/80 border border-[#1E90FF]/40 rounded-xl px-3.5 py-2.5">
                      {t.firstRunNote}
                    </p>
                  )}

                  {/* Email / Username Field */}
                  <div>
                    <label
                      htmlFor="admin-username"
                      className="block text-[15px] font-medium text-white mb-2"
                    >
                      {lang === 'sw' ? 'Barua Pepe / Username' : 'Email / Username'}
                    </label>
                    <div className="robema-neon-input relative rounded-2xl border-[1.5px] border-[#1E90FF] bg-[#0B182E]/85 p-[2px]">
                      <User
                        aria-hidden="true"
                        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#1E90FF]"
                      />
                      <input
                        id="admin-username"
                        name="username"
                        type="text"
                        inputMode="email"
                        autoComplete="username"
                        autoCapitalize="none"
                        autoCorrect="off"
                        spellCheck={false}
                        value={username}
                        onChange={(e) => {
                          editedUsernameRef.current = true;
                          if (error) setError(null);
                          setUsername(e.target.value);
                        }}
                        placeholder={
                          lang === 'sw'
                            ? 'Mfano: gmkolokoti2016@gmail.com au gmkolokoti2016'
                            : 'e.g. gmkolokoti2016@gmail.com or gmkolokoti2016'
                        }
                        className="h-11 w-full rounded-[13px] bg-transparent pl-11 pr-10 text-sm text-white placeholder:text-slate-400/70 focus:outline-none"
                      />
                      {username && (
                        <button
                          type="button"
                          onClick={() => {
                            editedUsernameRef.current = true;
                            setUsername('');
                            if (error) setError(null);
                          }}
                          aria-label={lang === 'sw' ? 'Futa jina' : 'Clear username'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <X className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Password Field */}
                  <div>
                    <label
                      htmlFor="admin-password"
                      className="block text-[15px] font-medium text-white mb-2"
                    >
                      {t.passwordLabel}
                    </label>
                    <div className="robema-neon-input relative rounded-2xl border-[1.5px] border-[#1E90FF] bg-[#0B182E]/85 p-[2px]">
                      <Lock
                        aria-hidden="true"
                        className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-[#C0143C]"
                      />
                      <input
                        id="admin-password"
                        name="password"
                        type={showPassword ? 'text' : 'password'}
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => {
                          editedPasswordRef.current = true;
                          prefilledPasswordRef.current = false;
                          if (error) setError(null);
                          setPassword(e.target.value);
                        }}
                        placeholder={lang === 'sw' ? 'Weka nenosiri lako' : 'Enter your password'}
                        className="h-11 w-full rounded-[13px] bg-transparent pl-11 pr-12 text-sm text-white placeholder:text-slate-400/70 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((v) => !v)}
                        aria-label={showPassword ? t.hidePassword : t.showPassword}
                        aria-pressed={showPassword}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 h-9 w-9 inline-flex items-center justify-center rounded-lg text-[#C0143C] hover:text-rose-400 hover:bg-white/5 transition-colors cursor-pointer"
                      >
                        {showPassword ? (
                          <EyeOff className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Eye className="h-4 w-4" aria-hidden="true" />
                        )}
                      </button>
                    </div>
                    {needsSetup && (
                      <p className="mt-1.5 text-[11px] text-slate-300/80">
                        {lang === 'sw'
                          ? 'Nenosiri lazima lianze na herufi kubwa (mfano: Admin@2026) na liwe na herufi ≥ 6.'
                          : 'Password must start with a capital letter (e.g. Admin@2026) and be ≥ 6 characters.'}
                      </p>
                    )}
                  </div>

                  {/* REMEMBER Checkbox */}
                  <div className="flex items-center justify-between px-0.5">
                    <label
                      htmlFor="login-remember-me"
                      className="inline-flex items-center gap-2.5 cursor-pointer select-none group"
                    >
                      <span className="relative flex h-4.5 w-4.5 items-center justify-center">
                        <input
                          id="login-remember-me"
                          type="checkbox"
                          checked={rememberMe}
                          onChange={(e) => {
                            const next = e.target.checked;
                            setRememberMe(next);
                            if (!next) {
                              void clearRememberedCredentials();
                            } else {
                              void saveRememberedCredentials(username, password, true);
                            }
                          }}
                          className="peer sr-only"
                        />
                        <span className="h-4.5 w-4.5 rounded-md border border-[#1E90FF]/70 bg-[#0B182E]/90 transition-all peer-checked:border-[#1E90FF] peer-checked:bg-[#1E90FF] peer-focus-visible:ring-2 peer-focus-visible:ring-[#38BDF8] flex items-center justify-center">
                          {rememberMe && (
                            <Check className="h-3 w-3 text-white stroke-[3]" aria-hidden="true" />
                          )}
                        </span>
                      </span>
                      <span className="text-xs font-semibold tracking-wide text-sky-100 group-hover:text-white transition-colors">
                        {lang === 'sw' ? 'REMEMBER (Nikumbuke)' : 'REMEMBER'}
                      </span>
                    </label>
                  </div>

                  {error && !errorIsSuspended && (
                    <div
                      role="alert"
                      className="rounded-xl border border-[#C0143C]/70 bg-[#C0143C]/15 px-3.5 py-2.5 text-xs font-medium text-rose-100"
                    >
                      <div className="flex items-start gap-2.5">
                        <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-rose-400" aria-hidden="true" />
                        <span>{visibleErrorText}</span>
                      </div>
                    </div>
                  )}

                  {/* Submit Pill Button with Outer Blue Neon Ring & Hover Shine Sweep */}
                  <div className="pt-1">
                    <div className="rounded-full p-[2px] border-[1.5px] border-[#1E90FF] shadow-[0_0_20px_rgba(30,144,255,0.28)]">
                      <button
                        type="submit"
                        disabled={submitting}
                        className="robema-btn-shine group h-12 w-full rounded-full bg-gradient-to-r from-[#C0143C] via-[#CC1741] to-[#B51238] hover:brightness-110 active:scale-[0.985] text-white font-semibold text-base shadow-[0_8px_22px_rgba(192,20,60,0.45)] transition-all duration-150 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                      >
                        {submitting && (
                          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                        )}
                        <span>{t.signIn}</span>
                        {!submitting && (
                          <ArrowRight
                            className="h-4 w-4 transition-transform duration-150 group-hover:translate-x-1"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    </div>
                  </div>
                </form>

                {/* Parent Results & QR Report Verification illustrated card */}
                {onOpenParentPortal && (
                  <button
                    type="button"
                    onClick={onOpenParentPortal}
                    className="group relative mt-4 w-full overflow-hidden rounded-2xl border border-[#38BDF8]/40 bg-[#081224] text-left shadow-[0_8px_24px_rgba(0,0,0,0.45)] transition-all duration-200 hover:border-emerald-400/70 hover:shadow-[0_0_24px_rgba(16,185,129,0.28)] active:scale-[0.99] cursor-pointer"
                  >
                    <div className="relative h-[116px] sm:h-[124px] w-full overflow-hidden">
                      <img
                        src="/assets/aistudio/image_8061ef08.png"
                        alt={
                          lang === 'sw'
                            ? 'Mzazi na mwanafunzi wakiona matokeo kwenye simu'
                            : 'Parent and student checking verified results on phone'
                        }
                        className="absolute inset-0 h-full w-full object-cover object-[78%_28%] scale-[1.06] transition-transform duration-300 group-hover:scale-[1.1]"
                      />
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-r from-[#071122] via-[#071122]/85 via-48% to-transparent"
                      />
                      <div className="relative z-10 flex h-full flex-col justify-center px-4 py-3 max-w-[66%]">
                        <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                          <span>{lang === 'sw' ? 'Kwa Wazazi' : 'For Parents'}</span>
                        </div>
                        <div className="mt-1 font-display text-sm sm:text-[15px] font-extrabold leading-snug text-white">
                          {lang === 'sw' ? 'Ukurasa wa Mzazi' : 'Parent Portal'}
                        </div>
                        <div className="mt-0.5 text-[11px] leading-tight text-sky-100/85">
                          {lang === 'sw'
                            ? 'Matokeo & Hakiki Ripoti (QR)'
                            : 'Results & Verify Report (QR)'}
                        </div>
                        <div className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-emerald-300 group-hover:text-emerald-200">
                          <span>{lang === 'sw' ? 'Fungua Sasa' : 'Open Now'}</span>
                          <ArrowRight
                            className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-1"
                            aria-hidden="true"
                          />
                        </div>
                      </div>
                    </div>
                  </button>
                )}

                {/* Download App & Footer Section */}
                <div className="mt-4 space-y-3">
                  {/* Platform-aware Download App section */}
                  <PWALoginDownloadSection
                    lang={lang}
                    systemName={activeBrandName}
                    systemLogo={systemLogo}
                    logoHash={logoHash}
                  />

                  {/* Subtle Footer */}
                  <div className="pt-3 border-t border-white/10 flex items-center justify-center gap-2 text-xs text-slate-400/80">
                    <span className="font-semibold text-slate-400">{activeBrandName}</span>
                    <span aria-hidden="true">·</span>
                    <span>{t.brandSub}</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <PWAInstallBanner
        lang={lang}
        systemName={activeBrandName}
        systemLogo={systemLogo}
        logoHash={logoHash}
      />

      {pwaToast && (
        <div
          role="status"
          className="fixed bottom-5 right-5 z-50 flex items-center gap-3 rounded-lg border border-emerald-400/40 bg-[#0A1830]/95 px-4 py-3 shadow-lg text-sm font-medium text-white backdrop-blur-md"
        >
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>{pwaToast}</span>
          <button
            type="button"
            onClick={() => setPwaToast(null)}
            className="text-slate-400 hover:text-white cursor-pointer"
            aria-label={t.common.closeMenu}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}
    </div>
  );
};
