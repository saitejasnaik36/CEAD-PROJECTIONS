import { useState } from 'react';
import { Menu, X } from 'lucide-react';

export type ActivePage = 'entry' | 'home' | 'workspace' | 'projection-types' | 'sample-problems';

interface HeaderProps {
  activePage: ActivePage;
  onNavigate: (page: ActivePage, sectionId?: string) => void;
}

const STITCH_LOGO_URL =
  'https://lh3.googleusercontent.com/aida/ALJJyrDWZz59NuvlZxnapYn4BvNUE83tpOD2n6G2i6iJOHspFMRjN2yz__K3saLY09obuv1nvgOA-2rlIKPFE4SKzkk8KmRYGFjeM_CQPd2SNFgC6xBqICkBV4uG5NaOx9EJKdLI5m9Nro_J07Rkko5c2gsP8xptWS53zapoqZhIfw_3NocNlZBP-Sx9dzJkaG-DHHPPaWRcUS2loTAIBdALRzISP6WJFwEhmsmRU63HXT9j';

export function Header({ activePage, onNavigate }: HeaderProps) {
  const [logoError, setLogoError] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const navLinkClass = (isActive: boolean) =>
    `text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
      isActive
        ? 'text-primary font-semibold'
        : 'text-on-surface-variant hover:text-on-surface'
    }`;

  return (
    <header className="fixed top-0 w-full z-50 bg-surface-container-lowest/90 backdrop-blur-xl border-b border-outline-variant">
      <div className="h-16 max-w-7xl mx-auto px-6 lg:px-12 flex items-center justify-between gap-8">
        {/* Zone 1: Brand Mark */}
        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onNavigate('home');
          }}
          className="flex items-center gap-2.5 shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-primary rounded"
        >
          {!logoError ? (
            <img
              src={STITCH_LOGO_URL}
              alt="CAED Projections Isometric Cube Logo"
              className="h-8 w-auto object-contain"
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
            />
          ) : (
            <svg
              aria-hidden="true"
              className="h-7 w-7 text-primary shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
            >
              <polygon points="12,2.5 20.5,7.2 20.5,16.8 12,21.5 3.5,16.8 3.5,7.2" strokeLinejoin="round" />
              <line x1="12" y1="21.5" x2="12" y2="12" />
              <line x1="12" y1="12" x2="20.5" y2="7.2" />
              <line x1="12" y1="12" x2="3.5" y2="7.2" />
            </svg>
          )}
          <span className="font-display text-lg font-medium tracking-tight text-on-surface whitespace-nowrap shrink-0">
            CAED Projections
          </span>
        </button>

        {/* Zone 2: Navigation Links */}
        <nav className="hidden md:flex items-center gap-6" aria-label="Primary Navigation">
          <button
            type="button"
            onClick={() => onNavigate('home', 'features')}
            className={navLinkClass(activePage === 'home')}
          >
            Features
          </button>
          <button
            type="button"
            onClick={() => onNavigate('projection-types')}
            className={navLinkClass(activePage === 'projection-types')}
          >
            Projection Types
          </button>
          <button
            type="button"
            onClick={() => onNavigate('sample-problems')}
            className={navLinkClass(activePage === 'sample-problems')}
          >
            Sample Problems
          </button>
        </nav>

        {/* Zone 3: Primary Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate('workspace');
            }}
            className={`px-4 py-2 rounded text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activePage === 'workspace'
                ? 'bg-primary text-on-primary'
                : 'bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary'
            }`}
          >
            Open Workspace
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden p-2 rounded border border-outline-variant text-on-surface hover:bg-surface-container-low cursor-pointer"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="md:hidden bg-surface-container-lowest border-t border-outline-variant px-6 py-4 flex flex-col gap-3">
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate('home', 'features');
            }}
            className="text-left py-2 text-sm font-medium text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            Features
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate('projection-types');
            }}
            className="text-left py-2 text-sm font-medium text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            Projection Types
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onNavigate('sample-problems');
            }}
            className="text-left py-2 text-sm font-medium text-on-surface-variant hover:text-on-surface cursor-pointer"
          >
            Sample Problems
          </button>
        </div>
      )}
    </header>
  );
}
