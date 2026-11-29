import { useState } from 'react';
import { ArrowRight, ArrowUpRight, Compass, Minus, Plus } from 'lucide-react';
import { HERO_SAMPLE_CHIPS } from '../data/sampleProblems';
import { polygonNameFromSides } from '../engine/parser';
import { VoiceCommandControl } from './VoiceCommandBar';

interface LandingViewProps {
  prompt: string;
  onPromptChange: (val: string) => void;
  onGenerateInWorkspace: (
    promptText: string,
    initialTab?: 'split' | '2d' | '3d',
    customSides?: number | null
  ) => void;
  onOpenWorkspace: () => void;
}

const STITCH_HERO_IMAGE =
  'https://lh3.googleusercontent.com/aida-public/AB6AXuAuPY1qHE4vR7YUeqWOx2Ol7QFuktcb4IjKXfY0ILGIUN2lC-riQ7G9J3Xz39jscf22FPVsu5WqqmMqAierYNkVl2tf5RQL5Xe2UHH7GFQnqDdfDxJ_ZnRoJY27pcXk8bxbSu0O7VpDMgIgrLyXcAqDpe2lKOJI6-IUiDYpKBdXJipBPIJfav_bRj3Awf3Wnh4uWxfBNIuZOpFgwcZJwFIih9qH2knJN-qMH4t7BQk';

