import { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import {
  LayerVisibility,
  OrthographicViewFilter,
  PositionStageFilter,
  PrimitivePosTag,
  PrimitiveViewTag,
  SolvedProjection,
} from '../types/caed';

interface Viewport2DProps {
  solved: SolvedProjection;
  activeStep: number;
  layers: LayerVisibility;
  viewFilter?: OrthographicViewFilter;
  positionFilter?: PositionStageFilter;
}

export function Viewport2D({
  solved,
  activeStep,
  layers,
  viewFilter = 'all',
  positionFilter = 'all',
}: Viewport2DProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });

  const { lines, arcs, circles, labels, dimensions } = solved;
  const isOrtho = solved.problem.category !== 'isometric';

  useEffect(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, [
    solved.problem.rawPrompt,
    solved.problem.category,
    solved.problem.standard,
    viewFilter,
    positionFilter,
    layers.sideView,
  ]);

  const matchesFilter = useMemo(() => {
    return (
      id: string,
      view?: PrimitiveViewTag,
      pos?: PrimitivePosTag,
      layer?: string
    ): boolean => {
      if (!isOrtho) return true;

      const isSV = view === 'sv' || pos === 'sv';

      // Side View layer toggle (unless user explicitly isolates Side View)
      if (isSV && !layers.sideView && viewFilter !== 'sv') {
        return false;
      }

      // View Filter: Front (FV), Top (TV), Side (SV), or All
      if (viewFilter === 'sv') {
        if (!isSV) return false;
        // When isolating Side View alone, omit long horizontal projectors coming from Pos 3
        if (id.startsWith('sv-proj-tv-') || id.startsWith('sv-proj-fv-')) {
          return false;
        }
        return true;
      }

      if (viewFilter === 'fv') {
        if (isSV) return false;
        if (view === 'tv') return false;
        if (view === 'ref' && layer !== 'xy') return false;
      } else if (viewFilter === 'tv') {
        if (isSV) return false;
        if (view === 'fv') return false;
        if (view === 'ref' && layer !== 'xy') return false;
      }

      // Position Filter: Pos 1, Pos 2, Pos 3, or All
      if (positionFilter !== 'all') {
        if (isSV) return false;
        if (pos !== undefined && pos !== 'ref' && pos !== positionFilter) {
          return false;
        }
      }

      return true;
    };
  }, [isOrtho, layers.sideView, viewFilter, positionFilter]);

  // Filtered collections (across all steps for stable fitBounds, then step-filtered at render)
  const filteredLines = useMemo(
    () => lines.filter((l) => matchesFilter(l.id, l.view, l.pos, l.layer)),
    [lines, matchesFilter]
  );
  const filteredArcs = useMemo(
    () => arcs.filter((a) => matchesFilter(a.id, a.view, a.pos, a.layer)),
    [arcs, matchesFilter]
  );
  const filteredCircles = useMemo(
    () => circles.filter((c) => matchesFilter(c.id, c.view, c.pos, c.layer)),
    [circles, matchesFilter]
  );
  const filteredLabels = useMemo(
    () => labels.filter((t) => matchesFilter(t.id, t.view, t.pos)),
    [labels, matchesFilter]
  );
  const filteredDimensions = useMemo(
    () => dimensions.filter((d) => matchesFilter(d.id, d.view, d.pos)),
    [dimensions, matchesFilter]
  );

  // When isolating a single position (Pos 1 / Pos 2 / Pos 3), compute horizontal span of its geometry
  // so the XY axis line and auto-fit frame tightly center on that position.
  const isolatedPosSpan = useMemo(() => {
    if (!isOrtho || positionFilter === 'all' || viewFilter === 'sv') return null;
    let minX = Infinity;
    let maxX = -Infinity;
    for (const l of filteredLines) {
      if (l.layer === 'xy') continue;
      if (l.x1 < minX) minX = l.x1;
      if (l.x2 < minX) minX = l.x2;
      if (l.x1 > maxX) maxX = l.x1;
      if (l.x2 > maxX) maxX = l.x2;
    }
    if (!Number.isFinite(minX) || !Number.isFinite(maxX)) return null;
    return { minX: minX - 14, maxX: maxX + 14 };
  }, [isOrtho, positionFilter, viewFilter, filteredLines]);

  const fitBounds = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    const expand = (x: number, y: number) => {
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    };

    for (const l of filteredLines) {
      if (isolatedPosSpan && l.layer === 'xy' && l.y1 === 0 && l.y2 === 0) {
        expand(isolatedPosSpan.minX, 0);
        expand(isolatedPosSpan.maxX, 0);
        continue;
      }
      expand(l.x1, l.y1);
      expand(l.x2, l.y2);
    }
    for (const c of filteredCircles) {
      expand(c.cx - c.r, c.cy - c.r);
      expand(c.cx + c.r, c.cy + c.r);
    }
    for (const a of filteredArcs) {
      let diff = a.endAngle - a.startAngle;
      while (diff > 180) diff -= 360;
      while (diff < -180) diff += 360;
      for (let i = 0; i <= 8; i++) {
        const ang = ((a.startAngle + (diff * i) / 8) * Math.PI) / 180;
        expand(a.cx + a.r * Math.cos(ang), a.cy + a.r * Math.sin(ang));
      }
    }
    for (const d of filteredDimensions) {
      expand(d.x1, d.y1);
      expand(d.x2, d.y2);
      expand((d.x1 + d.x2) / 2, (d.y1 + d.y2) / 2 - 4);
    }
    for (const t of filteredLabels) {
      if (isolatedPosSpan && (t.id === 'lbl-x' || t.id === 'lbl-y' || t.id === 'lbl-y-main')) {
        continue;
      }
      const approxW = t.text.length * 2.2;
      if (t.align === 'end') {
        expand(t.x - approxW, t.y - 4);
        expand(t.x, t.y + 2);
      } else if (t.align === 'middle') {
        expand(t.x - approxW / 2, t.y - 4);
        expand(t.x + approxW / 2, t.y + 2);
      } else {
        expand(t.x, t.y - 4);
        expand(t.x + approxW, t.y + 2);
      }
    }

    if (!Number.isFinite(minX) || !Number.isFinite(minY)) {
      return solved.bounds;
    }

    const rawW = Math.max(40, maxX - minX);
    const rawH = Math.max(40, maxY - minY);
    const padX = Math.max(10, rawW * 0.08);
    const padTop = Math.max(10, rawH * 0.1);
    const padBottom = Math.max(20, rawH * 0.2);

    return {
      minX: minX - padX,
      maxX: maxX + padX,
      minY: minY - padTop,
      maxY: maxY + padBottom,
    };
  }, [
    filteredLines,
    filteredCircles,
    filteredArcs,
    filteredDimensions,
    filteredLabels,
    isolatedPosSpan,
    solved.bounds,
  ]);

  const baseW = Math.max(60, fitBounds.maxX - fitBounds.minX);
  const baseH = Math.max(60, fitBounds.maxY - fitBounds.minY);
  const vbW = baseW / zoom;
  const vbH = baseH / zoom;
  const cx = (fitBounds.minX + fitBounds.maxX) / 2 - pan.x;
  const cy = (fitBounds.minY + fitBounds.maxY) / 2 - pan.y;

  const viewBox = `${(cx - vbW / 2).toFixed(2)} ${(cy - vbH / 2).toFixed(2)} ${vbW.toFixed(2)} ${vbH.toFixed(2)}`;
  const strokeScale = Math.max(0.75, Math.min(1.85, Math.max(baseW, baseH) / 175));

  const isLayerShown = (layer: string) => {
    if (layer === 'hidden') return layers.hidden;
    if (layer === 'projector') return layers.projectors;
    if (layer === 'construction' || layer === 'locus') return layers.construction;
    return true;
  };

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    dragRef.current = { active: true, x: e.clientX, y: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.x;
    const dy = e.clientY - dragRef.current.y;
    dragRef.current.x = e.clientX;
    dragRef.current.y = e.clientY;
    const rect = e.currentTarget.getBoundingClientRect();
    const scale = Math.max(vbW / Math.max(1, rect.width), vbH / Math.max(1, rect.height));
    setPan((prev) => ({ x: prev.x + dx * scale, y: prev.y + dy * scale }));
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  const viewTagLabel =
    viewFilter === 'fv'
      ? 'Front View (FV)'
      : viewFilter === 'tv'
        ? 'Top View (TV)'
        : viewFilter === 'sv'
          ? 'Side View (SV)'
          : layers.sideView
            ? 'FV + TV + SV'
            : 'FV + TV';

  const posTagLabel = positionFilter === 'all' ? 'Pos 1–3' : `Position ${positionFilter}`;

  return (
    <div className="relative w-full h-full min-h-0 bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden flex flex-col">
      {/* Toolbar Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-outline-variant bg-surface-container-low/60 shrink-0 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono-tech text-[11px] font-medium text-on-surface uppercase tracking-wide truncate">
            {solved.problem.category === 'isometric'
              ? '2D Isometric Drawing (30° Tilt Axes)'
              : `2D ${viewTagLabel} · ${posTagLabel} · θ=${solved.problem.thetaHP}° φ=${solved.problem.phiVP}° (${solved.problem.standard === 'first-angle' ? '1st' : '3rd'} Angle)`}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(3.5, +(z + 0.25).toFixed(2)))}
            className="p-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-primary hover:border-primary transition-colors cursor-pointer"
            title="Zoom in"
            aria-label="Zoom in 2D canvas"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.5, +(z - 0.25).toFixed(2)))}
            className="p-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-primary hover:border-primary transition-colors cursor-pointer"
            title="Zoom out"
            aria-label="Zoom out 2D canvas"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetView}
            className="p-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-primary hover:border-primary transition-colors cursor-pointer"
            title="Reset view"
            aria-label="Fit 2D drawing to viewport"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Drafting SVG Area */}
      <div className="relative flex-1 min-h-0 overflow-hidden bg-drafting-grid">
        <svg
          className="w-full h-full block cursor-grab active:cursor-grabbing select-none touch-none"
          viewBox={viewBox}
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {/* Lines */}
          {filteredLines
            .filter((l) => l.step <= activeStep && isLayerShown(l.layer))
            .map((l) => {
              const isCurrentStep = l.step === activeStep;
              let stroke = '#131b2e';
              let strokeWidth = 0.7 * strokeScale;
              let dashArray: string | undefined;

              if (l.layer === 'visible') {
                stroke = isCurrentStep ? '#004ac6' : '#131b2e';
                strokeWidth = 0.95 * strokeScale;
              } else if (l.layer === 'hidden') {
                stroke = '#434655';
                strokeWidth = 0.55 * strokeScale;
                dashArray = `${(2.4 * strokeScale).toFixed(2)} ${(1.6 * strokeScale).toFixed(2)}`;
              } else if (l.layer === 'projector') {
                stroke = '#737686';
                strokeWidth = 0.32 * strokeScale;
                dashArray = `${(1.2 * strokeScale).toFixed(2)} ${(1.2 * strokeScale).toFixed(2)}`;
              } else if (l.layer === 'center' || l.layer === 'locus') {
                stroke = '#006780';
                strokeWidth = 0.45 * strokeScale;
                dashArray = `${(4.5 * strokeScale).toFixed(2)} ${(1.5 * strokeScale).toFixed(2)} ${(1.2 * strokeScale).toFixed(2)} ${(1.5 * strokeScale).toFixed(2)}`;
              } else if (l.layer === 'construction') {
                stroke = '#64748b';
                strokeWidth = 0.4 * strokeScale;
              } else if (l.layer === 'xy') {
                stroke = '#131b2e';
                strokeWidth = 0.7 * strokeScale;
              }

              const x1 =
                isolatedPosSpan && l.layer === 'xy' && l.y1 === 0 && l.y2 === 0
                  ? isolatedPosSpan.minX
                  : l.x1;
              const x2 =
                isolatedPosSpan && l.layer === 'xy' && l.y1 === 0 && l.y2 === 0
                  ? isolatedPosSpan.maxX
                  : l.x2;

              return (
                <line
                  key={l.id}
                  x1={x1}
                  y1={l.y1}
                  x2={x2}
                  y2={l.y2}
                  stroke={stroke}
                  strokeWidth={strokeWidth}
                  strokeDasharray={dashArray}
                  strokeLinecap="round"
                />
              );
            })}

          {/* Construction & Angle Arcs */}
          {filteredArcs
            .filter((a) => {
              if (a.step > activeStep) return false;
              if (a.layer === 'angle') return layers.dimensions;
              return layers.construction;
            })
            .map((a) => {
              const startRad = (a.startAngle * Math.PI) / 180;
              const endRad = (a.endAngle * Math.PI) / 180;
              const x1 = a.cx + a.r * Math.cos(startRad);
              const y1 = a.cy + a.r * Math.sin(startRad);
              const x2 = a.cx + a.r * Math.cos(endRad);
              const y2 = a.cy + a.r * Math.sin(endRad);
              let diff = a.endAngle - a.startAngle;
              while (diff > 180) diff -= 360;
              while (diff < -180) diff += 360;
              const sweep = diff >= 0 ? 1 : 0;
              const isAngle = a.layer === 'angle';

              return (
                <g key={a.id}>
                  <path
                    d={`M ${x1} ${y1} A ${a.r} ${a.r} 0 0 ${sweep} ${x2} ${y2}`}
                    fill="none"
                    stroke={isAngle ? '#973400' : '#006780'}
                    strokeWidth={(isAngle ? 0.55 : 0.4) * strokeScale}
                    strokeDasharray={
                      isAngle
                        ? undefined
                        : `${(1.8 * strokeScale).toFixed(2)} ${(1.4 * strokeScale).toFixed(2)}`
                    }
                  />
                  {isAngle && (
                    <>
                      <circle cx={x1} cy={y1} r={0.65 * strokeScale} fill="#973400" />
                      <circle cx={x2} cy={y2} r={0.65 * strokeScale} fill="#973400" />
                    </>
                  )}
                </g>
              );
            })}

          {/* Circles */}
          {filteredCircles
            .filter((c) => c.step <= activeStep && isLayerShown(c.layer))
            .map((c) => (
              <circle
                key={c.id}
                cx={c.cx}
                cy={c.cy}
                r={c.r}
                fill="none"
                stroke={c.layer === 'visible' ? '#004ac6' : '#737686'}
                strokeWidth={(c.layer === 'visible' ? 0.9 : 0.4) * strokeScale}
              />
            ))}

          {/* Dimensions */}
          {layers.dimensions &&
            filteredDimensions
              .filter((d) => d.step <= activeStep)
              .map((d) => {
                const mx = (d.x1 + d.x2) / 2;
                const my = (d.y1 + d.y2) / 2;
                return (
                  <g key={d.id}>
                    <line
                      x1={d.x1}
                      y1={d.y1}
                      x2={d.x2}
                      y2={d.y2}
                      stroke="#973400"
                      strokeWidth={0.35 * strokeScale}
                    />
                    <circle cx={d.x1} cy={d.y1} r={0.7 * strokeScale} fill="#973400" />
                    <circle cx={d.x2} cy={d.y2} r={0.7 * strokeScale} fill="#973400" />
                    <text
                      x={mx}
                      y={my - 1.6 * strokeScale}
                      fontFamily="JetBrains Mono, monospace"
                      fontSize={(3.4 * strokeScale).toFixed(2)}
                      fontWeight="500"
                      fill="#973400"
                      textAnchor="middle"
                    >
                      {d.label}
                    </text>
                  </g>
                );
              })}

          {/* Labels */}
          {layers.labels &&
            filteredLabels
              .filter((t) => {
                if (t.step > activeStep) return false;
                if (
                  isolatedPosSpan &&
                  (t.id === 'lbl-x' || t.id === 'lbl-y' || t.id === 'lbl-y-main')
                ) {
                  return false;
                }
                return true;
              })
              .map((t) => {
                const fill =
                  t.tone === 'angle'
                    ? '#973400'
                    : t.tone === 'primary'
                      ? '#004ac6'
                      : t.tone === 'secondary'
                        ? '#006780'
                        : t.tone === 'muted'
                          ? '#434655'
                          : '#131b2e';
                return (
                  <text
                    key={t.id}
                    x={t.x}
                    y={t.y}
                    fontFamily="JetBrains Mono, monospace"
                    fontSize={((t.tone === 'angle' ? 3.5 : 3.6) * strokeScale).toFixed(2)}
                    fontWeight={t.tone === 'primary' || t.tone === 'angle' ? '600' : '500'}
                    fill={fill}
                    textAnchor={t.align || 'start'}
                  >
                    {t.text}
                  </text>
                );
              })}
        </svg>

        {/* Bottom Legend */}
        <div className="absolute bottom-2 left-2 right-2 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
          <div className="px-2 py-1 rounded bg-surface-container-lowest/90 border border-outline-variant font-mono-tech text-[10px] text-on-surface-variant flex items-center gap-2.5">
            <span>Solid: Visible</span>
            <span aria-hidden="true">·</span>
            <span>Dashed: Hidden</span>
            <span aria-hidden="true">·</span>
            <span className="text-[#973400] font-medium">Amber Arc: Tilt Angle</span>
          </div>
          <span className="px-2 py-1 rounded bg-surface-container-lowest/90 border border-outline-variant font-mono-tech text-[10px] text-outline">
            Drag to pan · {Math.round(zoom * 100)}%
          </span>
        </div>
      </div>
    </div>
  );
}
