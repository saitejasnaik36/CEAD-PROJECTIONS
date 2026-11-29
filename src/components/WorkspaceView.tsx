import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Download,
  Keyboard,
  Loader2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { HERO_SAMPLE_CHIPS } from '../data/sampleProblems';
import { exportAsDXF, exportAsSVG } from '../engine/exportUtils';
import { solveProjection } from '../engine/geometrySolver';
import {
  buildProblemTitleAndSubtitle,
  parseEngineeringPrompt,
  polygonNameFromSides,
  updatePromptTextForSides,
} from '../engine/parser';
import { WorkspaceViewMode } from '../hooks/useGlobalShortcuts';
import { solveQuestionWithApi } from '../services/aiClient';
import {
  AiSolveResponse,
  LayerVisibility,
  OrthographicViewFilter,
  ParsedProblem,
  PolygonKind,
  PositionStageFilter,
  ProjectionStandard,
  RestingCondition,
  SolidKind,
} from '../types/caed';
import { Viewport2D } from './Viewport2D';
import { Viewport3D } from './Viewport3D';
import { VoiceCommandControl } from './VoiceCommandBar';

interface WorkspaceViewProps {
  prompt: string;
  onPromptChange: (val: string) => void;
  viewMode: WorkspaceViewMode;
  onViewModeChange: (mode: WorkspaceViewMode) => void;
  resetSignal: number;
  initialSides?: number | null;
  onClearPrompt: () => void;
  onOpenShortcuts: () => void;
}

const SOLID_KIND_OPTIONS: { value: SolidKind; label: string }[] = [
  { value: 'prism', label: 'Prism' },
  { value: 'pyramid', label: 'Pyramid' },
  { value: 'frustum', label: 'Frustum' },
  { value: 'cylinder', label: 'Cylinder' },
  { value: 'cone', label: 'Cone' },
  { value: 'cube', label: 'Cube' },
  { value: 'tetrahedron', label: 'Tetra' },
];

function shapeForSides(sides: number): PolygonKind {
  if (sides === 3) return 'triangle';
  if (sides === 4) return 'square';
  if (sides === 5) return 'pentagon';
  if (sides === 6) return 'hexagon';
  return 'polygon';
}

