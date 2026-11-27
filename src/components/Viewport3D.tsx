import { useMemo, useRef, useState } from 'react';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { SolvedProjection, Vertex3D } from '../types/caed';

interface Viewport3DProps {
  solved: SolvedProjection;
  showRays: boolean;
  activePosition?: 1 | 2 | 3;
  onActivePositionChange?: (pos: 1 | 2 | 3) => void;
}

export function Viewport3D({
  solved,
  showRays,
  activePosition = 3,
  onActivePositionChange,
}: Viewport3DProps) {
  const [yaw, setYaw] = useState(38);
  const [pitch, setPitch] = useState(26);
  const [zoom, setZoom] = useState(1);
  const [wireframeOnly, setWireframeOnly] = useState(false);

  const dragRef = useRef<{ active: boolean; x: number; y: number }>({
    active: false,
    x: 0,
    y: 0,
  });

  const isOrtho = solved.problem.category !== 'isometric';
  const model3D =
    (isOrtho && solved.models3D ? solved.models3D[activePosition] : solved.model3D) ||
    solved.model3D;

  const r = Math.max(35, model3D.boundsRadius);
  const yawRad = (yaw * Math.PI) / 180;
  const pitchRad = (pitch * Math.PI) / 180;

  const sceneFrame = useMemo(() => {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = 0;
    let maxZ = 0;

    const addPt = (v: Vertex3D) => {
      if (v.x < minX) minX = v.x;
      if (v.x > maxX) maxX = v.x;
      if (v.y < minY) minY = v.y;
      if (v.y > maxY) maxY = v.y;
      if (v.z < minZ) minZ = v.z;
      if (v.z > maxZ) maxZ = v.z;
    };

    for (const v of model3D.vertices) addPt(v);
    for (const ray of model3D.projectionRays) {
      addPt(ray.from);
      addPt(ray.toHP);
      addPt(ray.toVP);
      if (ray.toPP) addPt(ray.toPP);
    }

    if (!Number.isFinite(minX)) {
      minX = -r * 0.5;
      maxX = r * 0.5;
      minY = -r * 0.5;
      maxY = r * 0.5;
      maxZ = r;
    }

    const pad = Math.max(10, r * 0.22);
    const vpY =
      model3D.projectionRays.length > 0
        ? Math.min(...model3D.projectionRays.map((ray) => ray.toVP.y))
        : minY - pad;
    const ppX =
      model3D.projectionRays.length > 0 && model3D.projectionRays[0].toPP
        ? Math.max(...model3D.projectionRays.map((ray) => ray.toPP?.x ?? maxX + pad))
        : maxX + pad;

    const planeMinX = minX - pad;
    const planeMaxX = Math.max(maxX + pad, ppX);
    const planeMaxY = Math.max(maxY + pad, vpY + pad * 2.5);
    const planeMaxZ = Math.max(maxZ + pad, pad * 2.5);

    const midX = (planeMinX + planeMaxX) / 2;
    const midY = (vpY + planeMaxY) / 2;
    const midZ = planeMaxZ / 2;

    const corners: Vertex3D[] = [
      { x: planeMinX, y: vpY, z: 0 },
      { x: planeMaxX, y: vpY, z: 0 },
      { x: planeMaxX, y: planeMaxY, z: 0 },
      { x: planeMinX, y: planeMaxY, z: 0 },
      { x: planeMinX, y: vpY, z: planeMaxZ },
      { x: planeMaxX, y: vpY, z: planeMaxZ },
      { x: planeMaxX, y: planeMaxY, z: planeMaxZ },
      { x: planeMinX, y: planeMaxY, z: planeMaxZ },
    ];

    const sceneRadius = Math.max(
      25,
      ...corners.map((c) => Math.hypot(c.x - midX, c.y - midY, c.z - midZ))
    );

    return {
      vpY,
      ppX,
      planeMinX,
      planeMaxX,
      planeMaxY,
      planeMaxZ,
      midX,
      midY,
      midZ,
      sceneRadius,
    };
  }, [model3D, r]);

  // Project 3D (x, y, z) where +z is up to SVG 2D (sx, sy) + depth
  const project = (v: Vertex3D) => {
    const cx = v.x - sceneFrame.midX;
    const cy = v.y - sceneFrame.midY;
    const cz = v.z - sceneFrame.midZ;
    // Rotate around Z by yaw
    const x1 = cx * Math.cos(yawRad) - cy * Math.sin(yawRad);
    const y1 = cx * Math.sin(yawRad) + cy * Math.cos(yawRad);
    // Tilt by pitch around X
    const z2 = cz * Math.cos(pitchRad) + y1 * Math.sin(pitchRad);
    const y2 = -cz * Math.sin(pitchRad) + y1 * Math.cos(pitchRad);
    const scale = (104 * zoom) / sceneFrame.sceneRadius;
    return {
      sx: x1 * scale,
      sy: -z2 * scale - 8,
      depth: y2,
    };
  };

  const resetOrbit = () => {
    setYaw(38);
    setPitch(26);
    setZoom(1);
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
    setYaw((prev) => prev - dx * 0.55);
    setPitch((prev) => Math.max(-65, Math.min(80, prev + dy * 0.45)));
  };

  const handlePointerUp = () => {
    dragRef.current.active = false;
  };

  // Reference Planes HP (z = 0), VP (y = sceneFrame.vpY), and Profile Plane PP (x = sceneFrame.ppX)
  const { planeMinX, planeMaxX, planeMaxY, planeMaxZ, vpY, ppX } = sceneFrame;
  const hpCorners = [
    { x: planeMinX, y: vpY, z: 0 },
    { x: planeMaxX, y: vpY, z: 0 },
    { x: planeMaxX, y: planeMaxY, z: 0 },
    { x: planeMinX, y: planeMaxY, z: 0 },
  ].map(project);

  const vpCorners = [
    { x: planeMinX, y: vpY, z: 0 },
    { x: planeMaxX, y: vpY, z: 0 },
    { x: planeMaxX, y: vpY, z: planeMaxZ },
    { x: planeMinX, y: vpY, z: planeMaxZ },
  ].map(project);

  const ppCorners = [
    { x: ppX, y: vpY, z: 0 },
    { x: ppX, y: planeMaxY, z: 0 },
    { x: ppX, y: planeMaxY, z: planeMaxZ },
    { x: ppX, y: vpY, z: planeMaxZ },
  ].map(project);

  const hpLabelPt = project({
    x: planeMinX + (planeMaxX - planeMinX) * 0.82,
    y: vpY + (planeMaxY - vpY) * 0.86,
    z: 0,
  });
  const vpLabelPt = project({
    x: planeMinX + (planeMaxX - planeMinX) * 0.14,
    y: vpY,
    z: planeMaxZ * 0.86,
  });
  const ppLabelPt = project({
    x: ppX,
    y: vpY + (planeMaxY - vpY) * 0.82,
    z: planeMaxZ * 0.86,
  });

  // Painter's algorithm sorted faces
  const projectedVerts = model3D.vertices.map(project);
  const sortedFaces = model3D.faces
    .map((f, idx) => {
      const avgDepth =
        f.indices.reduce((sum, vi) => sum + projectedVerts[vi].depth, 0) / f.indices.length;
      const pts = f.indices.map((vi) => projectedVerts[vi]);
      const a = model3D.vertices[f.indices[0]];
      const b = model3D.vertices[f.indices[1]];
      const c = model3D.vertices[f.indices[2]];
      const nx = (b.y - a.y) * (c.z - a.z) - (b.z - a.z) * (c.y - a.y);
      const ny = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
      const nz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
      const len = Math.hypot(nx, ny, nz) || 1;
      const light = Math.max(
        0.25,
        Math.min(1, ((nx * 0.4 + ny * 0.35 + nz * 0.85) / len) * 0.5 + 0.55)
      );
      return { idx, pts, avgDepth, light };
    })
    .sort((a, b) => a.avgDepth - b.avgDepth);

  return (
    <div className="relative w-full h-full min-h-0 bg-surface-container-lowest border border-outline-variant rounded-lg overflow-hidden flex flex-col">
      {/* Toolbar Header */}
      <div className="flex items-center justify-between px-3 py-2 border-b border-outline-variant bg-surface-container-low/60 shrink-0 gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono-tech text-[11px] font-medium text-on-surface uppercase tracking-wide truncate">
            {isOrtho ? `3D Pos ${activePosition} · HP/VP/PP` : '3D Interactive Model'}
          </span>
          {isOrtho && onActivePositionChange && (
            <div
              className="inline-flex items-center rounded border border-outline-variant bg-surface-container-lowest p-0.5 shrink-0"
              role="group"
              aria-label="Select 3D projection position"
            >
              {([1, 2, 3] as const).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => onActivePositionChange(pos)}
                  className={`px-1.5 py-0.5 rounded font-mono-tech text-[10px] font-medium transition-colors cursor-pointer ${
                    activePosition === pos
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:text-primary'
                  }`}
                  title={`Show Position ${pos} in 3D`}
                >
                  P{pos}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setWireframeOnly((w) => !w)}
            className={`px-2 py-1 rounded border text-[11px] font-mono-tech transition-colors cursor-pointer whitespace-nowrap ${
              wireframeOnly
                ? 'bg-primary text-on-primary border-primary'
                : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:text-primary'
            }`}
          >
            {wireframeOnly ? 'Wire' : 'Shaded'}
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.min(2.2, +(z + 0.2).toFixed(2)))}
            className="p-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-primary hover:border-primary transition-colors cursor-pointer"
            title="Zoom in 3D"
            aria-label="Zoom in 3D viewport"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.2).toFixed(2)))}
            className="p-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-primary hover:border-primary transition-colors cursor-pointer"
            title="Zoom out 3D"
            aria-label="Zoom out 3D viewport"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={resetOrbit}
            className="p-1.5 rounded border border-outline-variant bg-surface-container-lowest text-on-surface-variant hover:text-primary hover:border-primary transition-colors cursor-pointer"
            title="Reset 3D orbit"
            aria-label="Reset 3D camera angle"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Interactive 3D SVG Canvas */}
      <div className="relative flex-1 min-h-0 overflow-hidden bg-drafting-grid">
        <svg
          className="w-full h-full block cursor-grab active:cursor-grabbing select-none touch-none"
          viewBox="-150 -125 300 250"
          preserveAspectRatio="xMidYMid meet"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
        >
          {/* VP Plane (Front View) */}
          <polygon
            points={vpCorners.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' ')}
            fill="rgba(0, 74, 198, 0.05)"
            stroke="#c3c6d7"
            strokeWidth="0.9"
          />
          {/* PP Profile Plane (Side View) */}
          {isOrtho && (
            <polygon
              points={ppCorners.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' ')}
              fill="rgba(151, 52, 0, 0.04)"
              stroke="#c3c6d7"
              strokeWidth="0.8"
              strokeDasharray="3 2"
            />
          )}
          {/* HP Plane (Top View) */}
          <polygon
            points={hpCorners.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' ')}
            fill="rgba(0, 103, 128, 0.06)"
            stroke="#c3c6d7"
            strokeWidth="0.9"
          />
          {/* XY Hinge Line */}
          <line
            x1={hpCorners[0].sx}
            y1={hpCorners[0].sy}
            x2={hpCorners[1].sx}
            y2={hpCorners[1].sy}
            stroke="#131b2e"
            strokeWidth="1.2"
          />
          {/* X1Y1 Profile Hinge Line */}
          {isOrtho && (
            <line
              x1={ppCorners[0].sx}
              y1={ppCorners[0].sy}
              x2={ppCorners[3].sx}
              y2={ppCorners[3].sy}
              stroke="#434655"
              strokeWidth="0.9"
            />
          )}
          <text
            x={hpLabelPt.sx}
            y={hpLabelPt.sy}
            fontFamily="JetBrains Mono, monospace"
            fontSize="8"
            fill="#006780"
            textAnchor="middle"
          >
            HP (TV)
          </text>
          <text
            x={vpLabelPt.sx}
            y={vpLabelPt.sy}
            fontFamily="JetBrains Mono, monospace"
            fontSize="8"
            fill="#004ac6"
            textAnchor="middle"
          >
            VP (FV)
          </text>
          {isOrtho && (
            <text
              x={ppLabelPt.sx}
              y={ppLabelPt.sy}
              fontFamily="JetBrains Mono, monospace"
              fontSize="7.5"
              fill="#973400"
              textAnchor="middle"
            >
              PP (SV)
            </text>
          )}

          {/* Projection Rays onto HP, VP, and PP */}
          {showRays &&
            model3D.projectionRays.map((ray, i) => {
              const pFrom = project(ray.from);
              const pHP = project(ray.toHP);
              const pVP = project(ray.toVP);
              const pPP = ray.toPP && isOrtho ? project(ray.toPP) : null;
              return (
                <g key={`ray-${i}`}>
                  <line
                    x1={pFrom.sx}
                    y1={pFrom.sy}
                    x2={pHP.sx}
                    y2={pHP.sy}
                    stroke="#006780"
                    strokeWidth="0.7"
                    strokeDasharray="3 2.5"
                    opacity="0.7"
                  />
                  <circle cx={pHP.sx} cy={pHP.sy} r="1.7" fill="#006780" opacity="0.8" />
                  <line
                    x1={pFrom.sx}
                    y1={pFrom.sy}
                    x2={pVP.sx}
                    y2={pVP.sy}
                    stroke="#004ac6"
                    strokeWidth="0.7"
                    strokeDasharray="3 2.5"
                    opacity="0.6"
                  />
                  <circle cx={pVP.sx} cy={pVP.sy} r="1.7" fill="#004ac6" opacity="0.75" />
                  {pPP && (
                    <>
                      <line
                        x1={pFrom.sx}
                        y1={pFrom.sy}
                        x2={pPP.sx}
                        y2={pPP.sy}
                        stroke="#973400"
                        strokeWidth="0.6"
                        strokeDasharray="2.5 2.5"
                        opacity="0.48"
                      />
                      <circle cx={pPP.sx} cy={pPP.sy} r="1.5" fill="#973400" opacity="0.65" />
                    </>
                  )}
                </g>
              );
            })}

          {/* Shaded Solid Faces */}
          {!wireframeOnly &&
            sortedFaces.map((f) => {
              const lum = Math.round(218 + f.light * 30);
              const blue = Math.round(238 + f.light * 17);
              return (
                <polygon
                  key={`face-${f.idx}`}
                  points={f.pts.map((p) => `${p.sx.toFixed(1)},${p.sy.toFixed(1)}`).join(' ')}
                  fill={`rgba(${lum - 28}, ${lum - 10}, ${blue}, 0.78)`}
                  stroke="#004ac6"
                  strokeWidth="1.0"
                  strokeLinejoin="round"
                />
              );
            })}

          {/* Solid Edges (wireframe + axis) */}
          {model3D.edges.map((e, i) => {
            const pa = projectedVerts[e.a];
            const pb = projectedVerts[e.b];
            const isAxis = e.kind === 'axis';
            if (!wireframeOnly && !isAxis && model3D.faces.length > 0) {
              return null;
            }
            return (
              <line
                key={`e3-${i}`}
                x1={pa.sx}
                y1={pa.sy}
                x2={pb.sx}
                y2={pb.sy}
                stroke={isAxis ? '#973400' : '#004ac6'}
                strokeWidth={isAxis ? 1.1 : 1.8}
                strokeDasharray={isAxis ? '5 2 1.5 2' : undefined}
                strokeLinecap="round"
              />
            );
          })}

          {/* Vertex Markers for lines / labels */}
          {model3D.vertices.map((v, idx) => {
            if (!v.label) return null;
            const p = projectedVerts[idx];
            return (
              <g key={`v3-${idx}`}>
                <circle cx={p.sx} cy={p.sy} r="2.8" fill="#004ac6" />
                <text
                  x={p.sx + 5}
                  y={p.sy - 4}
                  fontFamily="JetBrains Mono, monospace"
                  fontSize="9"
                  fontWeight="600"
                  fill="#131b2e"
                >
                  {v.label}
                </text>
              </g>
            );
          })}
        </svg>

        {/* Bottom Orbit Hint */}
        <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between pointer-events-none">
          <span className="px-2 py-1 rounded bg-surface-container-lowest/90 border border-outline-variant font-mono-tech text-[10px] text-on-surface-variant">
            Yaw {Math.round(((yaw % 360) + 360) % 360)}° · Pitch {Math.round(pitch)}°
          </span>
          <span className="px-2 py-1 rounded bg-surface-container-lowest/90 border border-outline-variant font-mono-tech text-[10px] text-outline">
            Drag to orbit 3D
          </span>
        </div>
      </div>
    </div>
  );
}
