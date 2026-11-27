import { ArrowRight } from 'lucide-react';
import { HERO_SAMPLE_CHIPS } from '../data/sampleProblems';

interface ProjectionTypesViewProps {
  onLoadExample: (prompt: string) => void;
}

interface ProjectionTypeSpec {
  id: string;
  index: string;
  title: string;
  standardTag: string;
  summary: string;
  rules: string[];
  examplePrompt: string;
  diagram: 'first-angle' | 'third-angle' | 'lines' | 'isometric';
}

const PROJECTION_SPECS: ProjectionTypeSpec[] = [
  {
    id: 'first-angle',
    index: '01',
    title: 'First-Angle Orthographic Projection',
    standardTag: 'ISO 128-30 · Primary Default',
    summary:
      'The object sits in the first quadrant (above HP, in front of VP). The Front View projects onto VP above XY, and the Top View rotates 90° clockwise to lie below XY.',
    rules: [
      'Front View (Elevation) lies above the XY reference line.',
      'Top View (Plan) lies directly below the Front View on XY projectors.',
      'Left-hand Side View is placed on the right of the Front View.',
    ],
    examplePrompt: HERO_SAMPLE_CHIPS[2].prompt,
    diagram: 'first-angle',
  },
  {
    id: 'third-angle',
    index: '02',
    title: 'Third-Angle Orthographic Projection',
    standardTag: 'ASME Y14.3 · Alternate Standard',
    summary:
      'The object sits in the third quadrant behind VP and below HP, placing projection planes between the observer and object. Supported directly via the Workspace standard toggle.',
    rules: [
      'Top View (Plan) lies above the XY reference line.',
      'Front View (Elevation) lies below the XY reference line.',
      'Right-hand Side View sits immediately to the right of Front View.',
    ],
    examplePrompt: HERO_SAMPLE_CHIPS[1].prompt,
    diagram: 'third-angle',
  },
  {
    id: 'inclined-lines',
    index: '03',
    title: 'Lines Inclined to Both Planes (θ & φ)',
    standardTag: 'Two-Stage Rotation Method',
    summary:
      'True length lines inclined simultaneously to HP (θ) and VP (φ) appear foreshortened in both Front and Top views. Solved via auxiliary rotation arcs to intersect loci of end B.',
    rules: [
      'Apparent Front View length equals L cos φ at apparent angle α.',
      'Apparent Top View length equals L cos θ at apparent angle β.',
      'True length condition requires θ + φ < 90° in Euclidean space.',
    ],
    examplePrompt: HERO_SAMPLE_CHIPS[0].prompt,
    diagram: 'lines',
  },
  {
    id: 'isometric',
    index: '04',
    title: 'Isometric View & Frustum Construction',
    standardTag: '30° / 30° / 90° Axes',
    summary:
      'Single-view pictorial projection aligning three principal axes at 120° apart (two receding axes at 30° to horizontal, one vertical axis).',
    rules: [
      'Enclose pyramids, cones, and frustums in an isometric bounding box.',
      'Non-isometric slant edges are located by endpoint box coordinates.',
      'Full true-scale dimensions render isometric views directly from specs.',
    ],
    examplePrompt: HERO_SAMPLE_CHIPS[3].prompt,
    diagram: 'isometric',
  },
];