export function WorkspaceView({
  prompt,
  onPromptChange,
  viewMode,
  onViewModeChange,
  resetSignal,
  initialSides = null,
  onClearPrompt,
  onOpenShortcuts,
}: WorkspaceViewProps) {
  const [standard, setStandard] = useState<ProjectionStandard>('first-angle');
  const [parsedOverrides, setParsedOverrides] = useState<Partial<ParsedProblem>>(() =>
    initialSides && initialSides >= 3 && initialSides <= 12
      ? { sides: initialSides, shape: shapeForSides(initialSides) }
      : {}
  );
  const [viewFilter, setViewFilter] = useState<OrthographicViewFilter>('all');
  const [positionFilter, setPositionFilter] = useState<PositionStageFilter>('all');
  const [activePosition3D, setActivePosition3D] = useState<1 | 2 | 3>(3);

  const [aiResponse, setAiResponse] = useState<AiSolveResponse | null>(null);
  const [aiLoading, setAiLoading] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const aiRequestSeqRef = useRef<number>(0);
  const latestPromptRef = useRef<string>(prompt);
  const latestStandardRef = useRef<ProjectionStandard>(standard);
  latestPromptRef.current = prompt;
  latestStandardRef.current = standard;

  const runAiAnalysis = useCallback(
    async (
      targetPrompt: string,
      targetStandard: ProjectionStandard,
      sidesOverride: number | null = null
    ) => {
      const trimmed = targetPrompt.trim();
      aiAbortRef.current?.abort();

      if (!trimmed) {
        setAiResponse(null);
        setAiError(null);
        setAiLoading(false);
        return;
      }

      const controller = new AbortController();
      aiAbortRef.current = controller;
      const reqId = ++aiRequestSeqRef.current;

      setAiLoading(true);
      setAiError(null);

      try {
        const data = await solveQuestionWithApi({
          prompt: trimmed,
          standard: targetStandard,
          sides: sidesOverride,
          signal: controller.signal,
        });

        if (reqId !== aiRequestSeqRef.current) return;

        setAiResponse(data);
        setParsedOverrides({});

        const recStage = data.aiAnswer.recommendedPositionStage;
        setPositionFilter('all');
        setActivePosition3D(recStage === 'all' ? 3 : recStage);

        const recView = data.aiAnswer.recommendedViewFilter;
        setViewFilter(recView);
      } catch (err) {
        if (controller.signal.aborted || reqId !== aiRequestSeqRef.current) {
          return;
        }
        setAiError(err instanceof Error ? err.message : 'Unable to reach Gemini backend.');
      } finally {
        if (reqId === aiRequestSeqRef.current) {
          setAiLoading(false);
        }
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      aiAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (initialSides && initialSides >= 3 && initialSides <= 12) {
      setParsedOverrides({
        sides: initialSides,
        shape: shapeForSides(initialSides),
      });
    } else {
      setParsedOverrides({});
    }
    setViewFilter('all');
    setPositionFilter('all');
    setActivePosition3D(3);

    void runAiAnalysis(latestPromptRef.current, latestStandardRef.current, initialSides);
  }, [resetSignal, initialSides, runAiAnalysis]);

  const localParsed = useMemo(
    () => parseEngineeringPrompt(prompt, standard),
    [prompt, standard]
  );

  const baseParsed = useMemo(() => {
    if (aiResponse && aiResponse.problem.rawPrompt.trim() === prompt.trim()) {
      if (aiResponse.problem.standard === standard) {
        return aiResponse.problem;
      }
      const meta = buildProblemTitleAndSubtitle({ ...aiResponse.problem, standard });
      return {
        ...aiResponse.problem,
        standard,
        ...meta,
      };
    }
    return localParsed;
  }, [aiResponse, localParsed, prompt, standard]);

  const activeProblem: ParsedProblem = useMemo(() => {
    const merged: ParsedProblem = {
      ...baseParsed,
      ...parsedOverrides,
      standard,
    };
    if (typeof parsedOverrides.sides === 'number' && parsedOverrides.sides >= 3) {
      if (merged.category === 'line') {
        merged.category = 'solid';
      }
      if (!parsedOverrides.solidKind) {
        if (merged.solidKind === 'cone' || merged.solidKind === 'tetrahedron') {
          merged.solidKind = 'pyramid';
        } else if (merged.solidKind === 'cylinder' || merged.solidKind === 'cube') {
          merged.solidKind = 'prism';
        }
      }
    }
    const meta = buildProblemTitleAndSubtitle(merged);
    return {
      ...merged,
      title: meta.title,
      subtitle: meta.subtitle,
    };
  }, [baseParsed, parsedOverrides, standard]);

  const solved = useMemo(() => solveProjection(activeProblem), [activeProblem]);

  const maxSteps = solved.steps.length;
  const [activeStep, setActiveStep] = useState<number>(maxSteps);
  const [isPlaying, setIsPlaying] = useState(false);

  const [layers, setLayers] = useState<LayerVisibility>({
    construction: true,
    projectors: true,
    hidden: true,
    dimensions: true,
    labels: true,
    rays3D: true,
    sideView: true,
  });

  // Sync step count when problem changes
  useEffect(() => {
    setActiveStep(maxSteps);
    setIsPlaying(false);
  }, [maxSteps, activeProblem.rawPrompt, activeProblem.category]);

  // Step playback timer
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setActiveStep((prev) => {
        if (prev >= maxSteps) {
          setIsPlaying(false);
          return maxSteps;
        }
        return prev + 1;
      });
    }, 1100);
    return () => window.clearInterval(timer);
  }, [isPlaying, maxSteps]);

  const handleParseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setParsedOverrides({});
    void runAiAnalysis(prompt, standard, null);
  };

  const handleSelectSample = (samplePrompt: string) => {
    onPromptChange(samplePrompt);
    setParsedOverrides({});
    setViewFilter('all');
    setPositionFilter('all');
    setActivePosition3D(3);
    void runAiAnalysis(samplePrompt, standard, null);
  };

  const handleViewFilterChange = (next: OrthographicViewFilter) => {
    setViewFilter(next);
    if (next === 'sv') {
      setPositionFilter('all');
      setLayers((prev) => (prev.sideView ? prev : { ...prev, sideView: true }));
    }
  };

  const handlePositionFilterChange = (next: PositionStageFilter) => {
    setPositionFilter(next);
    if (next !== 'all') {
      setActivePosition3D(next);
      if (viewFilter === 'sv') {
        setViewFilter('all');
      }
    } else {
      setActivePosition3D(3);
    }
  };

  const handleSidesChange = (rawValue: number) => {
    const clamped = Math.max(3, Math.min(12, Math.round(rawValue)));
    onPromptChange(updatePromptTextForSides(prompt, clamped));
    setParsedOverrides((p) => ({
      ...p,
      category: activeProblem.category === 'line' ? 'solid' : activeProblem.category,
      sides: clamped,
      shape: shapeForSides(clamped),
      solidKind:
        activeProblem.solidKind === 'cone' || activeProblem.solidKind === 'tetrahedron'
          ? 'pyramid'
          : activeProblem.solidKind === 'cylinder' || activeProblem.solidKind === 'cube'
            ? 'prism'
            : activeProblem.solidKind,
    }));
  };

  const handleSolidKindChange = (kind: SolidKind) => {
    setParsedOverrides((p) => {
      if (kind === 'cylinder' || kind === 'cone') {
        return { ...p, solidKind: kind, shape: 'circle', sides: 0 };
      }
      if (kind === 'cube') {
        return { ...p, solidKind: kind, shape: 'square', sides: 4 };
      }
      if (kind === 'tetrahedron') {
        return { ...p, solidKind: kind, shape: 'triangle', sides: 3 };
      }
      const nextSides = activeProblem.sides >= 3 ? activeProblem.sides : 6;
      const nextTopSize =
        kind === 'frustum'
          ? Math.max(8, Math.min(activeProblem.baseSize - 6, Math.round(activeProblem.baseSize * 0.55)))
          : activeProblem.topSize;
      return {
        ...p,
        solidKind: kind,
        shape: shapeForSides(nextSides),
        sides: nextSides,
        topSize: nextTopSize,
      };
    });
  };

  const currentStepInfo =
    solved.steps.find((s) => s.stepNumber === activeStep) ||
    solved.steps[solved.steps.length - 1];

  const togglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
      return;
    }
    if (activeStep >= maxSteps) {
      setActiveStep(1);
    }
    setIsPlaying(true);
  };

  const toggleLayer = (key: keyof LayerVisibility) => {
    setLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const isOrtho = activeProblem.category !== 'isometric';
  const supportsCustomSides = activeProblem.category !== 'line';
  const displaySides = activeProblem.sides >= 3 ? activeProblem.sides : 6;

  return (
    <div className="w-full max-w-7xl mx-auto px-6 lg:px-12 py-8 flex flex-col gap-6">
      {/* Top Instruction Parser Bar */}
      <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 flex flex-col gap-3 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col">
            <span className="font-mono-tech text-[11px] uppercase tracking-wider text-primary font-medium">
              CAED Projection Workspace
            </span>
            <h1 className="font-display text-xl sm:text-2xl font-semibold text-on-surface tracking-tight">
              {activeProblem.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Quick sample switcher */}
            {HERO_SAMPLE_CHIPS.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => handleSelectSample(s.prompt)}
                className={`px-2.5 py-1.5 rounded text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  prompt === s.prompt
                    ? 'border-primary bg-surface-container-low text-primary'
                    : 'border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:border-primary hover:text-on-surface'
                }`}
              >
                {s.categoryLabel}
              </button>
            ))}
          </div>
        </div>

        <form onSubmit={handleParseSubmit} className="flex flex-col md:flex-row gap-2">
          <div className="flex-1 flex items-center gap-2.5 px-3 py-2 rounded border border-outline-variant bg-surface focus-within:border-primary transition-colors min-w-0">
            <Compass className="w-4 h-4 text-on-surface-variant shrink-0" />
            <input
              type="text"
              data-caed-prompt-input="true"
              value={prompt}
              onChange={(e) => {
                onPromptChange(e.target.value);
                setParsedOverrides({});
              }}
              aria-label="Edit drawing instruction"
              placeholder="e.g., 7-sided prism of 25mm base and 60mm axis inclined 40° to HP and 30° to VP..."
              className="w-full bg-transparent text-sm text-on-surface placeholder:text-outline focus:outline-none min-w-0"
            />
          </div>

          {/* Direct No. of Sides Input for Constructing Projections */}
          <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded border border-outline-variant bg-surface shrink-0">
            <span className="font-mono-tech text-[11px] uppercase tracking-wider text-on-surface-variant whitespace-nowrap">
              Sides
            </span>
            <button
              type="button"
              onClick={() => handleSidesChange(displaySides - 1)}
              disabled={activeProblem.shape !== 'circle' && activeProblem.category !== 'line' && displaySides <= 3}
              aria-label="Decrease polygon sides"
              className="p-1 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary hover:text-primary disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Minus className="w-3 h-3" />
            </button>
            <input
              type="number"
              min={3}
              max={12}
              value={displaySides}
              aria-label="Number of sides for constructed projection"
              onChange={(e) => {
                const val = parseInt(e.target.value, 10);
                if (!Number.isNaN(val)) handleSidesChange(val);
              }}
              className="w-11 text-center py-0.5 rounded border border-outline-variant bg-surface-container-lowest font-mono-tech text-xs font-semibold text-on-surface focus:outline-none focus:border-primary"
            />
            <button
              type="button"
              onClick={() => handleSidesChange(displaySides + 1)}
              disabled={activeProblem.shape !== 'circle' && activeProblem.category !== 'line' && displaySides >= 12}
              aria-label="Increase polygon sides"
              className="p-1 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary hover:text-primary disabled:opacity-40 transition-colors cursor-pointer"
            >
              <Plus className="w-3 h-3" />
            </button>
          </div>

          {prompt.trim().length > 0 && (
            <button
              type="button"
              onClick={onClearPrompt}
              title="Clear prompt (Ctrl+Backspace)"
              className="px-3.5 py-2 rounded border border-outline-variant bg-surface-container-lowest hover:border-primary hover:text-primary text-sm font-medium text-on-surface-variant transition-colors shrink-0 cursor-pointer whitespace-nowrap"
            >
              Clear
            </button>
          )}
          <button
            type="submit"
            disabled={aiLoading}
            title="Ask Gemini & project position (Ctrl+Enter)"
            className="px-4 py-2 rounded bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary disabled:opacity-70 text-sm font-medium transition-colors shrink-0 cursor-pointer whitespace-nowrap inline-flex items-center justify-center gap-1.5"
          >
            {aiLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Analyzing...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Ask Gemini &amp; Project</span>
              </>
            )}
          </button>
        </form>

        <VoiceCommandControl
          onTranscriptUpdate={(text) => {
            onPromptChange(text);
            setParsedOverrides({});
          }}
          onGenerateFromVoice={(finalText) => {
            onPromptChange(finalText);
            setParsedOverrides({});
            void runAiAnalysis(finalText, standard, null);
          }}
        />
      </div>

      {/* Main Two-Zone Sandbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Zone: Viewports + Step-by-Step Playback (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-4">
          {/* View Mode Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2">
            <div className="flex items-center gap-1 p-0.5 bg-surface-container-low rounded border border-outline-variant">
              <button
                type="button"
                onClick={() => onViewModeChange('split')}
                title="Split 2D + 3D View (Ctrl+1)"
                className={`px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                  viewMode === 'split'
                    ? 'bg-surface-container-lowest text-primary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span>Split 2D + 3D</span>
                <span className="font-mono-tech text-[10px] opacity-60 hidden sm:inline">^1</span>
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange('2d')}
                title="2D Sheet View (Ctrl+2)"
                className={`px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                  viewMode === '2d'
                    ? 'bg-surface-container-lowest text-primary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span>2D Sheet</span>
                <span className="font-mono-tech text-[10px] opacity-60 hidden sm:inline">^2</span>
              </button>
              <button
                type="button"
                onClick={() => onViewModeChange('3d')}
                title="3D Model View (Ctrl+3)"
                className={`px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap inline-flex items-center gap-1.5 ${
                  viewMode === '3d'
                    ? 'bg-surface-container-lowest text-primary shadow-sm'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                <span>3D Model</span>
                <span className="font-mono-tech text-[10px] opacity-60 hidden sm:inline">^3</span>
              </button>
            </div>

            <div className="flex items-center gap-3 min-w-0">
              <span className="font-mono-tech text-xs text-on-surface-variant truncate">
                {activeProblem.subtitle}
              </span>
              <button
                type="button"
                onClick={onOpenShortcuts}
                title="Keyboard shortcuts (Ctrl+/ or ?)"
                aria-label="Open keyboard shortcuts reference"
                className="p-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-primary hover:border-primary transition-colors shrink-0 cursor-pointer"
              >
                <Keyboard className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Orthographic Views (FV / TV / SV) & 3-Position Filter Bar */}
          {isOrtho && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-surface-container-lowest border border-outline-variant rounded-lg px-3 py-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-tech text-[10px] uppercase tracking-wider text-on-surface-variant font-medium">
                  Views
                </span>
                <div
                  className="inline-flex items-center gap-0.5 p-0.5 bg-surface-container-low rounded border border-outline-variant"
                  role="group"
                  aria-label="Filter orthographic views"
                >
                  {(
                    [
                      { id: 'all', label: 'All (FV+TV+SV)' },
                      { id: 'fv', label: 'Front (FV)' },
                      { id: 'tv', label: 'Top (TV)' },
                      { id: 'sv', label: 'Side (SV)' },
                    ] as { id: OrthographicViewFilter; label: string }[]
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleViewFilterChange(opt.id)}
                      className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        viewFilter === opt.id
                          ? 'bg-surface-container-lowest text-primary shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-tech text-[10px] uppercase tracking-wider text-on-surface-variant font-medium">
                  Positions
                </span>
                <div
                  className="inline-flex items-center gap-0.5 p-0.5 bg-surface-container-low rounded border border-outline-variant"
                  role="group"
                  aria-label="Filter projection positions"
                >
                  {(
                    [
                      { id: 'all', label: 'All 3 Pos' },
                      { id: 1, label: 'Pos 1' },
                      { id: 2, label: 'Pos 2' },
                      { id: 3, label: 'Pos 3' },
                    ] as { id: PositionStageFilter; label: string }[]
                  ).map((opt) => (
                    <button
                      key={String(opt.id)}
                      type="button"
                      onClick={() => handlePositionFilterChange(opt.id)}
                      className={`px-2.5 py-1 rounded text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        positionFilter === opt.id
                          ? 'bg-surface-container-lowest text-primary shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Interactive Stage */}
          <div
            className={`grid gap-4 ${
              viewMode === 'split' ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'
            }`}
          >
            {(viewMode === 'split' || viewMode === '2d') && (
              <div className={viewMode === '2d' ? 'h-[490px]' : 'h-[410px]'}>
                <Viewport2D
                  solved={solved}
                  activeStep={activeStep}
                  layers={layers}
                  viewFilter={viewFilter}
                  positionFilter={positionFilter}
                />
              </div>
            )}
            {(viewMode === 'split' || viewMode === '3d') && (
              <div className={viewMode === '3d' ? 'h-[490px]' : 'h-[410px]'}>
                <Viewport3D
                  solved={solved}
                  showRays={layers.rays3D}
                  activePosition={activePosition3D}
                  onActivePositionChange={setActivePosition3D}
                />
              </div>
            )}
          </div>

          {/* Gemini Answer & Position Projection Card */}
          {(aiLoading || aiError || aiResponse) && (
            <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant pb-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary shrink-0" />
                  <span className="font-mono-tech text-[11px] font-medium uppercase tracking-wider text-on-surface">
                    Gemini Answer &amp; Position Projection
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  {aiResponse && (
                    <span
                      className={`px-2 py-0.5 rounded font-mono-tech text-[10px] font-medium border ${
                        aiResponse.source === 'gemini'
                          ? 'bg-primary/10 text-primary border-primary/30'
                          : 'bg-surface-container-low text-on-surface-variant border-outline-variant'
                      }`}
                    >
                      {aiResponse.source === 'gemini'
                        ? `Gemini (${aiResponse.model || 'gemini-2.5-flash'})`
                        : 'Deterministic Fallback'}
                    </span>
                  )}
                  {isOrtho && positionFilter !== 'all' && (
                    <button
                      type="button"
                      onClick={() => handlePositionFilterChange('all')}
                      className="font-mono-tech text-[11px] text-primary hover:underline cursor-pointer"
                    >
                      Show All 3 Pos
                    </button>
                  )}
                </div>
              </div>

              {aiLoading && !aiResponse && (
                <div className="flex items-center gap-2 text-sm text-on-surface-variant py-2">
                  <Loader2 className="w-4 h-4 animate-spin text-primary shrink-0" />
                  <span>Analyzing question and projecting orthographic/3D positions...</span>
                </div>
              )}

              {aiError && (
                <div className="px-3 py-2 rounded border border-error/30 bg-error-container/40 text-xs text-on-error-container">
                  Gemini backend unavailable ({aiError}). Showing local deterministic projection.
                </div>
              )}

              {aiResponse && (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-tech text-[11px] text-secondary font-medium">
                        {aiResponse.aiAnswer.positionAnalysis.quadrant}
                      </span>
                      {aiResponse.source === 'deterministic-fallback' && (
                        <span className="font-mono-tech text-[10px] text-outline">
                          Add GEMINI_API_KEY in .env for live Gemini AI
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-on-surface leading-relaxed">
                      {aiResponse.aiAnswer.answer}
                    </p>
                  </div>

                  {/* Interactive 3-Position Projection Breakdown */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                    {(
                      [
                        {
                          stage: 1 as const,
                          label: 'Position 1',
                          text: aiResponse.aiAnswer.positionAnalysis.position1,
                        },
                        {
                          stage: 2 as const,
                          label: 'Position 2',
                          text: aiResponse.aiAnswer.positionAnalysis.position2,
                        },
                        {
                          stage: 3 as const,
                          label: 'Position 3',
                          text: aiResponse.aiAnswer.positionAnalysis.position3,
                        },
                      ] as const
                    ).map((item) => {
                      const isFocused =
                        isOrtho &&
                        (positionFilter === item.stage ||
                          (positionFilter === 'all' && activePosition3D === item.stage));
                      return (
                        <button
                          key={item.stage}
                          type="button"
                          onClick={() => {
                            if (isOrtho) {
                              handlePositionFilterChange(item.stage);
                            }
                          }}
                          disabled={!isOrtho}
                          title={
                            isOrtho
                              ? `Project ${item.label} in 2D & 3D viewports`
                              : item.label
                          }
                          className={`text-left p-2.5 rounded border transition-colors flex flex-col gap-1 ${
                            isOrtho ? 'cursor-pointer' : 'cursor-default'
                          } ${
                            isFocused
                              ? 'border-primary bg-surface-container-low/90'
                              : 'border-outline-variant bg-surface-container-lowest hover:border-primary/60'
                          }`}
                        >
                          <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-wider text-primary">
                            {item.label}
                          </span>
                          <span className="text-xs text-on-surface-variant leading-snug">
                            {item.text}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {aiResponse.aiAnswer.draftingChecklist.length > 0 && (
                    <div className="pt-2 border-t border-outline-variant/70 flex flex-col gap-1.5">
                      <span className="font-mono-tech text-[10px] uppercase tracking-wider text-on-surface-variant font-medium">
                        Drafting Checklist
                      </span>
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                        {aiResponse.aiAnswer.draftingChecklist.slice(0, 6).map((tip, idx) => (
                          <li
                            key={`${idx}-${tip.slice(0, 16)}`}
                            className="flex items-start gap-1.5 text-xs text-on-surface-variant"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                            <span>{tip}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Step-by-Step Construction Playback Deck */}
          <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={togglePlay}
                  className="px-3 py-1.5 rounded bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{isPlaying ? 'Pause' : 'Play Steps'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setActiveStep((s) => Math.max(1, s - 1));
                  }}
                  disabled={activeStep <= 1}
                  className="p-1.5 rounded border border-outline-variant text-on-surface hover:border-primary disabled:opacity-40 transition-colors cursor-pointer"
                  aria-label="Previous construction step"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setActiveStep((s) => Math.min(maxSteps, s + 1));
                  }}
                  disabled={activeStep >= maxSteps}
                  className="p-1.5 rounded border border-outline-variant text-on-surface hover:border-primary disabled:opacity-40 transition-colors cursor-pointer"
                  aria-label="Next construction step"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setActiveStep(maxSteps);
                  }}
                  className="px-2.5 py-1.5 rounded border border-outline-variant text-xs font-medium text-on-surface-variant hover:text-on-surface hover:border-primary transition-colors cursor-pointer inline-flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>Full View</span>
                </button>
              </div>

              {/* Step Selector Buttons */}
              <div className="flex items-center gap-1.5">
                {solved.steps.map((s) => (
                  <button
                    key={s.stepNumber}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setActiveStep(s.stepNumber);
                    }}
                    className={`w-7 h-7 rounded font-mono-tech text-xs font-medium border transition-colors cursor-pointer ${
                      activeStep === s.stepNumber
                        ? 'bg-primary text-on-primary border-primary'
                        : s.stepNumber < activeStep
                          ? 'bg-surface-container-low text-primary border-primary/40'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                    }`}
                  >
                    {s.stepNumber}
                  </button>
                ))}
              </div>
            </div>

            {currentStepInfo && (
              <div className="pt-2 border-t border-outline-variant flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display text-sm font-semibold text-on-surface">
                    Step {currentStepInfo.stepNumber} of {maxSteps}: {currentStepInfo.title}
                  </span>
                </div>
                <p className="text-sm text-on-surface-variant leading-relaxed">
                  {currentStepInfo.description}
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Right Zone: Parameters, Layers, Computed Specs & Export (4 cols) */}
        <aside className="lg:col-span-4 flex flex-col gap-4">
          {/* Parametric Sliders */}
          <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-outline-variant pb-2">
              <span className="font-mono-tech text-[11px] font-medium uppercase tracking-wider text-on-surface">
                Geometric Parameters
              </span>
              <button
                type="button"
                onClick={() => setParsedOverrides({})}
                className="font-mono-tech text-[11px] text-primary hover:underline cursor-pointer"
              >
                Reset
              </button>
            </div>

            {/* Projection Standard Toggle (when orthographic) */}
            {isOrtho && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-on-surface-variant">
                  Projection Standard
                </span>
                <div className="grid grid-cols-2 gap-1 p-1 bg-surface-container-low rounded border border-outline-variant">
                  <button
                    type="button"
                    onClick={() => setStandard('first-angle')}
                    className={`py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                      standard === 'first-angle'
                        ? 'bg-surface-container-lowest text-primary shadow-sm'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    First-Angle
                  </button>
                  <button
                    type="button"
                    onClick={() => setStandard('third-angle')}
                    className={`py-1.5 rounded text-xs font-medium transition-colors cursor-pointer ${
                      standard === 'third-angle'
                        ? 'bg-surface-container-lowest text-primary shadow-sm'
                        : 'text-on-surface-variant hover:text-on-surface'
                    }`}
                  >
                    Third-Angle
                  </button>
                </div>
              </div>
            )}

            {/* Solid Type Selector (for Solid & Isometric categories) */}
            {(activeProblem.category === 'solid' || activeProblem.category === 'isometric') && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-on-surface-variant">Solid Type</span>
                <div className="grid grid-cols-4 gap-1 p-1 bg-surface-container-low rounded border border-outline-variant">
                  {SOLID_KIND_OPTIONS.map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => handleSolidKindChange(opt.value)}
                      className={`py-1 px-1 rounded text-[11px] font-medium transition-colors cursor-pointer truncate ${
                        activeProblem.solidKind === opt.value
                          ? 'bg-surface-container-lowest text-primary shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Number of Sides Selector (3..12) for Polygonal Solids, Planes & Frustums */}
            {supportsCustomSides && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="font-medium text-on-surface-variant">Number of Sides</span>
                  <span className="font-mono-tech font-medium text-primary">
                    {activeProblem.shape === 'circle'
                      ? 'Circular'
                      : `${displaySides} · ${polygonNameFromSides(displaySides, false)}`}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleSidesChange(displaySides - 1)}
                    disabled={activeProblem.shape !== 'circle' && displaySides <= 3}
                    aria-label="Decrease number of sides"
                    className="p-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary hover:text-primary disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={3}
                    max={12}
                    value={displaySides}
                    aria-label="Number of base sides"
                    onChange={(e) => {
                      const val = parseInt(e.target.value, 10);
                      if (!Number.isNaN(val)) handleSidesChange(val);
                    }}
                    className="w-16 text-center py-1 px-2 rounded border border-outline-variant bg-surface font-mono-tech text-xs font-semibold text-on-surface focus:outline-none focus:border-primary"
                  />
                  <button
                    type="button"
                    onClick={() => handleSidesChange(displaySides + 1)}
                    disabled={activeProblem.shape !== 'circle' && displaySides >= 12}
                    aria-label="Increase number of sides"
                    className="p-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary hover:text-primary disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="range"
                    min={3}
                    max={12}
                    step={1}
                    value={displaySides}
                    aria-label="Slide number of sides"
                    onChange={(e) => handleSidesChange(Number(e.target.value))}
                    className="flex-1 accent-primary cursor-pointer min-w-0"
                  />
                </div>
              </div>
            )}

            {/* Base / Line Length */}
            <label className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-on-surface-variant">
                  {activeProblem.category === 'line'
                    ? 'True Length (L)'
                    : activeProblem.shape === 'circle'
                      ? 'Base Diameter'
                      : 'Base Side'}
                </span>
                <span className="font-mono-tech font-medium text-on-surface">
                  {activeProblem.baseSize} mm
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={100}
                step={1}
                value={activeProblem.baseSize}
                onChange={(e) =>
                  setParsedOverrides((p) => ({ ...p, baseSize: Number(e.target.value) }))
                }
                className="accent-primary cursor-pointer"
              />
            </label>

            {/* Top Base for Frustum */}
            {activeProblem.solidKind === 'frustum' && (
              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-on-surface-variant">Top Base Size</span>
                  <span className="font-mono-tech font-medium text-on-surface">
                    {activeProblem.topSize} mm
                  </span>
                </div>
                <input
                  type="range"
                  min={8}
                  max={Math.max(12, activeProblem.baseSize - 4)}
                  step={1}
                  value={activeProblem.topSize}
                  onChange={(e) =>
                    setParsedOverrides((p) => ({ ...p, topSize: Number(e.target.value) }))
                  }
                  className="accent-primary cursor-pointer"
                />
              </label>
            )}

            {/* Axis / Height */}
            {(activeProblem.category === 'solid' || activeProblem.category === 'isometric') &&
              activeProblem.solidKind !== 'cube' &&
              activeProblem.solidKind !== 'tetrahedron' && (
                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-on-surface-variant">Axis Height</span>
                    <span className="font-mono-tech font-medium text-on-surface">
                      {activeProblem.height} mm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={20}
                    max={100}
                    step={1}
                    value={activeProblem.height}
                    onChange={(e) =>
                      setParsedOverrides((p) => ({ ...p, height: Number(e.target.value) }))
                    }
                    className="accent-primary cursor-pointer"
                  />
                </label>
              )}

            {/* Line End A positions */}
            {activeProblem.category === 'line' && (
              <>
                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-on-surface-variant">End A above HP</span>
                    <span className="font-mono-tech font-medium text-on-surface">
                      {activeProblem.hA} mm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={40}
                    step={1}
                    value={activeProblem.hA}
                    onChange={(e) =>
                      setParsedOverrides((p) => ({ ...p, hA: Number(e.target.value) }))
                    }
                    className="accent-primary cursor-pointer"
                  />
                </label>
                <label className="flex flex-col gap-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-on-surface-variant">
                      End A in front of VP
                    </span>
                    <span className="font-mono-tech font-medium text-on-surface">
                      {activeProblem.dA} mm
                    </span>
                  </div>
                  <input
                    type="range"
                    min={5}
                    max={40}
                    step={1}
                    value={activeProblem.dA}
                    onChange={(e) =>
                      setParsedOverrides((p) => ({ ...p, dA: Number(e.target.value) }))
                    }
                    className="accent-primary cursor-pointer"
                  />
                </label>
              </>
            )}

            {/* Inclination to HP */}
            {isOrtho && (
              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-on-surface-variant">
                    Inclination to HP (θ)
                  </span>
                  <span className="font-mono-tech font-medium text-on-surface">
                    {activeProblem.thetaHP}°
                  </span>
                </div>
                <input
                  type="range"
                  min={activeProblem.category === 'line' ? 0 : 15}
                  max={activeProblem.category === 'solid' ? 90 : 80}
                  step={1}
                  value={activeProblem.thetaHP}
                  onChange={(e) => {
                    const nextTheta = Number(e.target.value);
                    setParsedOverrides((p) => {
                      const next: Partial<ParsedProblem> = { ...p, thetaHP: nextTheta };
                      if (
                        activeProblem.category === 'line' &&
                        nextTheta + activeProblem.phiVP >= 89
                      ) {
                        next.phiVP = Math.max(0, 86 - nextTheta);
                      }
                      return next;
                    });
                  }}
                  className="accent-primary cursor-pointer"
                />
              </label>
            )}

            {/* Inclination to VP */}
            {isOrtho && (
              <label className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-on-surface-variant">
                    Inclination to VP (φ)
                  </span>
                  <span className="font-mono-tech font-medium text-on-surface">
                    {activeProblem.phiVP}°
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={
                    activeProblem.category === 'line'
                      ? Math.max(0, 86 - activeProblem.thetaHP)
                      : 75
                  }
                  step={1}
                  value={activeProblem.phiVP}
                  onChange={(e) =>
                    setParsedOverrides((p) => ({ ...p, phiVP: Number(e.target.value) }))
                  }
                  className="accent-primary cursor-pointer"
                />
              </label>
            )}

            {/* Resting Condition for Planes & Solids */}
            {(activeProblem.category === 'plane' || activeProblem.category === 'solid') && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-on-surface-variant">
                  Resting Orientation
                </span>
                <div className="grid grid-cols-2 gap-1 p-1 bg-surface-container-low rounded border border-outline-variant">
                  {(['edge', 'corner'] as RestingCondition[]).map((cond) => (
                    <button
                      key={cond}
                      type="button"
                      onClick={() => setParsedOverrides((p) => ({ ...p, restingOn: cond }))}
                      className={`py-1.5 rounded text-xs font-medium capitalize transition-colors cursor-pointer ${
                        activeProblem.restingOn === cond ||
                        (cond === 'edge' && activeProblem.restingOn === 'base')
                          ? 'bg-surface-container-lowest text-primary shadow-sm'
                          : 'text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      {cond}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Computed Geometry Metrics */}
          <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 flex flex-col gap-3">
            <span className="font-mono-tech text-[11px] font-medium uppercase tracking-wider text-on-surface border-b border-outline-variant pb-2">
              Computed Measurements
            </span>
            <div className="grid grid-cols-2 gap-3">
              {solved.metrics.map((m) => (
                <div
                  key={m.label}
                  className="p-2.5 rounded bg-surface-container-low/70 border border-outline-variant flex flex-col gap-0.5"
                >
                  <span className="text-[11px] text-on-surface-variant">{m.label}</span>
                  <span className="font-mono-tech text-sm font-semibold text-on-surface">
                    {m.value} {m.unit || ''}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Layer Visibility + CAD Export */}
          <div className="bg-surface-container-lowest border border-outline-variant rounded-lg p-4 flex flex-col gap-4">
            <span className="font-mono-tech text-[11px] font-medium uppercase tracking-wider text-on-surface border-b border-outline-variant pb-2">
              Drafting Layers &amp; Export
            </span>

            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['construction', 'Construction'],
                  ['projectors', 'Projectors'],
                  ['hidden', 'Hidden Edges'],
                  ['sideView', 'Side View (SV)'],
                  ['dimensions', 'Dimensions'],
                  ['labels', 'Point Labels'],
                  ['rays3D', '3D Proj. Rays'],
                ] as [keyof LayerVisibility, string][]
              ).map(([key, label]) => (
                <label
                  key={key}
                  className="flex items-center gap-2 text-xs text-on-surface cursor-pointer select-none"
                >
                  <input
                    type="checkbox"
                    checked={layers[key]}
                    onChange={() => toggleLayer(key)}
                    className="accent-primary rounded cursor-pointer"
                  />
                  <span>{label}</span>
                </label>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-2 border-t border-outline-variant">
              <button
                type="button"
                onClick={() => exportAsSVG(solved, activeStep, layers)}
                className="px-3 py-2 rounded border border-outline-variant bg-surface-container-lowest hover:border-primary hover:text-primary text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export SVG</span>
              </button>
              <button
                type="button"
                onClick={() => exportAsDXF(solved, activeStep, layers)}
                className="px-3 py-2 rounded bg-primary-container text-on-primary-container hover:bg-primary hover:text-on-primary text-xs font-medium inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export DXF</span>
              </button>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
