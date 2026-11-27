import { useEffect, useRef } from 'react';
import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Box,
  Compass,
  Cpu,
  Terminal,
} from 'lucide-react';

interface EntryOverviewViewProps {
  onEnterDashboard: () => void;
}

const SPEC_ROWS: { label: string; value: string; accent?: boolean }[] = [
  { label: 'COMPUTATION TOLERANCE', value: '0.0001 mm / 0.001°' },
  { label: 'SUPPORTED POLYHEDRA', value: 'Prisms, Pyramids, Cubes, Octahedra' },
  { label: 'SOLIDS OF REVOLUTION', value: 'Cylinders, Cones, Spheres, Toroids' },
  { label: 'CUTTING PLANE SOLVERS', value: 'AIP, AVP, Profile Section' },
  { label: 'LOCUS & TRUE LENGTH', value: 'Bi-rotational & Trapezoid', accent: true },
  { label: 'EXPORT CODECS', value: 'DXF (R12/2018), SVG, PDF, STEP' },
  { label: 'GRAPHICS RENDERING', value: 'WebGL Canvas + SVG Vector' },
];

export function EntryOverviewView({ onEnterDashboard }: EntryOverviewViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const heroSectionRef = useRef<HTMLElement>(null);
  const capSectionRef = useRef<HTMLElement>(null);

  // Scoped pointer-tracked blueprint spotlight (zero React re-renders)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let targetX = window.innerWidth / 2;
    let targetY = window.innerHeight * 0.4;
    let currentX = targetX;
    let currentY = targetY;
    let rafId: number | null = null;

    const applyCoords = (x: number, y: number) => {
      el.style.setProperty('--mouse-x', `${x.toFixed(1)}px`);
      el.style.setProperty('--mouse-y', `${y.toFixed(1)}px`);
      for (const sec of [heroSectionRef.current, capSectionRef.current]) {
        if (!sec) continue;
        const rect = sec.getBoundingClientRect();
        sec.style.setProperty('--section-mouse-x', `${(x - rect.left).toFixed(1)}px`);
        sec.style.setProperty('--section-mouse-y', `${(y - rect.top).toFixed(1)}px`);
      }
    };

    applyCoords(currentX, currentY);

    if (prefersReducedMotion) {
      return;
    }

    const updateMouseCoordinates = () => {
      const ease = 0.18;
      currentX += (targetX - currentX) * ease;
      currentY += (targetY - currentY) * ease;

      applyCoords(currentX, currentY);

      if (Math.abs(targetX - currentX) > 0.1 || Math.abs(targetY - currentY) > 0.1) {
        rafId = window.requestAnimationFrame(updateMouseCoordinates);
      } else {
        rafId = null;
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      targetX = e.clientX;
      targetY = e.clientY;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(updateMouseCoordinates);
      }
    };

    const onScroll = () => {
      applyCoords(currentX, currentY);
    };

    const onResize = () => {
      targetX = window.innerWidth / 2;
      targetY = window.innerHeight * 0.4;
      if (rafId === null) {
        rafId = window.requestAnimationFrame(updateMouseCoordinates);
      }
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, []);

  return (
    <div ref={containerRef} className="relative flex flex-col w-full">
      {/* Scoped Dynamic Cursor Blueprint Spotlight Overlay (Entry Screen Only) */}
      <div
        aria-hidden="true"
        className="fixed inset-0 blueprint-spotlight-layer z-10 transition-opacity duration-300"
      />

      {/* Hero Section: High Impact Narrative + Single Primary CTA Button */}
      <section
        ref={heroSectionRef}
        className="section-hover-container relative w-full min-h-[calc(100vh-1rem)] flex items-center px-6 lg:px-12 overflow-hidden py-10 lg:py-14"
      >
        {/* Base Ambient Sketch Layer */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none select-none z-0 overflow-hidden"
        >
          <svg
            className="w-full h-full opacity-[0.22] stroke-primary"
            fill="none"
            preserveAspectRatio="xMidYMid slice"
            viewBox="0 0 1440 900"
          >
            <defs>
              <pattern
                height="120"
                id="blueprint-crosshairs"
                patternUnits="userSpaceOnUse"
                width="120"
              >
                <path
                  d="M60 55v10M55 60h10"
                  opacity="0.6"
                  stroke="#004ac6"
                  strokeWidth="0.75"
                />
                <circle
                  cx="60"
                  cy="60"
                  fill="none"
                  opacity="0.4"
                  r="2"
                  stroke="#006780"
                  strokeWidth="0.5"
                />
                <path
                  d="M10 10l3 3M110 10l-3 3M10 110l3-3M110 110l-3-3"
                  opacity="0.3"
                  stroke="#737686"
                  strokeWidth="0.5"
                />
              </pattern>
            </defs>
            <rect fill="url(#blueprint-crosshairs)" height="100%" width="100%" />

            <g
              className="sketch-interactive-group"
              stroke="#0053db"
              strokeWidth="0.9"
              transform="translate(1080, 140)"
            >
              <circle
                cx="140"
                cy="140"
                opacity="0.5"
                r="130"
                stroke="#006780"
                strokeDasharray="4 4"
                strokeWidth="0.7"
              />
              <circle cx="80" cy="140" fill="none" opacity="0.4" r="80" />
              <circle cx="200" cy="140" fill="none" opacity="0.4" r="80" />
              <path
                d="M 140,140 A 10,10 0 0,1 150,140 A 20,20 0 0,1 150,160 A 40,40 0 0,1 110,160 A 70,70 0 0,1 110,90 A 120,120 0 0,1 230,90 A 190,190 0 0,1 230,280"
                fill="none"
                opacity="0.45"
                stroke="#973400"
                strokeDasharray="3 2"
                strokeWidth="1.2"
              />
              <line
                opacity="0.6"
                stroke="#737686"
                strokeDasharray="8 3 2 3"
                strokeWidth="0.75"
                x1="10"
                x2="270"
                y1="140"
                y2="140"
              />
              <line
                opacity="0.6"
                stroke="#737686"
                strokeDasharray="8 3 2 3"
                strokeWidth="0.75"
                x1="140"
                x2="140"
                y1="10"
                y2="270"
              />
              <text
                fill="#004ac6"
                fontFamily="JetBrains Mono, monospace"
                fontSize="9"
                letterSpacing="1"
                opacity="0.7"
                x="150"
                y="30"
              >
                VESICA PISCIS / Φ RATIO
              </text>
            </g>

            <g
              className="sketch-interactive-group"
              opacity="0.85"
              stroke="#004ac6"
              strokeWidth="0.85"
              transform="translate(30, 80)"
            >
              <polygon
                fill="none"
                points="120,40 180,75 180,145 120,180 60,145 60,75"
                strokeWidth="1.2"
              />
              <polygon
                fill="none"
                opacity="0.6"
                points="120,70 160,93 160,140 120,163 80,140 80,93"
                strokeDasharray="3 3"
              />
              <line opacity="0.5" strokeDasharray="5 3" x1="120" x2="120" y1="40" y2="180" />
              <line opacity="0.5" strokeDasharray="5 3" x1="60" x2="180" y1="75" y2="145" />
              <line opacity="0.5" strokeDasharray="5 3" x1="60" x2="180" y1="145" y2="75" />
              <line
                opacity="0.6"
                stroke="#737686"
                strokeDasharray="2 2"
                x1="120"
                x2="230"
                y1="40"
                y2="40"
              />
              <line
                opacity="0.6"
                stroke="#737686"
                strokeDasharray="2 2"
                x1="180"
                x2="230"
                y1="75"
                y2="75"
              />
              <line stroke="#006780" strokeWidth="0.75" x1="220" x2="220" y1="35" y2="80" />
              <path
                d="M218 40 l4 -4 l4 4 M218 75 l4 4 l4 -4"
                stroke="#006780"
                strokeWidth="0.75"
              />
              <text
                fill="#006780"
                fontFamily="JetBrains Mono, monospace"
                fontSize="8"
                opacity="0.8"
                x="228"
                y="60"
              >
                s = 25.00mm
              </text>
              <path
                d="M 60,145 A 75,75 0 0,0 120,180"
                opacity="0.5"
                stroke="#973400"
                strokeDasharray="2 2"
                strokeWidth="0.75"
              />
              <text
                fill="#737686"
                fontFamily="JetBrains Mono, monospace"
                fontSize="8"
                opacity="0.7"
                x="40"
                y="200"
              >
                AUX PROJECTION: θ = 30°
              </text>
            </g>

            <g
              className="sketch-interactive-group"
              opacity="0.65"
              stroke="#004ac6"
              transform="translate(540, 20)"
            >
              <line strokeDasharray="3 4" strokeWidth="0.6" x1="0" x2="450" y1="450" y2="0" />
              <line strokeDasharray="3 4" strokeWidth="0.6" x1="0" x2="350" y1="350" y2="0" />
              <path
                d="M50 420 Q 250 380 400 120"
                fill="none"
                stroke="#006780"
                strokeDasharray="6 3"
                strokeWidth="1"
              />
              <text
                fill="#004ac6"
                fontFamily="JetBrains Mono, monospace"
                fontSize="8"
                opacity="0.6"
                x="260"
                y="280"
              >
                PARABOLIC LOCUS: y² = 4ax
              </text>
              <circle cx="250" cy="280" fill="none" r="3" stroke="#004ac6" strokeWidth="0.75" />
              <line stroke="#004ac6" strokeWidth="0.75" x1="240" x2="260" y1="280" y2="280" />
              <line stroke="#004ac6" strokeWidth="0.75" x1="250" x2="250" y1="270" y2="290" />
            </g>

            <g
              className="sketch-interactive-group"
              opacity="0.6"
              stroke="#737686"
              strokeWidth="0.7"
              transform="translate(850, 480)"
            >
              <line stroke="#004ac6" strokeWidth="1" x1="0" x2="220" y1="120" y2="0" />
              <line strokeDasharray="4 2" x1="0" x2="200" y1="120" y2="120" />
              <path d="M 60,120 A 60,60 0 0,0 52,91" fill="none" stroke="#973400" strokeWidth="1" />
              <text
                fill="#973400"
                fontFamily="JetBrains Mono, monospace"
                fontSize="9"
                fontWeight="bold"
                x="70"
                y="110"
              >
                α = 28°30&apos;
              </text>
              <line strokeDasharray="2 2" x1="220" x2="220" y1="0" y2="140" />
              <text
                fill="#737686"
                fontFamily="JetBrains Mono, monospace"
                fontSize="8"
                x="225"
                y="70"
              >
                TRUE LENGTH LOCUS [TL]
              </text>
            </g>
          </svg>
        </div>

        {/* Interactive Cursor-Revealed Illuminated Blueprint Overlay */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none select-none z-0 overflow-hidden blueprint-glow-revealer"
        >
          <svg
            className="w-full h-full stroke-primary"
            fill="none"
            preserveAspectRatio="xMidYMid slice"
            viewBox="0 0 1440 900"
          >
            <g stroke="#006780" strokeWidth="1.3" transform="translate(1080, 140)">
              <circle
                cx="140"
                cy="140"
                opacity="0.9"
                r="130"
                stroke="#006780"
                strokeDasharray="4 4"
                strokeWidth="1.2"
              />
              <circle cx="80" cy="140" fill="none" opacity="0.85" r="80" stroke="#2563eb" strokeWidth="1.2" />
              <circle cx="200" cy="140" fill="none" opacity="0.85" r="80" stroke="#2563eb" strokeWidth="1.2" />
              <path
                d="M 140,140 A 10,10 0 0,1 150,140 A 20,20 0 0,1 150,160 A 40,40 0 0,1 110,160 A 70,70 0 0,1 110,90 A 120,120 0 0,1 230,90 A 190,190 0 0,1 230,280"
                fill="none"
                opacity="0.95"
                stroke="#c04400"
                strokeDasharray="4 2"
                strokeWidth="1.8"
              />
              <line
                opacity="0.9"
                stroke="#004ac6"
                strokeDasharray="8 3 2 3"
                strokeWidth="1.2"
                x1="10"
                x2="270"
                y1="140"
                y2="140"
              />
              <line
                opacity="0.9"
                stroke="#004ac6"
                strokeDasharray="8 3 2 3"
                strokeWidth="1.2"
                x1="140"
                x2="140"
                y1="10"
                y2="270"
              />
              <text
                fill="#004ac6"
                fontFamily="JetBrains Mono, monospace"
                fontSize="10"
                fontWeight="600"
                letterSpacing="1"
                opacity="0.95"
                x="150"
                y="30"
              >
                VESICA PISCIS / Φ RATIO [1.6180339]
              </text>
              <circle cx="140" cy="140" fill="#006780" r="4" />
            </g>

            <g opacity="0.95" stroke="#2563eb" strokeWidth="1.4" transform="translate(30, 80)">
              <polygon
                fill="rgba(37,99,235,0.05)"
                points="120,40 180,75 180,145 120,180 60,145 60,75"
                strokeWidth="1.8"
              />
              <polygon
                fill="rgba(0,103,128,0.04)"
                opacity="0.85"
                points="120,70 160,93 160,140 120,163 80,140 80,93"
                stroke="#006780"
                strokeDasharray="4 3"
              />
              <line opacity="0.85" stroke="#004ac6" strokeDasharray="6 3" x1="120" x2="120" y1="40" y2="180" />
              <line opacity="0.85" stroke="#004ac6" strokeDasharray="6 3" x1="60" x2="180" y1="75" y2="145" />
              <line opacity="0.85" stroke="#004ac6" strokeDasharray="6 3" x1="60" x2="180" y1="145" y2="75" />
              <line opacity="0.8" stroke="#004ac6" strokeDasharray="2 2" x1="120" x2="230" y1="40" y2="40" />
              <line opacity="0.8" stroke="#004ac6" strokeDasharray="2 2" x1="180" x2="230" y1="75" y2="75" />
              <line stroke="#006780" strokeWidth="1.2" x1="220" x2="220" y1="35" y2="80" />
              <path d="M218 40 l4 -4 l4 4 M218 75 l4 4 l4 -4" stroke="#006780" strokeWidth="1.2" />
              <text
                fill="#006780"
                fontFamily="JetBrains Mono, monospace"
                fontSize="9"
                fontWeight="600"
                opacity="1"
                x="228"
                y="60"
              >
                s = 25.00mm [TRUE LENGTH]
              </text>
              <path
                d="M 60,145 A 75,75 0 0,0 120,180"
                opacity="0.85"
                stroke="#c04400"
                strokeDasharray="2 2"
                strokeWidth="1.2"
              />
              <text
                fill="#004ac6"
                fontFamily="JetBrains Mono, monospace"
                fontSize="9"
                fontWeight="600"
                opacity="0.9"
                x="40"
                y="200"
              >
                AUX PROJECTION: θ = 30°00&apos;
              </text>
            </g>

            <g opacity="0.85" stroke="#004ac6" transform="translate(540, 20)">
              <line stroke="#2563eb" strokeDasharray="4 4" strokeWidth="1" x1="0" x2="450" y1="450" y2="0" />
              <line stroke="#006780" strokeDasharray="4 4" strokeWidth="1" x1="0" x2="350" y1="350" y2="0" />
              <path
                d="M50 420 Q 250 380 400 120"
                fill="none"
                stroke="#006077"
                strokeDasharray="6 3"
                strokeWidth="1.7"
              />
              <text
                fill="#004ac6"
                fontFamily="JetBrains Mono, monospace"
                fontSize="9"
                fontWeight="600"
                x="260"
                y="280"
              >
                PARABOLIC LOCUS: y² = 4ax (e = 1.0)
              </text>
              <circle cx="250" cy="280" fill="#2563eb" r="4" stroke="#ffffff" strokeWidth="1" />
              <line stroke="#004ac6" strokeWidth="1.2" x1="235" x2="265" y1="280" y2="280" />
              <line stroke="#004ac6" strokeWidth="1.2" x1="250" x2="250" y1="265" y2="295" />
            </g>

            <g opacity="0.9" stroke="#004ac6" strokeWidth="1" transform="translate(850, 480)">
              <line stroke="#004ac6" strokeWidth="1.6" x1="0" x2="220" y1="120" y2="0" />
              <line stroke="#006780" strokeDasharray="4 2" x1="0" x2="200" y1="120" y2="120" />
              <path d="M 60,120 A 60,60 0 0,0 52,91" fill="none" stroke="#c04400" strokeWidth="1.5" />
              <text
                fill="#c04400"
                fontFamily="JetBrains Mono, monospace"
                fontSize="10"
                fontWeight="bold"
                x="70"
                y="110"
              >
                α = 28°30&apos; [APPARENT INCLINATION]
              </text>
              <line stroke="#2563eb" strokeDasharray="3 2" x1="220" x2="220" y1="0" y2="140" />
              <text
                fill="#004ac6"
                fontFamily="JetBrains Mono, monospace"
                fontSize="9"
                fontWeight="600"
                x="225"
                y="70"
              >
                TRUE LENGTH LOCUS [TL=80mm]
              </text>
            </g>
          </svg>
        </div>

        {/* Subtle Coordinate Watermark */}
        <div
          aria-hidden="true"
          className="absolute right-6 top-8 font-mono-tech text-[10px] leading-[14px] tracking-wider text-outline-variant/80 select-none pointer-events-none hidden xl:block text-right"
        >
          <div>X: +0450.000 Y: +0320.000 Z: +0180.000</div>
          <div>DIHEDRAL ANGLE: 90°00&apos;00&quot;</div>
          <div>DATUM PLANE: HP ⊥ VP</div>
        </div>

        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center relative z-20">
          {/* Left Column: Narrative & Sole Primary CTA */}
          <div className="lg:col-span-6 flex flex-col gap-6">
            <div className="inline-flex items-center gap-2 self-start px-2.5 py-1 rounded bg-primary/10 border border-primary/20 text-primary font-mono-tech text-[10px] tracking-wider uppercase">
              <Compass className="w-3.5 h-3.5 shrink-0" />
              <span>This whole website is to help students for CAED</span>
            </div>

            <h1 className="font-display text-[30px] sm:text-[36px] lg:text-[42px] leading-[1.18] font-bold text-on-surface tracking-tight">
              The Mathematical Engine for Descriptive Geometry &amp; Multi-View CAD Projections
            </h1>

            <p className="text-base leading-relaxed text-on-surface-variant">
              CAED Projections bridges the gap between abstract engineering graphics problem
              statements and mathematically exact 2D/3D orthographic, isometric, and auxiliary
              projections. Powered by analytical geometry and parametric dihedral transformations,
              the engine computes every locus trajectory, inclination, and spatial intersection in
              real time.
            </p>

            {/* Technical Credential Indicators */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 py-1">
              <div className="p-3 bg-surface-container-lowest/90 backdrop-blur-sm border border-outline-variant rounded hover:border-primary/50 transition-colors">
                <span className="font-mono-tech text-[10px] text-outline uppercase block">
                  Projection Basis
                </span>
                <span className="font-display text-[15px] font-semibold text-on-surface mt-0.5 block">
                  1st to 3rd Angle
                </span>
              </div>
              <div className="p-3 bg-surface-container-lowest/90 backdrop-blur-sm border border-outline-variant rounded hover:border-primary/50 transition-colors">
                <span className="font-mono-tech text-[10px] text-outline uppercase block">
                  Angular Accuracy
                </span>
                <span className="font-display text-[15px] font-semibold text-primary mt-0.5 block">
                  0.001 Arcsec
                </span>
              </div>
              <div className="p-3 bg-surface-container-lowest/90 backdrop-blur-sm border border-outline-variant rounded hover:border-primary/50 transition-colors">
                <span className="font-mono-tech text-[10px] text-outline uppercase block">
                  Conformity
                </span>
                <span className="font-display text-[15px] font-semibold text-secondary mt-0.5 block">
                  ISO 128 / BIS
                </span>
              </div>
            </div>

            {/* Sole Primary CTA Button */}
            <div className="pt-2">
              <button
                type="button"
                onClick={onEnterDashboard}
                className="inline-flex items-center justify-center gap-3 px-8 py-3.5 rounded bg-primary-container text-on-primary hover:bg-primary transition-all duration-200 shadow-md hover:shadow-lg font-display text-lg font-semibold tracking-wide group cursor-pointer whitespace-nowrap"
                title="Launch CAED Landing Page & Generator"
              >
                <span>Enter CAED Dashboard &amp; Generator</span>
                <ArrowRight className="w-5 h-5 transition-transform duration-200 group-hover:translate-x-1.5" />
              </button>
              <span className="block mt-2 font-mono-tech text-[11px] text-outline">
                Direct access to CAED Projections Landing Page, interactive 2D &amp; 3D figure
                generator, and CAD workspace.
              </span>
            </div>
          </div>

          {/* Right Column: System Data Specification Plate */}
          <div id="engine-specs" className="lg:col-span-6 scroll-mt-10">
            <div className="bg-surface-container-lowest/95 backdrop-blur-sm border-2 border-outline-variant rounded p-6 shadow-sm space-y-4 hover:border-primary/40 transition-colors">
              <div className="flex items-center justify-between border-b border-outline-variant pb-3 gap-2">
                <div className="flex items-center gap-2">
                  <Terminal className="w-[18px] h-[18px] text-primary shrink-0" />
                  <span className="font-mono-tech text-[11px] font-bold uppercase tracking-wider text-on-surface">
                    System Data Specification
                  </span>
                </div>
                <span className="font-mono-tech text-[11px] font-medium text-primary animate-pulse-subtle">
                  ACTIVE
                </span>
              </div>

              <div className="divide-y divide-outline-variant font-mono-tech text-xs">
                {SPEC_ROWS.map((row) => (
                  <div
                    key={row.label}
                    className="py-2.5 flex flex-wrap justify-between items-center gap-2"
                  >
                    <span className="text-outline text-[12px]">{row.label}</span>
                    <span
                      className={`font-semibold text-[12px] text-right ${
                        row.accent ? 'text-primary' : 'text-on-surface'
                      }`}
                    >
                      {row.value}
                    </span>
                  </div>
                ))}
              </div>

              <div className="p-3 bg-surface-container-low rounded border border-outline-variant/60 text-[11px] font-mono-tech text-on-surface-variant leading-relaxed">
                <strong className="text-primary block mb-0.5">ACADEMIC ALIGNMENT:</strong>
                Conforms strictly to standard university syllabi (VTU, Anna Univ, Mumbai Univ, MIT
                MechE, TU Munich) for Computer Aided Engineering Drawing (CAED/EG/ED).
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Core Facets Section: What The CAED Projections Engine Does */}
      <section
        ref={capSectionRef}
        className="section-hover-container w-full py-16 px-6 lg:px-12 bg-surface-container-low/50 border-t border-b border-outline-variant relative overflow-hidden"
      >
        {/* Base Ambient Sketch Layer */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none select-none z-0 overflow-hidden"
        >
          <svg
            className="w-full h-full opacity-[0.16] stroke-primary"
            fill="none"
            preserveAspectRatio="xMidYMid slice"
            viewBox="0 0 1440 600"
          >
            <g
              className="sketch-interactive-group"
              stroke="#004ac6"
              strokeWidth="0.75"
              transform="translate(50, 50)"
            >
              <circle cx="150" cy="150" r="120" strokeDasharray="6 4" />
              <circle cx="150" cy="150" r="90" strokeDasharray="3 3" />
              <circle cx="150" cy="150" r="60" />
              <circle cx="150" cy="150" fill="#004ac6" r="3" />
              <line stroke="#737686" strokeDasharray="8 4" x1="0" x2="300" y1="150" y2="150" />
              <line stroke="#737686" strokeDasharray="8 4" x1="150" x2="150" y1="0" y2="300" />
              <line
                opacity="0.7"
                stroke="#006780"
                strokeDasharray="4 4"
                x1="44"
                x2="256"
                y1="44"
                y2="256"
              />
              <line
                opacity="0.7"
                stroke="#006780"
                strokeDasharray="4 4"
                x1="44"
                x2="256"
                y1="256"
                y2="44"
              />
              <text
                fill="#004ac6"
                fontFamily="JetBrains Mono, monospace"
                fontSize="8"
                letterSpacing="1"
                x="165"
                y="50"
              >
                COMPASS RADIUS R=120
              </text>
            </g>

            <g
              className="sketch-interactive-group"
              stroke="#0053db"
              strokeWidth="0.8"
              transform="translate(1100, 200)"
            >
              <polygon
                fill="none"
                opacity="0.6"
                points="100,20 180,65 180,155 100,200 20,155 20,65"
                strokeDasharray="4 2"
              />
              <line opacity="0.4" strokeDasharray="4 2" x1="100" x2="100" y1="20" y2="200" />
              <line opacity="0.4" strokeDasharray="4 2" x1="20" x2="180" y1="65" y2="155" />
              <line opacity="0.4" strokeDasharray="4 2" x1="20" x2="180" y1="155" y2="65" />
              <text fill="#737686" fontFamily="JetBrains Mono, monospace" fontSize="8" x="40" y="225">
                ISOMETRIC TRACE ISO-128
              </text>
            </g>

            <line
              className="sketch-interactive-group"
              opacity="0.4"
              stroke="#006780"
              strokeDasharray="12 6"
              strokeWidth="0.5"
              x1="0"
              x2="1440"
              y1="300"
              y2="300"
            />
            <text
              fill="#006780"
              fontFamily="JetBrains Mono, monospace"
              fontSize="9"
              opacity="0.6"
              x="40"
              y="290"
            >
              XY REFERENCE DATUM PLANE [VP ⊥ HP]
            </text>
          </svg>
        </div>

        {/* Interactive Cursor Illuminated Blueprint Overlay */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none select-none z-0 overflow-hidden blueprint-glow-revealer"
        >
          <svg
            className="w-full h-full stroke-primary"
            fill="none"
            preserveAspectRatio="xMidYMid slice"
            viewBox="0 0 1440 600"
          >
            <g stroke="#2563eb" strokeWidth="1.3" transform="translate(50, 50)">
              <circle cx="150" cy="150" r="120" stroke="#006780" strokeDasharray="6 4" strokeWidth="1.2" />
              <circle cx="150" cy="150" r="90" stroke="#2563eb" strokeDasharray="3 3" />
              <circle cx="150" cy="150" r="60" stroke="#004ac6" strokeWidth="1.5" />
              <circle cx="150" cy="150" fill="#2563eb" r="4" />
              <line stroke="#004ac6" strokeDasharray="8 4" strokeWidth="1.2" x1="0" x2="300" y1="150" y2="150" />
              <line stroke="#004ac6" strokeDasharray="8 4" strokeWidth="1.2" x1="150" x2="150" y1="0" y2="300" />
              <line stroke="#006780" strokeDasharray="4 4" strokeWidth="1" x1="44" x2="256" y1="44" y2="256" />
              <line stroke="#006780" strokeDasharray="4 4" strokeWidth="1" x1="44" x2="256" y1="256" y2="44" />
              <text
                fill="#2563eb"
                fontFamily="JetBrains Mono, monospace"
                fontSize="9"
                fontWeight="600"
                letterSpacing="1"
                x="165"
                y="50"
              >
                COMPASS RADIUS R=120.00mm [ARC LOCUS]
              </text>
            </g>

            <g stroke="#0053db" strokeWidth="1.4" transform="translate(1100, 200)">
              <polygon
                fill="rgba(37,99,235,0.06)"
                points="100,20 180,65 180,155 100,200 20,155 20,65"
                stroke="#2563eb"
                strokeDasharray="4 2"
              />
              <line stroke="#006780" strokeDasharray="4 2" strokeWidth="1.2" x1="100" x2="100" y1="20" y2="200" />
              <line stroke="#006780" strokeDasharray="4 2" strokeWidth="1.2" x1="20" x2="180" y1="65" y2="155" />
              <line stroke="#006780" strokeDasharray="4 2" strokeWidth="1.2" x1="20" x2="180" y1="155" y2="65" />
              <text
                fill="#004ac6"
                fontFamily="JetBrains Mono, monospace"
                fontSize="9"
                fontWeight="600"
                x="40"
                y="225"
              >
                ISOMETRIC TRACE ISO-128 [30° AXONOMETRIC]
              </text>
            </g>

            <line
              stroke="#006780"
              strokeDasharray="12 6"
              strokeWidth="1.2"
              x1="0"
              x2="1440"
              y1="300"
              y2="300"
            />
            <text
              fill="#006780"
              fontFamily="JetBrains Mono, monospace"
              fontSize="10"
              fontWeight="600"
              x="40"
              y="290"
            >
              XY REFERENCE DATUM PLANE [VP ⊥ HP — ZERO ELEVATION]
            </text>
          </svg>
        </div>

        <div className="max-w-7xl mx-auto space-y-12 relative z-20">
          {/* Section Heading */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-outline-variant pb-6">
            <div>
              <div className="font-mono-tech text-[11px] font-medium text-primary uppercase tracking-wider mb-2">
                System Capabilities
              </div>
              <h2 className="font-display text-[28px] leading-[36px] font-bold text-on-surface tracking-tight">
                What The CAED Projections Engine Does
              </h2>
            </div>
            <p className="text-sm text-on-surface-variant max-w-md leading-relaxed">
              A four-pillar computational pipeline transforming classical drafting room geometry into
              automated vector precision.
            </p>
          </div>

          {/* 4 Core Facets Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Facet 01 */}
            <div className="bg-surface-container-lowest/95 backdrop-blur-sm p-6 border border-outline-variant rounded flex flex-col justify-between hover:border-primary transition-all duration-200 hover:-translate-y-0.5 shadow-sm hover:shadow-md">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono-tech text-[13px] font-bold text-primary">01.</span>
                  <Cpu className="w-5 h-5 text-outline" />
                </div>
                <h3 className="font-display text-lg font-bold text-on-surface mb-3">
                  Natural Instruction Parsing
                </h3>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Accepts plain natural-language engineering statements—such as{' '}
                  <em className="text-on-surface font-mono-tech text-[11px]">
                    &quot;A regular hexagonal prism of 25mm base edge and 65mm axis inclined 45° to
                    HP&quot;
                  </em>
                  —and algorithmically resolves boundary conditions, reference planes, and initial
                  projection coordinates.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-outline-variant/60 font-mono-tech text-[10px] text-outline uppercase">
                Lexical Geometry Compiler → AST
              </div>
            </div>

            {/* Facet 02 */}
            <div className="bg-surface-container-lowest/95 backdrop-blur-sm p-6 border border-outline-variant rounded flex flex-col justify-between hover:border-primary transition-all duration-200 hover:-translate-y-0.5 shadow-sm hover:shadow-md">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono-tech text-[13px] font-bold text-primary">02.</span>
                  <BookOpen className="w-5 h-5 text-outline" />
                </div>
                <h3 className="font-display text-lg font-bold text-on-surface mb-3">
                  Multi-Stage Projection Pipeline
                </h3>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Automates the classical 3-stage descriptive workflow:{' '}
                  <strong className="text-on-surface">Stage 1 (Simple Position)</strong>,{' '}
                  <strong className="text-on-surface">Stage 2 (Inclination to HP/VP)</strong>, and{' '}
                  <strong className="text-on-surface">
                    Stage 3 (Apparent Tilt &amp; Locus Tracing)
                  </strong>{' '}
                  strictly abiding by ISO 128-30 and ASME Y14.3 standards.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-outline-variant/60 font-mono-tech text-[10px] text-outline uppercase">
                3-Phase Orthographic Resolver
              </div>
            </div>

            {/* Facet 03 */}
            <div className="bg-surface-container-lowest/95 backdrop-blur-sm p-6 border border-outline-variant rounded flex flex-col justify-between hover:border-primary transition-all duration-200 hover:-translate-y-0.5 shadow-sm hover:shadow-md">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono-tech text-[13px] font-bold text-primary">03.</span>
                  <Box className="w-5 h-5 text-outline" />
                </div>
                <h3 className="font-display text-lg font-bold text-on-surface mb-3">
                  Synchronized 2D &amp; 3D Dihedral
                </h3>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Bi-directionally couples Front View (Elevation on VP) and Top View (Plan on HP)
                  with an interactive 3D spatial auxiliary orbit. Moving a vertex or rotating a
                  cutting plane in 2D reflects immediately in the 3D dihedral assembly with true
                  projection projectors.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-outline-variant/60 font-mono-tech text-[10px] text-outline uppercase">
                Dual-Viewport Ray-Caster
              </div>
            </div>

            {/* Facet 04 */}
            <div className="bg-surface-container-lowest/95 backdrop-blur-sm p-6 border border-outline-variant rounded flex flex-col justify-between hover:border-primary transition-all duration-200 hover:-translate-y-0.5 shadow-sm hover:shadow-md">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <span className="font-mono-tech text-[13px] font-bold text-primary">04.</span>
                  <BadgeCheck className="w-5 h-5 text-outline" />
                </div>
                <h3 className="font-display text-lg font-bold text-on-surface mb-3">
                  Academic &amp; Industrial Rigor
                </h3>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  Provides step-by-step analytical validations: true lengths via
                  trapezoidal/rotation techniques, apparent lengths, locus trajectories, trace
                  points (HT &amp; VT), and zero-loss vector export to production DXF, SVG, and STEP
                  formats.
                </p>
              </div>
              <div className="mt-6 pt-4 border-t border-outline-variant/60 font-mono-tech text-[10px] text-outline uppercase">
                Mathematically Verified Output
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Subtle Drafting Spacer Band before Master Title Block Footer */}
      <div className="w-full py-8 px-6 lg:px-12 bg-surface-container-low/40 border-t border-outline-variant" />
    </div>
  );
}
