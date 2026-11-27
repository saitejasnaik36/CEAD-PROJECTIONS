import { ActivePage } from './Header';

interface FooterProps {
  onNavigate: (page: ActivePage, sectionId?: string) => void;
}

export function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="w-full bg-surface-container-lowest border-t border-outline-variant py-6 relative z-20">
      <div className="max-w-7xl mx-auto px-6 lg:px-12">
        <div className="border-2 border-outline-variant grid grid-cols-1 md:grid-cols-12 bg-surface-container-lowest">
          <div className="md:col-span-4 p-4 border-b md:border-b-0 md:border-r border-outline-variant flex flex-col justify-between">
            <span className="font-mono-tech text-[10px] tracking-wider uppercase text-on-surface-variant">
              DRAWING TITLE / SYSTEM
            </span>
            <div>
              <span className="font-display text-lg font-bold uppercase tracking-wide text-on-surface mt-1 block">
                CAED PROJECTIONS ENGINE
              </span>
              <span className="font-mono-tech text-[10px] text-outline uppercase">
                DESCRIPTIVE GEOMETRY &amp; COMPUTER AIDED ENGINEERING DRAWING
              </span>
            </div>
          </div>

          <div className="md:col-span-2 p-4 border-b md:border-b-0 md:border-r border-outline-variant flex flex-col justify-between">
            <span className="font-mono-tech text-[10px] tracking-wider uppercase text-on-surface-variant">
              SCALE &amp; UNITS
            </span>
            <div className="mt-1">
              <span className="font-mono-tech text-[13px] font-bold text-on-surface block">
                1 : 1 FULL
              </span>
              <span className="font-mono-tech text-[11px] text-outline">METRIC (mm)</span>
            </div>
          </div>

          <div className="md:col-span-3 p-4 border-b md:border-b-0 md:border-r border-outline-variant flex items-center justify-between gap-2">
            <div className="flex flex-col">
              <span className="font-mono-tech text-[10px] tracking-wider uppercase text-on-surface-variant">
                PROJECTION METHOD
              </span>
              <span className="font-mono-tech text-[11px] font-semibold text-on-surface mt-1">
                FIRST-ANGLE PROJECTION
              </span>
              <span className="font-mono-tech text-[10px] text-outline">
                ISO 128-30 CONFORMANT
              </span>
            </div>
            <svg
              aria-label="First-Angle Orthographic Projection Symbol"
              className="w-12 h-7 text-on-surface shrink-0"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              viewBox="0 0 48 24"
            >
              <polygon points="4,6 18,3 18,21 4,18" />
              <circle cx="34" cy="12" r="4" />
              <circle cx="34" cy="12" r="8" />
              <line strokeDasharray="3 2" strokeWidth="0.8" x1="0" x2="48" y1="12" y2="12" />
            </svg>
          </div>

          <div className="md:col-span-3 p-4 flex flex-col justify-between">
            <span className="font-mono-tech text-[10px] tracking-wider uppercase text-on-surface-variant">
              NAVIGATION &amp; STANDARDS
            </span>
            <div className="flex flex-wrap items-center gap-4 mt-1">
              <button
                type="button"
                onClick={() => onNavigate('entry', 'engine-specs')}
                className="text-xs font-medium text-on-surface-variant hover:text-primary transition-colors cursor-pointer whitespace-nowrap"
              >
                Specs
              </button>
              <button
                type="button"
                onClick={() => onNavigate('projection-types')}
                className="text-xs font-medium text-on-surface-variant hover:text-primary transition-colors cursor-pointer whitespace-nowrap"
              >
                Geometry
              </button>
              <button
                type="button"
                onClick={() => onNavigate('sample-problems')}
                className="text-xs font-medium text-on-surface-variant hover:text-primary transition-colors cursor-pointer whitespace-nowrap"
              >
                Problems
              </button>
              <button
                type="button"
                onClick={() => onNavigate('workspace')}
                className="text-xs font-semibold text-primary hover:underline transition-colors cursor-pointer whitespace-nowrap"
              >
                CAD Workspace ↗
              </button>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