export function LandingView({
  prompt,
  onPromptChange,
  onGenerateInWorkspace,
  onOpenWorkspace,
}: LandingViewProps) {
  const [selectedChipId, setSelectedChipId] = useState<string | null>(null);
  const [heroImgError, setHeroImgError] = useState(false);
  const [customSides, setCustomSides] = useState<number | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const fallbackPrompt = customSides
      ? `A ${customSides}-sided prism of 25mm base and 60mm axis rests on HP on one of its base edges with its axis inclined at 40° to HP and 30° to VP.`
      : 'A hexagonal prism of 25mm base and 60mm axis rests on HP on one of its base edges with its axis inclined at 40° to HP and 30° to VP.';
    onGenerateInWorkspace(prompt.trim() || fallbackPrompt, 'split', customSides);
  };

  const adjustSides = (next: number) => {
    setCustomSides(Math.max(3, Math.min(12, Math.round(next))));
  };

  return (
    <div className="flex flex-col w-full">
      {/* Hero Section */}
      <section className="w-full max-w-7xl mx-auto px-6 lg:px-12 pt-10 pb-12 lg:pt-16 lg:pb-16">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-12 items-end">
          {/* Left Side */}
          <div className="md:col-span-6 flex flex-col gap-6">
            <div className="self-start">
              <span className="font-mono-tech text-[11px] font-medium uppercase tracking-wider text-primary">
                First-Angle &amp; Isometric Engine
              </span>
            </div>

            <h1 className="font-display text-[32px] sm:text-[40px] leading-[1.18] font-semibold text-on-surface tracking-tight">
              Turn Drawing Instructions into Instant 2D &amp; 3D Projections
            </h1>

            <p className="text-base leading-relaxed text-on-surface-variant max-w-xl">
              Parse engineering graphics problem statements into mathematically accurate 2D orthographic projections and interactive 3D isometric figures in seconds.
            </p>

            {/* Interactive Quick-Start Input Bar + No. of Sides Option */}
            <form
              onSubmit={handleSubmit}
              className="w-full bg-surface-container-lowest border border-outline-variant rounded-lg p-2 flex flex-col gap-2 shadow-sm focus-within:border-primary transition-colors"
            >
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <div className="flex-1 flex items-center gap-2.5 px-2.5 py-2 min-w-0">
                  <Compass className="w-5 h-5 text-on-surface-variant shrink-0" />
                  <input
                    type="text"
                    data-caed-prompt-input="true"
                    value={prompt}
                    onChange={(e) => onPromptChange(e.target.value)}
                    placeholder="A hexagonal prism of 25mm base and 60mm axis rests on HP..."
                    aria-label="Engineering drawing problem statement"
                    className="w-full bg-transparent text-sm text-on-surface placeholder:text-outline focus:outline-none min-w-0"
                  />
                  {prompt.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => onPromptChange('')}
                      title="Clear prompt (Ctrl+Backspace)"
                      aria-label="Clear prompt"
                      className="px-1.5 py-0.5 rounded text-[11px] font-mono-tech text-outline hover:text-on-surface hover:bg-surface-container-low transition-colors shrink-0 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <button
                  type="submit"
                  title="Generate figure (Ctrl+Enter)"
                  className="px-5 py-2.5 rounded bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary text-sm font-medium transition-colors shrink-0 inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                >
                  <span>Generate Figure</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              {/* Construction Option: No. of Sides */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-outline-variant/70 px-1.5">
                <div className="flex items-center gap-2">
                  <span className="font-mono-tech text-[11px] uppercase tracking-wider text-on-surface-variant font-medium">
                    No. of Sides
                  </span>
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setCustomSides(null)}
                      className={`px-2 py-1 rounded text-[11px] font-mono-tech border transition-colors cursor-pointer ${
                        customSides === null
                          ? 'bg-primary text-on-primary border-primary'
                          : 'bg-surface border-outline-variant text-on-surface-variant hover:border-primary'
                      }`}
                    >
                      Auto
                    </button>
                    <button
                      type="button"
                      onClick={() => adjustSides((customSides ?? 6) - 1)}
                      disabled={customSides !== null && customSides <= 3}
                      aria-label="Decrease number of sides"
                      className="p-1 rounded border border-outline-variant bg-surface text-on-surface hover:border-primary hover:text-primary disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <Minus className="w-3 h-3" />
                    </button>
                    <input
                      type="number"
                      min={3}
                      max={12}
                      value={customSides ?? ''}
                      placeholder="6"
                      aria-label="Number of sides for constructed projection"
                      onChange={(e) => {
                        if (e.target.value === '') {
                          setCustomSides(null);
                          return;
                        }
                        const val = parseInt(e.target.value, 10);
                        if (!Number.isNaN(val)) adjustSides(val);
                      }}
                      className="w-12 text-center py-0.5 px-1 rounded border border-outline-variant bg-surface font-mono-tech text-xs font-semibold text-on-surface focus:outline-none focus:border-primary"
                    />
                    <button
                      type="button"
                      onClick={() => adjustSides((customSides ?? 5) + 1)}
                      disabled={customSides !== null && customSides >= 12}
                      aria-label="Increase number of sides"
                      className="p-1 rounded border border-outline-variant bg-surface text-on-surface hover:border-primary hover:text-primary disabled:opacity-40 transition-colors cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
                <span className="font-mono-tech text-[11px] text-primary">
                  {customSides === null
                    ? 'From prompt (3–12 sides)'
                    : `${customSides} sides · ${polygonNameFromSides(customSides, false)}`}
                </span>
              </div>

              <div className="px-1.5">
                <VoiceCommandControl
                  onTranscriptUpdate={(text) => onPromptChange(text)}
                  onGenerateFromVoice={(finalText) => {
                    onPromptChange(finalText);
                    onGenerateInWorkspace(finalText, 'split', customSides);
                  }}
                />
              </div>
            </form>
          </div>

          {/* Right Side: Framed Figure 1.0 Drafting Card */}
          <div className="md:col-span-6 flex flex-col gap-2">
            <div className="relative bg-surface-container-lowest border border-outline-variant rounded-lg p-2 overflow-hidden shadow-sm flex flex-col gap-2">
              <div className="flex items-center justify-between px-2 pt-1 border-b border-outline-variant pb-1.5 gap-2">
                <span className="font-mono-tech text-[10px] uppercase tracking-wider text-on-surface-variant truncate">
                  Figure 1.0 · Standard Solids &amp; Geometries
                </span>
                <span className="font-mono-tech text-[10px] uppercase tracking-wider text-outline shrink-0">
                  ISO 128 Drafting
                </span>
              </div>

              <div className="relative w-full rounded overflow-hidden bg-surface-container-low flex items-center justify-center">
                {!heroImgError ? (
                  <img
                    src={STITCH_HERO_IMAGE}
                    alt="Clean technical drafting illustration of 3D geometric shapes and engineering figures: wireframe hexagonal prism, cylinder, and tetrahedron"
                    className="w-full h-auto object-contain rounded select-none"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgError(true)}
                  />
                ) : (
                  <div className="w-full py-16 flex flex-col items-center justify-center gap-2 text-on-surface-variant">
                    <Compass className="w-8 h-8 text-primary" />
                    <span className="font-mono-tech text-xs">Figure 1.0 · Standard Solids</span>
                  </div>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-1 font-mono-tech">
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-on-surface-variant uppercase">Accuracy:</span>
                <span className="text-[13px] font-medium text-on-surface">0.01 mm</span>
              </div>
              <span className="text-outline-variant" aria-hidden="true">/</span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-on-surface-variant uppercase">Standard:</span>
                <span className="text-[13px] font-medium text-on-surface">ISO 128-30</span>
              </div>
              <span className="text-outline-variant" aria-hidden="true">/</span>
              <div className="flex items-center gap-2">
                <span className="text-[11px] text-on-surface-variant uppercase">Export:</span>
                <span className="text-[13px] font-medium text-on-surface">SVG · DXF</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Quick Sample Prompts Strip */}
      <section className="w-full max-w-7xl mx-auto px-6 lg:px-12 pb-12 lg:pb-16">
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono-tech text-[11px] font-medium uppercase tracking-wider text-on-surface-variant">
              Quick Sample Prompts · Click to Load
            </span>
            <span className="font-mono-tech text-[10px] text-outline hidden sm:inline uppercase tracking-wider">
              Auto-fills Problem Input
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {HERO_SAMPLE_CHIPS.map((chip) => {
              const isSelected = selectedChipId === chip.id;
              return (
                <button
                  key={chip.id}
                  type="button"
                  onClick={() => {
                    setSelectedChipId(chip.id);
                    onPromptChange(chip.prompt);
                  }}
                  onDoubleClick={() => onGenerateInWorkspace(chip.prompt)}
                  className={`text-left px-4 py-3 rounded-lg border transition-colors flex items-center justify-between gap-2 cursor-pointer ${
                    isSelected
                      ? 'border-primary bg-surface-container-low'
                      : 'border-outline-variant bg-surface-container-lowest hover:border-primary'
                  }`}
                >
                  <span className="text-sm font-medium text-on-surface truncate">
                    {chip.shortTitle}
                  </span>
                  <ArrowUpRight className="w-4 h-4 text-on-surface-variant shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* How It Works / Core Capabilities (3-Card Grid with Crosshair Corners) */}
      <section id="features" className="w-full max-w-7xl mx-auto px-6 lg:px-12 pb-16 lg:pb-24">
        <div className="flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <span className="font-mono-tech text-[11px] font-medium uppercase tracking-wider text-primary">
              01. Core Capabilities
            </span>
            <h2 className="font-display text-[28px] leading-[36px] font-semibold text-on-surface tracking-tight">
              Precision Drafting, Automated
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {/* Card 1 */}
            <button
              type="button"
              onClick={onOpenWorkspace}
              className="group relative text-left bg-surface-container-lowest border border-outline-variant p-6 flex flex-col gap-4 hover:border-primary transition-colors cursor-pointer"
            >
              <span className="absolute -top-2 -left-2 font-mono-tech text-[11px] text-outline select-none">+</span>
              <span className="absolute -top-2 -right-2 font-mono-tech text-[11px] text-outline select-none">+</span>
              <span className="absolute -bottom-2 -left-2 font-mono-tech text-[11px] text-outline select-none">+</span>
              <span className="absolute -bottom-2 -right-2 font-mono-tech text-[11px] text-outline select-none">+</span>
              <div className="w-12 h-12 rounded bg-surface-container-low border border-outline-variant flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-on-primary transition-colors">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                  <path d="M4 20L20 4M4 20H14M4 20V10" strokeLinecap="round" strokeLinejoin="round" />
                  <path d="M9 20A5 5 0 0 0 4 15" strokeDasharray="2 2" />
                </svg>
              </div>
              <div className="flex flex-col gap-1.5">
                <h3 className="font-display text-lg font-medium text-on-surface">
                  Natural Instruction Parser
                </h3>
                <p className="text-sm leading-relaxed text-on-surface-variant">
                  Recognizes HP/VP positions, inclination angles (θ, φ), and true lengths directly from plain English problem statements.
                </p>
              </div>
            </button>

            {/* Card 2 */}
            <button
              type="button"
              onClick={() => onGenerateInWorkspace(prompt, 'split')}
              className="group relative text-left bg-surface-container-lowest border border-outline-variant p-6 flex flex-col gap-4 hover:border-primary transition-colors cursor-pointer"
            >
              <span className="absolute -top-2 -left-2 font-mono-tech text-[11px] text-outline select-none">+</span>
              <span className="absolute -top-2 -right-2 font-mono-tech text-[11px] text-outline select-none">+</span>
              <span className="absolute -bottom-2 -left-2 font-mono-tech text-[11px] text-outline select-none">+</span>
              <span className="absolute -bottom-2 -right-2 font-mono-tech text-[11px] text-outline select-none">+</span>
              <div className="w-12 h-12 rounded bg-surface-container-low border border-outline-variant flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-on-primary transition-colors">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                  <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" strokeLinejoin="round" />
                  <line x1="12" x2="12" y1="21" y2="12" />
                  <line x1="12" x2="20" y1="12" y2="7.5" />
                  <line x1="12" x2="4" y1="12" y2="7.5" />
                </svg>
              </div>
              <div className="flex flex-col gap-1.5">
                <h3 className="font-display text-lg font-medium text-on-surface">
                  Synced 2D &amp; 3D Views
                </h3>
                <p className="text-sm leading-relaxed text-on-surface-variant">
                  Inspect Front, Top, and Side orthographic projections alongside an interactive 3D model with live projection rays.
                </p>
              </div>
            </button>

            {/* Card 3 */}
            <button
              type="button"
              onClick={() => onGenerateInWorkspace(prompt, '2d')}
              className="group relative text-left bg-surface-container-lowest border border-outline-variant p-6 flex flex-col gap-4 hover:border-primary transition-colors cursor-pointer"
            >
              <span className="absolute -top-2 -left-2 font-mono-tech text-[11px] text-outline select-none">+</span>
              <span className="absolute -top-2 -right-2 font-mono-tech text-[11px] text-outline select-none">+</span>
              <span className="absolute -bottom-2 -left-2 font-mono-tech text-[11px] text-outline select-none">+</span>
              <span className="absolute -bottom-2 -right-2 font-mono-tech text-[11px] text-outline select-none">+</span>
              <div className="w-12 h-12 rounded bg-surface-container-low border border-outline-variant flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-on-primary transition-colors">
                <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                  <rect height="16" rx="1" strokeDasharray="3 3" width="16" x="4" y="4" />
                  <line x1="8" x2="16" y1="12" y2="12" />
                  <polyline points="13,9 16,12 13,15" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </div>
              <div className="flex flex-col gap-1.5">
                <h3 className="font-display text-lg font-medium text-on-surface">
                  Step-by-Step Construction
                </h3>
                <p className="text-sm leading-relaxed text-on-surface-variant">
                  Replay construction lines, loci, and dimensioning in exact drafting order to understand every geometric step.
                </p>
              </div>
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