function MiniDiagram({ kind }: { kind: ProjectionTypeSpec['diagram'] }) {
  if (kind === 'first-angle') {
    return (
      <svg className="w-full h-36" viewBox="0 0 220 110" fill="none">
        <line x1="20" y1="55" x2="200" y2="55" stroke="#131b2e" strokeWidth="1.2" />
        <text x="12" y="58" fontSize="9" fontFamily="JetBrains Mono" fill="#131b2e">X</text>
        <text x="204" y="58" fontSize="9" fontFamily="JetBrains Mono" fill="#131b2e">Y</text>
        <text x="24" y="20" fontSize="8" fontFamily="JetBrains Mono" fill="#004ac6">VP (FV)</text>
        <text x="24" y="96" fontSize="8" fontFamily="JetBrains Mono" fill="#006780">HP (TV)</text>
        <rect x="85" y="18" width="50" height="28" stroke="#004ac6" strokeWidth="1.5" fill="rgba(0,74,198,0.08)" />
        <polygon points="85,72 135,72 122,92 98,92" stroke="#006780" strokeWidth="1.5" fill="rgba(0,103,128,0.08)" />
        <line x1="85" y1="46" x2="85" y2="72" stroke="#737686" strokeDasharray="2 2" />
        <line x1="135" y1="46" x2="135" y2="72" stroke="#737686" strokeDasharray="2 2" />
      </svg>
    );
  }
  if (kind === 'third-angle') {
    return (
      <svg className="w-full h-36" viewBox="0 0 220 110" fill="none">
        <line x1="20" y1="55" x2="200" y2="55" stroke="#131b2e" strokeWidth="1.2" />
        <text x="12" y="58" fontSize="9" fontFamily="JetBrains Mono" fill="#131b2e">X</text>
        <text x="204" y="58" fontSize="9" fontFamily="JetBrains Mono" fill="#131b2e">Y</text>
        <text x="24" y="20" fontSize="8" fontFamily="JetBrains Mono" fill="#006780">HP (TV)</text>
        <text x="24" y="96" fontSize="8" fontFamily="JetBrains Mono" fill="#004ac6">VP (FV)</text>
        <polygon points="85,18 135,18 122,38 98,38" stroke="#006780" strokeWidth="1.5" fill="rgba(0,103,128,0.08)" />
        <rect x="85" y="66" width="50" height="28" stroke="#004ac6" strokeWidth="1.5" fill="rgba(0,74,198,0.08)" />
        <line x1="85" y1="38" x2="85" y2="66" stroke="#737686" strokeDasharray="2 2" />
        <line x1="135" y1="38" x2="135" y2="66" stroke="#737686" strokeDasharray="2 2" />
      </svg>
    );
  }
  if (kind === 'lines') {
    return (
      <svg className="w-full h-36" viewBox="0 0 220 110" fill="none">
        <line x1="20" y1="55" x2="200" y2="55" stroke="#131b2e" strokeWidth="1.2" />
        <line x1="50" y1="42" x2="165" y2="42" stroke="#94a3b8" strokeDasharray="3 2" />
        <line x1="50" y1="16" x2="165" y2="16" stroke="#006780" strokeDasharray="5 2 1 2" />
        <line x1="50" y1="68" x2="165" y2="68" stroke="#94a3b8" strokeDasharray="3 2" />
        <line x1="50" y1="94" x2="165" y2="94" stroke="#006780" strokeDasharray="5 2 1 2" />
        <line x1="50" y1="42" x2="136" y2="16" stroke="#94a3b8" strokeWidth="1" />
        <line x1="50" y1="42" x2="112" y2="16" stroke="#004ac6" strokeWidth="1.8" />
        <line x1="50" y1="68" x2="112" y2="94" stroke="#004ac6" strokeWidth="1.8" />
        <line x1="112" y1="16" x2="112" y2="94" stroke="#737686" strokeDasharray="2 2" />
      </svg>
    );
  }
  return (
    <svg className="w-full h-36" viewBox="0 0 220 110" fill="none">
      <line x1="40" y1="88" x2="180" y2="88" stroke="#94a3b8" strokeDasharray="2 2" />
      <polygon points="110,88 152,66 138,34 110,46 82,34 68,66" fill="rgba(0,74,198,0.08)" stroke="#004ac6" strokeWidth="1.4" />
      <polygon points="110,22 138,34 110,46 82,34" fill="rgba(0,103,128,0.1)" stroke="#004ac6" strokeWidth="1.4" />
      <line x1="110" y1="88" x2="110" y2="46" stroke="#004ac6" strokeWidth="1.4" />
    </svg>
  );
}

export function ProjectionTypesView({ onLoadExample }: ProjectionTypesViewProps) {
  return (
    <div className="w-full max-w-7xl mx-auto px-6 lg:px-12 py-12 flex flex-col gap-10">
      <div className="flex flex-col gap-2 max-w-2xl">
        <span className="font-mono-tech text-[11px] font-medium uppercase tracking-wider text-primary">
          Standards &amp; Drafting Methods
        </span>
        <h1 className="font-display text-3xl sm:text-4xl font-semibold text-on-surface tracking-tight">
          Projection Types Supported by the Engine
        </h1>
        <p className="text-base text-on-surface-variant leading-relaxed">
          Explore the orthographic and isometric conventions built into CAED Projections, or open any method directly inside the interactive drafting workspace.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {PROJECTION_SPECS.map((spec) => (
          <article
            key={spec.id}
            className="relative bg-surface-container-lowest border border-outline-variant p-6 flex flex-col gap-5 hover:border-primary transition-colors"
          >
            <span className="absolute -top-2 -left-2 font-mono-tech text-[11px] text-outline select-none">+</span>
            <span className="absolute -top-2 -right-2 font-mono-tech text-[11px] text-outline select-none">+</span>
            <span className="absolute -bottom-2 -left-2 font-mono-tech text-[11px] text-outline select-none">+</span>
            <span className="absolute -bottom-2 -right-2 font-mono-tech text-[11px] text-outline select-none">+</span>

            <div className="flex flex-col gap-1">
              <span className="font-mono-tech text-[11px] text-on-surface-variant uppercase tracking-wider">
                {spec.index}. {spec.standardTag}
              </span>
              <h2 className="font-display text-xl font-semibold text-on-surface">
                {spec.title}
              </h2>
            </div>

            <div className="rounded bg-surface-container-low/70 border border-outline-variant p-2 bg-drafting-grid">
              <MiniDiagram kind={spec.diagram} />
            </div>

            <p className="text-sm text-on-surface-variant leading-relaxed">{spec.summary}</p>

            <ul className="flex flex-col gap-1.5 text-xs text-on-surface-variant border-t border-outline-variant pt-3">
              {spec.rules.map((rule) => (
                <li key={rule} className="flex items-start gap-2">
                  <span className="font-mono-tech text-primary shrink-0">·</span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>

            <div className="pt-1">
              <button
                type="button"
                onClick={() => onLoadExample(spec.examplePrompt)}
                className="px-4 py-2 rounded bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary text-xs font-medium inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <span>Open Example in Workspace</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
