import {
  ComputedMetric,
  ConstructionStep,
  DrawingArc,
  DrawingCircle,
  DrawingDimension,
  DrawingLabel,
  DrawingLine,
  Edge3D,
  Face3D,
  Model3D,
  ParsedProblem,
  Point2D,
  PrimitivePosTag,
  PrimitiveViewTag,
  SolvedProjection,
  Vertex3D,
} from '../types/caed';
import { polygonNameFromSides } from './parser';

const DEG = Math.PI / 180;

function toRad(deg: number): number {
  return deg * DEG;
}

function toDeg(rad: number): number {
  return rad / DEG;
}

function fmt(n: number, digits = 1): string {
  return Number.isFinite(n) ? n.toFixed(digits) : '0.0';
}

function mapFV(z: number, standard: ParsedProblem['standard']): number {
  return standard === 'first-angle' ? -z : z;
}

function mapTV(d: number, standard: ParsedProblem['standard']): number {
  return standard === 'first-angle' ? d : -d;
}

function resolveSideCount(shape: ParsedProblem['shape'], sides?: number): number {
  if (shape === 'circle') return 24;
  if (typeof sides === 'number' && sides >= 3 && sides <= 12) {
    return Math.round(sides);
  }
  switch (shape) {
    case 'triangle':
      return 3;
    case 'square':
      return 4;
    case 'pentagon':
      return 5;
    case 'hexagon':
      return 6;
    default:
      return 6;
  }
}

function buildRegularPolygon2D(
  shape: ParsedProblem['shape'],
  sides: number,
  size: number,
  restingOn: ParsedProblem['restingOn']
): Point2D[] {
  const n = resolveSideCount(shape, sides);
  const radius = shape === 'circle' ? size / 2 : size / (2 * Math.sin(Math.PI / n));

  // Orient so right-most edge is vertical if restingOn === 'edge',
  // or right-most vertex is on x = +radius if restingOn === 'corner'
  const startAngle = restingOn === 'corner' ? 0 : -Math.PI / n;

  const pts: Point2D[] = [];
  for (let i = 0; i < n; i++) {
    const a = startAngle + (i * 2 * Math.PI) / n;
    pts.push({
      x: radius * Math.cos(a),
      y: radius * Math.sin(a),
    });
  }
  return pts;
}

function computeBounds(
  lines: DrawingLine[],
  circles: DrawingCircle[],
  labels: DrawingLabel[]
): { minX: number; maxX: number; minY: number; maxY: number } {
  let minX = -30;
  let maxX = 120;
  let minY = -60;
  let maxY = 60;

  const expand = (x: number, y: number) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };

  for (const l of lines) {
    expand(l.x1, l.y1);
    expand(l.x2, l.y2);
  }
  for (const c of circles) {
    expand(c.cx - c.r, c.cy - c.r);
    expand(c.cx + c.r, c.cy + c.r);
  }
  for (const t of labels) {
    expand(t.x, t.y);
  }

  return {
    minX: minX - 24,
    maxX: maxX + 28,
    minY: minY - 24,
    maxY: maxY + 24,
  };
}

function addTiltAngleIndicator(
  arcs: DrawingArc[],
  labels: DrawingLabel[],
  opts: {
    id: string;
    cx: number;
    cy: number;
    r: number;
    startAngleDeg: number;
    endAngleDeg: number;
    text: string;
    step: number;
    view: PrimitiveViewTag;
    pos: PrimitivePosTag;
    labelPad?: number;
  }
) {
  let diff = opts.endAngleDeg - opts.startAngleDeg;
  while (diff > 180) diff -= 360;
  while (diff < -180) diff += 360;
  if (Math.abs(diff) < 1.5) return;

  arcs.push({
    id: `arc-${opts.id}`,
    cx: opts.cx,
    cy: opts.cy,
    r: opts.r,
    startAngle: opts.startAngleDeg,
    endAngle: opts.endAngleDeg,
    layer: 'angle',
    step: opts.step,
    view: opts.view,
    pos: opts.pos,
  });

  const midRad = toRad(opts.startAngleDeg + diff / 2);
  const pad = opts.labelPad ?? 5.5;
  const lx = opts.cx + (opts.r + pad) * Math.cos(midRad);
  const ly = opts.cy + (opts.r + pad) * Math.sin(midRad) + 1.2;
  const cosM = Math.cos(midRad);
  const align: DrawingLabel['align'] = cosM > 0.25 ? 'start' : cosM < -0.25 ? 'end' : 'middle';

  labels.push({
    id: `lbl-${opts.id}`,
    x: lx,
    y: ly,
    text: opts.text,
    align,
    tone: 'angle',
    step: opts.step,
    view: opts.view,
    pos: opts.pos,
  });
}

function buildModel3DFromVerts(
  rawVerts: Vertex3D[],
  faces: Face3D[],
  edges: Edge3D[],
  rayCountLimit: number,
  stride = 1
): Model3D {
  const activeSlice = rawVerts.slice(0, Math.max(1, rayCountLimit));
  const fcx = activeSlice.reduce((a, v) => a + v.x, 0) / activeSlice.length;
  const fcy = activeSlice.reduce((a, v) => a + v.y, 0) / activeSlice.length;

  const vertices: Vertex3D[] = rawVerts.map((v) => ({
    x: v.x - fcx,
    y: v.y - fcy,
    z: v.z,
    label: v.label,
  }));

  const xs = vertices.map((v) => v.x);
  const ys = vertices.map((v) => v.y);
  const zs = vertices.map((v) => v.z);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const maxZ = Math.max(0, ...zs);

  const vpY = minY - 14;
  const ppX = maxX + 14;

  const projectionRays = vertices
    .slice(0, rayCountLimit)
    .filter((_, idx) => idx % stride === 0)
    .map((v) => ({
      from: v,
      toHP: { x: v.x, y: v.y, z: 0 },
      toVP: { x: v.x, y: vpY, z: v.z },
      toPP: { x: ppX, y: v.y, z: v.z },
    }));

  const span = Math.max(maxX - minX, maxY - minY, maxZ, 36);

  return {
    vertices,
    faces,
    edges,
    projectionRays,
    boundsRadius: span * 0.85,
  };
}

function solveLineProblem(problem: ParsedProblem): SolvedProjection {
  const { baseSize: L, hA, dA, thetaHP: theta, phiVP: phi, standard } = problem;
  const xA = 20;

  const dZ = L * Math.sin(toRad(theta));
  const dY = L * Math.sin(toRad(phi));
  const dxSq = Math.max(0, (L * Math.cos(toRad(theta))) ** 2 - dY ** 2);
  const dX = Math.sqrt(dxSq);

  const fvLen = Math.hypot(dX, dZ);
  const tvLen = Math.hypot(dX, dY);
  const svLen = Math.hypot(dY, dZ);
  const alphaDeg = toDeg(Math.atan2(dZ, Math.max(0.001, dX)));
  const betaDeg = toDeg(Math.atan2(dY, Math.max(0.001, dX)));

  const fvAY = mapFV(hA, standard);
  const tvAY = mapTV(dA, standard);

  const b1x = xA + L * Math.cos(toRad(theta));
  const b1yFV = mapFV(hA + dZ, standard);
  const b1yTV = tvAY;

  const b2x = xA + L * Math.cos(toRad(phi));
  const b2yTV = mapTV(dA + dY, standard);
  const b2yFV = fvAY;

  const bx = xA + dX;
  const byFV = b1yFV;
  const byTV = b2yTV;

  const maxMainX = Math.max(b1x, b2x, bx) + 26;
  const x1y1X = maxMainX + 12;
  const maxYDepth = dA + dY;
  const maxZHeight = hA + dZ;
  const mitreLen = maxYDepth + 14;
  const svRightX = x1y1X + mitreLen + 10;

  const lines: DrawingLine[] = [];
  const arcs: DrawingArc[] = [];
  const circles: DrawingCircle[] = [];
  const labels: DrawingLabel[] = [];
  const dimensions: DrawingDimension[] = [];

  // Step 1: XY Reference line & End A projections
  lines.push({ id: 'xy-main', x1: -10, y1: 0, x2: maxMainX, y2: 0, layer: 'xy', step: 1, view: 'ref', pos: 'ref' });
  lines.push({ id: 'xy-sv-ext', x1: maxMainX, y1: 0, x2: svRightX, y2: 0, layer: 'xy', step: 6, view: 'sv', pos: 'sv' });
  lines.push({ id: 'proj-a', x1: xA, y1: fvAY, x2: xA, y2: tvAY, layer: 'projector', step: 1, view: 'ref', pos: 'ref' });
  lines.push({ id: 'locus-a-vp', x1: xA - 8, y1: fvAY, x2: maxMainX - 8, y2: fvAY, layer: 'construction', step: 1, view: 'fv', pos: 1 });
  lines.push({ id: 'locus-a-hp', x1: xA - 8, y1: tvAY, x2: maxMainX - 8, y2: tvAY, layer: 'construction', step: 1, view: 'tv', pos: 1 });

  labels.push({ id: 'lbl-x', x: -14, y: 3, text: 'X', align: 'end', tone: 'ink', step: 1, view: 'ref', pos: 'ref' });
  labels.push({ id: 'lbl-y-main', x: maxMainX + 3, y: -3, text: 'Y', align: 'start', tone: 'ink', step: 1, view: 'ref', pos: 'ref' });
  labels.push({
    id: 'lbl-vp',
    x: -6,
    y: mapFV(12, standard),
    text: standard === 'first-angle' ? 'VP (FV)' : 'HP (TV)',
    align: 'start',
    tone: 'muted',
    step: 1,
    view: standard === 'first-angle' ? 'fv' : 'tv',
    pos: 'ref',
  });
  labels.push({
    id: 'lbl-hp',
    x: -6,
    y: mapTV(12, standard),
    text: standard === 'first-angle' ? 'HP (TV)' : 'VP (FV)',
    align: 'start',
    tone: 'muted',
    step: 1,
    view: standard === 'first-angle' ? 'tv' : 'fv',
    pos: 'ref',
  });
  labels.push({ id: 'lbl-ap', x: xA - 4, y: fvAY - 4, text: "a'", align: 'end', tone: 'primary', step: 1, view: 'fv', pos: 'ref' });
  labels.push({ id: 'lbl-a', x: xA - 4, y: tvAY + 7, text: 'a', align: 'end', tone: 'primary', step: 1, view: 'tv', pos: 'ref' });

  dimensions.push({ id: 'dim-ha', x1: xA - 12, y1: 0, x2: xA - 12, y2: fvAY, label: `${fmt(hA, 0)}`, offset: 0, step: 1, view: 'fv', pos: 1 });
  dimensions.push({ id: 'dim-da', x1: xA - 12, y1: 0, x2: xA - 12, y2: tvAY, label: `${fmt(dA, 0)}`, offset: 0, step: 1, view: 'tv', pos: 1 });

  // Step 2 (Pos 1): True length line at theta to HP & Locus of B in VP
  lines.push({ id: 'tl-hp', x1: xA, y1: fvAY, x2: b1x, y2: b1yFV, layer: 'construction', step: 2, view: 'fv', pos: 1 });
  lines.push({ id: 'tl-hp-tv', x1: xA, y1: tvAY, x2: b1x, y2: b1yTV, layer: 'construction', step: 2, view: 'tv', pos: 1 });
  lines.push({ id: 'proj-b1', x1: b1x, y1: b1yFV, x2: b1x, y2: b1yTV, layer: 'projector', step: 2, view: 'ref', pos: 1 });
  lines.push({ id: 'locus-b-vp', x1: xA, y1: b1yFV, x2: maxMainX - 8, y2: b1yFV, layer: 'locus', step: 2, view: 'fv', pos: 1 });
  labels.push({ id: 'lbl-b1p', x: b1x + 3, y: b1yFV - 4, text: "b₁'", align: 'start', tone: 'secondary', step: 2, view: 'fv', pos: 1 });
  labels.push({ id: 'lbl-b1', x: b1x + 3, y: b1yTV + 6, text: 'b₁', align: 'start', tone: 'secondary', step: 2, view: 'tv', pos: 1 });
  labels.push({ id: 'lbl-loc-vp', x: maxMainX - 6, y: b1yFV - 4, text: "Locus of b'", align: 'end', tone: 'muted', step: 2, view: 'fv', pos: 1 });

  // Step 3 (Pos 2): True length line at phi to VP & Locus of B in HP
  lines.push({ id: 'tl-vp', x1: xA, y1: tvAY, x2: b2x, y2: b2yTV, layer: 'construction', step: 3, view: 'tv', pos: 2 });
  lines.push({ id: 'tl-vp-fv', x1: xA, y1: fvAY, x2: b2x, y2: b2yFV, layer: 'construction', step: 3, view: 'fv', pos: 2 });
  lines.push({ id: 'proj-b2', x1: b2x, y1: b2yTV, x2: b2x, y2: b2yFV, layer: 'projector', step: 3, view: 'ref', pos: 2 });
  lines.push({ id: 'locus-b-hp', x1: xA, y1: b2yTV, x2: maxMainX - 8, y2: b2yTV, layer: 'locus', step: 3, view: 'tv', pos: 2 });
  labels.push({ id: 'lbl-b2', x: b2x + 3, y: b2yTV + 7, text: 'b₂', align: 'start', tone: 'secondary', step: 3, view: 'tv', pos: 2 });
  labels.push({ id: 'lbl-b2p', x: b2x + 3, y: b2yFV - 4, text: "b₂'", align: 'start', tone: 'secondary', step: 3, view: 'fv', pos: 2 });
  labels.push({ id: 'lbl-loc-hp', x: maxMainX - 6, y: b2yTV + 8, text: 'Locus of b', align: 'end', tone: 'muted', step: 3, view: 'tv', pos: 2 });

  // Step 4: Arcs of rotation to locate b and b'
  const rTV = Math.hypot(b1x - xA, b1yTV - tvAY);
  const rFV = Math.hypot(b2x - xA, b2yFV - fvAY);
  const startTV = toDeg(Math.atan2(b1yTV - tvAY, b1x - xA));
  const endTV = toDeg(Math.atan2(byTV - tvAY, bx - xA));
  const startFV = toDeg(Math.atan2(b2yFV - fvAY, b2x - xA));
  const endFV = toDeg(Math.atan2(byFV - fvAY, bx - xA));

  arcs.push({ id: 'arc-tv', cx: xA, cy: tvAY, r: rTV, startAngle: startTV, endAngle: endTV, layer: 'construction', step: 4, view: 'tv', pos: 3 });
  arcs.push({ id: 'arc-fv', cx: xA, cy: fvAY, r: rFV, startAngle: startFV, endAngle: endFV, layer: 'construction', step: 4, view: 'fv', pos: 3 });
  lines.push({ id: 'proj-b', x1: bx, y1: byFV, x2: bx, y2: byTV, layer: 'projector', step: 4, view: 'ref', pos: 3 });

  // Step 5 (Pos 3): Final Front View & Top View + Labels
  lines.push({ id: 'final-fv', x1: xA, y1: fvAY, x2: bx, y2: byFV, layer: 'visible', step: 5, view: 'fv', pos: 3 });
  lines.push({ id: 'final-tv', x1: xA, y1: tvAY, x2: bx, y2: byTV, layer: 'visible', step: 5, view: 'tv', pos: 3 });
  labels.push({ id: 'lbl-bp', x: bx - 3, y: byFV - 5, text: "b'", align: 'end', tone: 'primary', step: 5, view: 'fv', pos: 3 });
  labels.push({ id: 'lbl-b', x: bx - 3, y: byTV + 8, text: 'b', align: 'end', tone: 'primary', step: 5, view: 'tv', pos: 3 });

  // Tilt angle indicators for Line AB in FV (θ, α) and TV (φ, β)
  const angTheta = toDeg(Math.atan2(b1yFV - fvAY, b1x - xA));
  const angPhi = toDeg(Math.atan2(b2yTV - tvAY, b2x - xA));
  const angAlpha = toDeg(Math.atan2(byFV - fvAY, bx - xA));
  const angBeta = toDeg(Math.atan2(byTV - tvAY, bx - xA));

  addTiltAngleIndicator(arcs, labels, {
    id: 'line-theta',
    cx: xA,
    cy: fvAY,
    r: Math.min(18, L * 0.28),
    startAngleDeg: 0,
    endAngleDeg: angTheta,
    text: `θ=${fmt(theta, 0)}°`,
    step: 2,
    view: 'fv',
    pos: 1,
    labelPad: 4,
  });
  addTiltAngleIndicator(arcs, labels, {
    id: 'line-phi',
    cx: xA,
    cy: tvAY,
    r: Math.min(18, L * 0.28),
    startAngleDeg: 0,
    endAngleDeg: angPhi,
    text: `φ=${fmt(phi, 0)}°`,
    step: 3,
    view: 'tv',
    pos: 2,
    labelPad: 4,
  });
  if (Math.abs(alphaDeg - theta) > 2.5) {
    addTiltAngleIndicator(arcs, labels, {
      id: 'line-alpha',
      cx: xA,
      cy: fvAY,
      r: Math.min(28, L * 0.44),
      startAngleDeg: 0,
      endAngleDeg: angAlpha,
      text: `α=${fmt(alphaDeg, 1)}°`,
      step: 5,
      view: 'fv',
      pos: 3,
      labelPad: 4,
    });
  }
  if (Math.abs(betaDeg - phi) > 2.5) {
    addTiltAngleIndicator(arcs, labels, {
      id: 'line-beta',
      cx: xA,
      cy: tvAY,
      r: Math.min(28, L * 0.44),
      startAngleDeg: 0,
      endAngleDeg: angBeta,
      text: `β=${fmt(betaDeg, 1)}°`,
      step: 5,
      view: 'tv',
      pos: 3,
      labelPad: 4,
    });
  }

  dimensions.push({
    id: 'dim-tl',
    x1: xA,
    y1: fvAY,
    x2: b1x,
    y2: b1yFV,
    label: `TL ${fmt(L, 0)}`,
    offset: -8,
    step: 5,
    view: 'fv',
    pos: 1,
  });

  // Step 6: Side View (Profile View a''b'') across X₁Y₁ via 45° Mitre Line
  const svAx = x1y1X + dA;
  const svBx = x1y1X + dA + dY;
  lines.push({
    id: 'x1y1',
    x1: x1y1X,
    y1: mapFV(maxZHeight + 14, standard),
    x2: x1y1X,
    y2: mapTV(maxYDepth + 14, standard),
    layer: 'xy',
    step: 6,
    view: 'sv',
    pos: 'sv',
  });
  lines.push({
    id: 'mitre-45',
    x1: x1y1X,
    y1: 0,
    x2: x1y1X + mitreLen,
    y2: mapTV(mitreLen, standard),
    layer: 'construction',
    step: 6,
    view: 'sv',
    pos: 'sv',
  });
  // Projectors for A -> a'' and B -> b''
  lines.push({ id: 'sv-proj-a-tv', x1: xA, y1: tvAY, x2: svAx, y2: tvAY, layer: 'projector', step: 6, view: 'sv', pos: 'sv' });
  lines.push({ id: 'sv-proj-a-up', x1: svAx, y1: tvAY, x2: svAx, y2: fvAY, layer: 'projector', step: 6, view: 'sv', pos: 'sv' });
  lines.push({ id: 'sv-proj-a-fv', x1: xA, y1: fvAY, x2: svAx, y2: fvAY, layer: 'projector', step: 6, view: 'sv', pos: 'sv' });

  lines.push({ id: 'sv-proj-b-tv', x1: bx, y1: byTV, x2: svBx, y2: byTV, layer: 'projector', step: 6, view: 'sv', pos: 'sv' });
  lines.push({ id: 'sv-proj-b-up', x1: svBx, y1: byTV, x2: svBx, y2: byFV, layer: 'projector', step: 6, view: 'sv', pos: 'sv' });
  lines.push({ id: 'sv-proj-b-fv', x1: bx, y1: byFV, x2: svBx, y2: byFV, layer: 'projector', step: 6, view: 'sv', pos: 'sv' });

  lines.push({ id: 'final-sv', x1: svAx, y1: fvAY, x2: svBx, y2: byFV, layer: 'visible', step: 6, view: 'sv', pos: 'sv' });

  labels.push({ id: 'lbl-x1', x: x1y1X, y: mapFV(maxZHeight + 17, standard), text: 'X₁', align: 'middle', tone: 'ink', step: 6, view: 'sv', pos: 'sv' });
  labels.push({ id: 'lbl-y1', x: x1y1X, y: mapTV(maxYDepth + 18, standard), text: 'Y₁', align: 'middle', tone: 'ink', step: 6, view: 'sv', pos: 'sv' });
  labels.push({ id: 'lbl-45', x: x1y1X + 12, y: mapTV(7, standard), text: '45°', align: 'start', tone: 'muted', step: 6, view: 'sv', pos: 'sv' });
  labels.push({ id: 'lbl-sv-hdr', x: x1y1X + mitreLen * 0.5, y: mapFV(maxZHeight + 17, standard), text: 'SIDE VIEW (SV)', align: 'middle', tone: 'secondary', step: 6, view: 'sv', pos: 'sv' });
  labels.push({ id: 'lbl-app', x: svAx - 3, y: fvAY - 4, text: 'a"', align: 'end', tone: 'primary', step: 6, view: 'sv', pos: 'sv' });
  labels.push({ id: 'lbl-bpp', x: svBx + 3, y: byFV - 4, text: 'b"', align: 'start', tone: 'primary', step: 6, view: 'sv', pos: 'sv' });

  const steps: ConstructionStep[] = [
    {
      stepNumber: 1,
      title: 'Draw XY Line & Locate End A',
      description: `Mark reference line XY. Plot front view a' at ${hA} mm from XY in VP and top view a at ${dA} mm from XY in HP.`,
    },
    {
      stepNumber: 2,
      title: 'Position 1 — True Length at θ to HP',
      description: `Assume line parallel to VP: draw a'b₁' = ${L} mm at θ = ${theta}° to XY. Draw Locus of b' through b₁' and project down to b₁.`,
    },
    {
      stepNumber: 3,
      title: 'Position 2 — True Length at φ to VP',
      description: `Assume line parallel to HP: draw ab₂ = ${L} mm at φ = ${phi}° to XY. Draw Locus of b through b₂ and project up to b₂'.`,
    },
    {
      stepNumber: 4,
      title: 'Rotate Apparent Lengths to Loci',
      description: `With center a and radius ab₁, swing an arc to cut Locus of b at b. Swing a'b₂' from a' to cut Locus of b' at b'.`,
    },
    {
      stepNumber: 5,
      title: 'Position 3 — Final Front & Top Views',
      description: `Join a'b' (Front View, α = ${fmt(alphaDeg)}°) and ab (Top View, β = ${fmt(betaDeg)}°). Verify b'b forms a vertical projector.`,
    },
    {
      stepNumber: 6,
      title: 'Project Side View (a"b") via 45° Mitre Line',
      description: `Draw profile reference line X₁Y₁ and a 45° mitre line. Transfer depths from Top View (a, b) and elevations from Front View (a', b') to obtain Side View a"b" (${fmt(svLen)} mm).`,
    },
  ];

  // 3D Models for Pos 1 (parallel to VP), Pos 2 (parallel to HP), and Pos 3 (final AB)
  const makeLineModel = (endBx: number, endBy: number, endBz: number, labelB: string): Model3D => {
    const pA: Vertex3D = { x: 0, y: dA, z: hA, label: 'A' };
    const pB: Vertex3D = { x: endBx, y: endBy, z: endBz, label: labelB };
    return buildModel3DFromVerts([pA, pB], [], [{ a: 0, b: 1, kind: 'visible' }], 2, 1);
  };

  const modelPos1 = makeLineModel(L * Math.cos(toRad(theta)), dA, hA + dZ, 'B₁');
  const modelPos2 = makeLineModel(L * Math.cos(toRad(phi)), dA + dY, hA, 'B₂');
  const modelPos3 = makeLineModel(dX, dA + dY, hA + dZ, 'B');

  const metrics: ComputedMetric[] = [
    { label: 'True Length', value: fmt(L, 1), unit: 'mm' },
    { label: 'FV / TV Len', value: `${fmt(fvLen, 1)} / ${fmt(tvLen, 1)}`, unit: 'mm' },
    { label: 'Side View Len', value: fmt(svLen, 1), unit: 'mm' },
    { label: 'Apparent α / β', value: `${fmt(alphaDeg, 1)}° / ${fmt(betaDeg, 1)}°` },
  ];

  return {
    problem,
    bounds: computeBounds(lines, circles, labels),
    xyLineY: 0,
    lines,
    arcs,
    circles,
    labels,
    dimensions,
    steps,
    metrics,
    model3D: modelPos3,
    models3D: {
      1: modelPos1,
      2: modelPos2,
      3: modelPos3,
    },
  };
}

function solvePlaneProblem(problem: ParsedProblem): SolvedProjection {
  const { shape, sides, baseSize, restingOn, thetaHP, phiVP, standard } = problem;
  const basePts = buildRegularPolygon2D(shape, sides, baseSize, restingOn);
  const n = basePts.length;
  const isCircle = shape === 'circle';
  const sideCount = resolveSideCount(shape, sides);

  const minX = Math.min(...basePts.map((p) => p.x));
  const maxX = Math.max(...basePts.map((p) => p.x));
  const minY = Math.min(...basePts.map((p) => p.y));
  const maxY = Math.max(...basePts.map((p) => p.y));
  const width = maxX - minX;
  const offsetY = 18 - minY;

  // Position 1: True shape flat on HP
  const s1X = 16 - minX;
  const s1Verts: Vertex3D[] = basePts.map((p) => ({
    x: p.x + s1X,
    y: p.y + offsetY,
    z: 0,
  }));

  // Position 2: Surface inclined at thetaHP to HP
  const s2X = 16 + width + 30;
  const tilt = toRad(thetaHP);
  const s2VertsLocal: Vertex3D[] = basePts.map((p) => {
    const dx = p.x - minX;
    return {
      x: dx * Math.cos(tilt),
      y: p.y + offsetY,
      z: dx * Math.sin(tilt),
    };
  });
  const s2Verts: Vertex3D[] = s2VertsLocal.map((v) => ({
    x: s2X + v.x,
    y: v.y,
    z: v.z,
  }));

  // Position 3: Rotate Position 2 in HP by phiVP (always generated for 3-position view)
  const s2MaxX = Math.max(...s2Verts.map((v) => v.x));
  const phiRad = toRad(phiVP);
  const s2Center = {
    x: s2VertsLocal.reduce((a, v) => a + v.x, 0) / n,
    y: s2VertsLocal.reduce((a, v) => a + v.y, 0) / n,
  };
  const s3VertsLocal: Vertex3D[] = s2VertsLocal.map((v) => {
    const rx = v.x - s2Center.x;
    const ry = v.y - s2Center.y;
    return {
      x: s2Center.x + rx * Math.cos(phiRad) - ry * Math.sin(phiRad),
      y: s2Center.y + rx * Math.sin(phiRad) + ry * Math.cos(phiRad),
      z: v.z,
    };
  });
  const minS3Y = Math.min(...s3VertsLocal.map((v) => v.y));
  const shiftS3Y = minS3Y < 14 ? 14 - minS3Y : 0;
  const minS3X = Math.min(...s3VertsLocal.map((v) => v.x));
  const s3ShiftX = s2MaxX + 32 - minS3X;
  const s3Verts: Vertex3D[] = s3VertsLocal.map((v) => ({
    x: v.x + s3ShiftX,
    y: v.y + shiftS3Y,
    z: v.z,
  }));

  const s3MaxX = Math.max(...s3Verts.map((v) => v.x));
  const mainRightX = s3MaxX + 18;
  const x1y1X = mainRightX + 12;
  const maxFinalY = Math.max(...s3Verts.map((v) => v.y));
  const maxFinalZ = Math.max(...s3Verts.map((v) => v.z), 12);
  const mitreLen = maxFinalY + 12;
  const svRightX = x1y1X + mitreLen + 10;

  const lines: DrawingLine[] = [];
  const arcs: DrawingArc[] = [];
  const circles: DrawingCircle[] = [];
  const labels: DrawingLabel[] = [];
  const dimensions: DrawingDimension[] = [];

  lines.push({ id: 'xy-main', x1: -10, y1: 0, x2: mainRightX, y2: 0, layer: 'xy', step: 1, view: 'ref', pos: 'ref' });
  lines.push({ id: 'xy-sv-ext', x1: mainRightX, y1: 0, x2: svRightX, y2: 0, layer: 'xy', step: 5, view: 'sv', pos: 'sv' });
  labels.push({ id: 'lbl-x', x: -14, y: 3, text: 'X', align: 'end', tone: 'ink', step: 1, view: 'ref', pos: 'ref' });
  labels.push({ id: 'lbl-y', x: mainRightX + 3, y: -3, text: 'Y', align: 'start', tone: 'ink', step: 1, view: 'ref', pos: 'ref' });

  const headerZ = maxFinalZ + 12;

  // Position 1: True shape in TV + edge line on XY in FV
  const stride = isCircle ? 4 : 1;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    lines.push({
      id: `s1-tv-${i}`,
      x1: s1Verts[i].x,
      y1: mapTV(s1Verts[i].y, standard),
      x2: s1Verts[j].x,
      y2: mapTV(s1Verts[j].y, standard),
      layer: 'visible',
      step: 1,
      view: 'tv',
      pos: 1,
    });
    if (i % stride === 0) {
      lines.push({
        id: `s1-proj-${i}`,
        x1: s1Verts[i].x,
        y1: mapTV(s1Verts[i].y, standard),
        x2: s1Verts[i].x,
        y2: mapFV(0, standard),
        layer: 'projector',
        step: 1,
        view: 'ref',
        pos: 1,
      });
    }
    if (!isCircle && n <= 8) {
      labels.push({
        id: `s1-lbl-${i}`,
        x: s1Verts[i].x + (basePts[i].x >= 0 ? 3 : -4),
        y: mapTV(s1Verts[i].y, standard) + (basePts[i].y >= 0 ? 5 : -3),
        text: String.fromCharCode(97 + i),
        align: basePts[i].x >= 0 ? 'start' : 'end',
        tone: 'muted',
        step: 1,
        view: 'tv',
        pos: 1,
      });
    }
  }
  lines.push({
    id: 's1-fv-line',
    x1: Math.min(...s1Verts.map((p) => p.x)),
    y1: 0,
    x2: Math.max(...s1Verts.map((p) => p.x)),
    y2: 0,
    layer: 'visible',
    step: 1,
    view: 'fv',
    pos: 1,
  });
  labels.push({
    id: 'lbl-pos1',
    x: (Math.min(...s1Verts.map((v) => v.x)) + Math.max(...s1Verts.map((v) => v.x))) / 2,
    y: mapFV(headerZ, standard),
    text: 'POS 1 (Simple)',
    align: 'middle',
    tone: 'muted',
    step: 1,
    view: 'fv',
    pos: 1,
  });

  // Step 2: Position 2 Tilted FV at theta to HP
  const fvMinX = Math.min(...s2Verts.map((p) => p.x));
  const fvMaxX = Math.max(...s2Verts.map((p) => p.x));
  const fvMaxZ = Math.max(...s2Verts.map((p) => p.z));
  lines.push({
    id: 's2-fv-line',
    x1: fvMinX,
    y1: mapFV(0, standard),
    x2: fvMaxX,
    y2: mapFV(fvMaxZ, standard),
    layer: 'visible',
    step: 2,
    view: 'fv',
    pos: 2,
  });
  const s2TiltAng = toDeg(Math.atan2(mapFV(fvMaxZ, standard) - 0, fvMaxX - fvMinX));
  addTiltAngleIndicator(arcs, labels, {
    id: 'plane-theta',
    cx: fvMinX,
    cy: 0,
    r: Math.min(18, Math.max(10, width * 0.42)),
    startAngleDeg: 0,
    endAngleDeg: s2TiltAng,
    text: `θ=${fmt(thetaHP, 0)}°`,
    step: 2,
    view: 'fv',
    pos: 2,
    labelPad: 4.5,
  });
  labels.push({
    id: 'lbl-pos2',
    x: (fvMinX + fvMaxX) / 2,
    y: mapFV(headerZ, standard),
    text: `POS 2 (θ=${thetaHP}°)`,
    align: 'middle',
    tone: 'muted',
    step: 2,
    view: 'fv',
    pos: 2,
  });

  // Step 3: Project Position 2 TV
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    if (i % stride === 0) {
      lines.push({
        id: `s2-proj-v-${i}`,
        x1: s2Verts[i].x,
        y1: mapFV(s2Verts[i].z, standard),
        x2: s2Verts[i].x,
        y2: mapTV(s2Verts[i].y, standard),
        layer: 'projector',
        step: 3,
        view: 'ref',
        pos: 2,
      });
      lines.push({
        id: `s2-proj-h-${i}`,
        x1: s1Verts[i].x,
        y1: mapTV(s1Verts[i].y, standard),
        x2: s2Verts[i].x,
        y2: mapTV(s2Verts[i].y, standard),
        layer: 'projector',
        step: 3,
        view: 'tv',
        pos: 2,
      });
    }
    lines.push({
      id: `s2-tv-${i}`,
      x1: s2Verts[i].x,
      y1: mapTV(s2Verts[i].y, standard),
      x2: s2Verts[j].x,
      y2: mapTV(s2Verts[j].y, standard),
      layer: 'visible',
      step: 3,
      view: 'tv',
      pos: 2,
    });
  }

  // Step 4: Position 3 rotated by phiVP
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const vi = s3Verts[i];
    const vj = s3Verts[j];
    lines.push({
      id: `s3-tv-${i}`,
      x1: vi.x,
      y1: mapTV(vi.y, standard),
      x2: vj.x,
      y2: mapTV(vj.y, standard),
      layer: 'visible',
      step: 4,
      view: 'tv',
      pos: 3,
    });
    lines.push({
      id: `s3-fv-${i}`,
      x1: vi.x,
      y1: mapFV(vi.z, standard),
      x2: vj.x,
      y2: mapFV(vj.z, standard),
      layer: 'visible',
      step: 4,
      view: 'fv',
      pos: 3,
    });
    if (i % stride === 0) {
      lines.push({
        id: `s3-proj-v-${i}`,
        x1: vi.x,
        y1: mapTV(vi.y, standard),
        x2: vi.x,
        y2: mapFV(vi.z, standard),
        layer: 'projector',
        step: 4,
        view: 'ref',
        pos: 3,
      });
      lines.push({
        id: `s3-proj-h-${i}`,
        x1: s2Verts[i].x,
        y1: mapFV(s2Verts[i].z, standard),
        x2: vi.x,
        y2: mapFV(vi.z, standard),
        layer: 'projector',
        step: 4,
        view: 'fv',
        pos: 3,
      });
    }
  }
  // Position 3 Top View VP tilt angle φ indicator
  const s3CenterPt = {
    x: s3Verts.reduce((a, v) => a + v.x, 0) / n,
    y: s3Verts.reduce((a, v) => a + v.y, 0) / n,
  };
  const s3RefLen = Math.max(16, width * 0.55);
  const s3RefY = mapTV(s3CenterPt.y, standard);
  lines.push({
    id: 's3-phi-ref-h',
    x1: s3CenterPt.x,
    y1: s3RefY,
    x2: s3CenterPt.x + s3RefLen,
    y2: s3RefY,
    layer: 'construction',
    step: 4,
    view: 'tv',
    pos: 3,
  });
  const s3RotEndX = s3CenterPt.x + s3RefLen * Math.cos(phiRad);
  const s3RotEndY = mapTV(s3CenterPt.y + s3RefLen * Math.sin(phiRad), standard);
  lines.push({
    id: 's3-phi-ref-rot',
    x1: s3CenterPt.x,
    y1: s3RefY,
    x2: s3RotEndX,
    y2: s3RotEndY,
    layer: 'center',
    step: 4,
    view: 'tv',
    pos: 3,
  });
  if (phiVP > 1.5) {
    const s3PhiAng = toDeg(Math.atan2(s3RotEndY - s3RefY, s3RotEndX - s3CenterPt.x));
    addTiltAngleIndicator(arcs, labels, {
      id: 'plane-phi',
      cx: s3CenterPt.x,
      cy: s3RefY,
      r: Math.min(15, s3RefLen * 0.65),
      startAngleDeg: 0,
      endAngleDeg: s3PhiAng,
      text: `φ=${fmt(phiVP, 0)}°`,
      step: 4,
      view: 'tv',
      pos: 3,
      labelPad: 4.5,
    });
  } else {
    labels.push({
      id: 'lbl-plane-phi-0',
      x: s3CenterPt.x + s3RefLen + 2,
      y: s3RefY + 1,
      text: 'φ=0°',
      align: 'start',
      tone: 'angle',
      step: 4,
      view: 'tv',
      pos: 3,
    });
  }

  labels.push({
    id: 'lbl-pos3',
    x: (Math.min(...s3Verts.map((v) => v.x)) + s3MaxX) / 2,
    y: mapFV(headerZ, standard),
    text: `POS 3 (φ=${phiVP}°)`,
    align: 'middle',
    tone: 'primary',
    step: 4,
    view: 'fv',
    pos: 3,
  });

  // Step 5: Side View (SV) across X₁Y₁ via 45° Mitre Line
  lines.push({
    id: 'x1y1',
    x1: x1y1X,
    y1: mapFV(maxFinalZ + 14, standard),
    x2: x1y1X,
    y2: mapTV(maxFinalY + 14, standard),
    layer: 'xy',
    step: 5,
    view: 'sv',
    pos: 'sv',
  });
  lines.push({
    id: 'mitre-45',
    x1: x1y1X,
    y1: 0,
    x2: x1y1X + mitreLen,
    y2: mapTV(mitreLen, standard),
    layer: 'construction',
    step: 5,
    view: 'sv',
    pos: 'sv',
  });
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const vi = s3Verts[i];
    const vj = s3Verts[j];
    const svXi = x1y1X + vi.y;
    const svXj = x1y1X + vj.y;
    lines.push({
      id: `sv-edge-${i}`,
      x1: svXi,
      y1: mapFV(vi.z, standard),
      x2: svXj,
      y2: mapFV(vj.z, standard),
      layer: 'visible',
      step: 5,
      view: 'sv',
      pos: 'sv',
    });
    if (i % stride === 0) {
      lines.push({
        id: `sv-proj-tv-${i}`,
        x1: vi.x,
        y1: mapTV(vi.y, standard),
        x2: svXi,
        y2: mapTV(vi.y, standard),
        layer: 'projector',
        step: 5,
        view: 'sv',
        pos: 'sv',
      });
      lines.push({
        id: `sv-proj-up-${i}`,
        x1: svXi,
        y1: mapTV(vi.y, standard),
        x2: svXi,
        y2: mapFV(vi.z, standard),
        layer: 'projector',
        step: 5,
        view: 'sv',
        pos: 'sv',
      });
      lines.push({
        id: `sv-proj-fv-${i}`,
        x1: vi.x,
        y1: mapFV(vi.z, standard),
        x2: svXi,
        y2: mapFV(vi.z, standard),
        layer: 'projector',
        step: 5,
        view: 'sv',
        pos: 'sv',
      });
    }
  }
  labels.push({ id: 'lbl-x1', x: x1y1X, y: mapFV(maxFinalZ + 17, standard), text: 'X₁', align: 'middle', tone: 'ink', step: 5, view: 'sv', pos: 'sv' });
  labels.push({ id: 'lbl-y1', x: x1y1X, y: mapTV(maxFinalY + 18, standard), text: 'Y₁', align: 'middle', tone: 'ink', step: 5, view: 'sv', pos: 'sv' });
  labels.push({ id: 'lbl-45', x: x1y1X + 12, y: mapTV(7, standard), text: '45°', align: 'start', tone: 'muted', step: 5, view: 'sv', pos: 'sv' });
  labels.push({ id: 'lbl-sv', x: x1y1X + mitreLen * 0.5, y: mapFV(headerZ, standard), text: 'SIDE VIEW (SV)', align: 'middle', tone: 'secondary', step: 5, view: 'sv', pos: 'sv' });

  dimensions.push({
    id: 'dim-side',
    x1: s1Verts[0].x,
    y1: mapTV(maxY + offsetY + 8, standard),
    x2: s1Verts[1].x,
    y2: mapTV(maxY + offsetY + 8, standard),
    label: `${fmt(baseSize, 0)} mm`,
    offset: 0,
    step: 1,
    view: 'tv',
    pos: 1,
  });

  const face3D: Face3D[] = [{ indices: Array.from({ length: n }, (_, i) => i) }];
  const edges3D: Edge3D[] = Array.from({ length: n }, (_, i) => ({
    a: i,
    b: (i + 1) % n,
    kind: 'visible',
  }));
  const attachLabels = (verts: Vertex3D[]) =>
    verts.map((v, idx) => ({
      ...v,
      label: !isCircle && n <= 8 ? String.fromCharCode(65 + idx) : undefined,
    }));

  const modelPos1 = buildModel3DFromVerts(attachLabels(s1Verts), face3D, edges3D, n, stride);
  const modelPos2 = buildModel3DFromVerts(attachLabels(s2Verts), face3D, edges3D, n, stride);
  const modelPos3 = buildModel3DFromVerts(attachLabels(s3Verts), face3D, edges3D, n, stride);

  const shapeLabel = polygonNameFromSides(sideCount, isCircle).toLowerCase();
  const steps: ConstructionStep[] = [
    {
      stepNumber: 1,
      title: 'Position 1 — True Shape on HP',
      description: `Place the ${shapeLabel} lamina flat on HP with a ${restingOn} perpendicular to XY. Top view shows true shape; Front view is a line on XY.`,
    },
    {
      stepNumber: 2,
      title: `Position 2 — Tilt Surface to θ = ${thetaHP}°`,
      description: `Reproduce the Front view inclined at ${thetaHP}° to XY with the resting ${restingOn} touching XY.`,
    },
    {
      stepNumber: 3,
      title: 'Project Position 2 Top View',
      description: `Draw vertical projectors from Position 2 Front View and horizontal projectors from Position 1 Top View to trace the foreshortened lamina.`,
    },
    {
      stepNumber: 4,
      title: `Position 3 — Rotate Resting Edge to φ = ${phiVP}°`,
      description: `Rotate Position 2 Top View by φ = ${phiVP}° to XY and project upward with horizontal loci from Position 2 Front View for final Front View.`,
    },
    {
      stepNumber: 5,
      title: 'Project Side View (SV) via 45° Mitre Line',
      description: `Construct vertical reference line X₁Y₁ and a 45° mitre line to transfer depths from Position 3 Top View and heights from Front View into the Side View.`,
    },
  ];

  const metrics: ComputedMetric[] = [
    { label: 'Polygon Sides', value: isCircle ? 'Circular' : `${sideCount} sides` },
    { label: 'Side / Dia', value: fmt(baseSize, 1), unit: 'mm' },
    { label: 'Angles θ / φ', value: `${fmt(thetaHP, 0)}° / ${fmt(phiVP, 0)}°` },
    { label: 'Max Elevation', value: fmt(fvMaxZ, 1), unit: 'mm' },
  ];

  return {
    problem,
    bounds: computeBounds(lines, circles, labels),
    xyLineY: 0,
    lines,
    arcs,
    circles,
    labels,
    dimensions,
    steps,
    metrics,
    model3D: modelPos3,
    models3D: {
      1: modelPos1,
      2: modelPos2,
      3: modelPos3,
    },
  };
}

interface SolidGeometry {
  vertices: Vertex3D[];
  faces: Face3D[];
  edges: Edge3D[];
  axisIndices: [number, number];
  bodyVertexCount: number;
}

function buildUprightSolid(problem: ParsedProblem): SolidGeometry {
  const { shape, sides, solidKind, baseSize, topSize, height, restingOn } = problem;
  const effectiveShape =
    solidKind === 'cylinder' || solidKind === 'cone'
      ? 'circle'
      : solidKind === 'cube'
        ? 'square'
        : solidKind === 'tetrahedron'
          ? 'triangle'
          : shape;
  const effectiveSides =
    effectiveShape === 'circle'
      ? 24
      : solidKind === 'cube'
        ? 4
        : solidKind === 'tetrahedron'
          ? 3
          : resolveSideCount(effectiveShape, sides);

  const basePts = buildRegularPolygon2D(effectiveShape, effectiveSides, baseSize, restingOn);
  const n = basePts.length;
  const minX = Math.min(...basePts.map((p) => p.x));
  const maxX = Math.max(...basePts.map((p) => p.x));
  const minY = Math.min(...basePts.map((p) => p.y));
  const maxY = Math.max(...basePts.map((p) => p.y));

  // Shift so centroid is around x=0, y=0 initially
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const vertices: Vertex3D[] = [];
  const faces: Face3D[] = [];
  const edges: Edge3D[] = [];

  const isPyramidOrCone = solidKind === 'pyramid' || solidKind === 'cone' || solidKind === 'tetrahedron';
  const isFrustum = solidKind === 'frustum';

  const actualHeight =
    solidKind === 'tetrahedron'
      ? baseSize * Math.sqrt(2 / 3)
      : solidKind === 'cube'
        ? baseSize
        : height;

  // Bottom ring indices 0..n-1
  for (let i = 0; i < n; i++) {
    vertices.push({ x: basePts[i].x - cx, y: basePts[i].y - cy, z: 0 });
  }

  if (isPyramidOrCone) {
    // Apex at index n
    vertices.push({ x: 0, y: 0, z: actualHeight });
    const apexIdx = n;
    const bodyVertexCount = n + 1;
    // Bottom face (normal -Z)
    faces.push({ indices: Array.from({ length: n }, (_, i) => n - 1 - i) });
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      faces.push({ indices: [i, j, apexIdx] });
      edges.push({ a: i, b: j, kind: 'visible' });
      if (effectiveShape !== 'circle' || i % 6 === 0) {
        edges.push({ a: i, b: apexIdx, kind: 'visible' });
      }
    }
    // Axis base center
    vertices.push({ x: 0, y: 0, z: 0 });
    const baseCenterIdx = vertices.length - 1;
    edges.push({ a: baseCenterIdx, b: apexIdx, kind: 'axis' });
    return { vertices, faces, edges, axisIndices: [baseCenterIdx, apexIdx], bodyVertexCount };
  }

  // Prism / Cylinder / Cube / Frustum
  const topScale = isFrustum && baseSize > 0 ? topSize / baseSize : 1;
  for (let i = 0; i < n; i++) {
    vertices.push({
      x: (basePts[i].x - cx) * topScale,
      y: (basePts[i].y - cy) * topScale,
      z: actualHeight,
    });
  }
  const bodyVertexCount = 2 * n;

  // Bottom face
  faces.push({ indices: Array.from({ length: n }, (_, i) => n - 1 - i) });
  // Top face
  faces.push({ indices: Array.from({ length: n }, (_, i) => n + i) });

  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    faces.push({ indices: [i, j, n + j, n + i] });
    edges.push({ a: i, b: j, kind: 'visible' });
    edges.push({ a: n + i, b: n + j, kind: 'visible' });
    if (effectiveShape !== 'circle' || i % 6 === 0) {
      edges.push({ a: i, b: n + i, kind: 'visible' });
    }
  }

  const baseCenterIdx = vertices.length;
  vertices.push({ x: 0, y: 0, z: 0 });
  const topCenterIdx = vertices.length;
  vertices.push({ x: 0, y: 0, z: actualHeight });
  edges.push({ a: baseCenterIdx, b: topCenterIdx, kind: 'axis' });

  return { vertices, faces, edges, axisIndices: [baseCenterIdx, topCenterIdx], bodyVertexCount };
}

function faceNormal(verts: Vertex3D[], face: Face3D): Vertex3D {
  const a = verts[face.indices[0]];
  const b = verts[face.indices[1]];
  const c = verts[face.indices[2]];
  const ux = b.x - a.x;
  const uy = b.y - a.y;
  const uz = b.z - a.z;
  const vx = c.x - a.x;
  const vy = c.y - a.y;
  const vz = c.z - a.z;
  return {
    x: uy * vz - uz * vy,
    y: uz * vx - ux * vz,
    z: ux * vy - uy * vx,
  };
}

function classifyEdgesForView(
  verts: Vertex3D[],
  faces: Face3D[],
  edges: Edge3D[],
  viewDir: 'front' | 'top' | 'side'
): ('visible' | 'hidden' | 'axis')[] {
  const faceVisible = faces.map((f) => {
    const n = faceNormal(verts, f);
    // Outward normal:
    // Front view (looking from +Y -> VP): n.y > 0 visible
    // Top view (looking from +Z -> HP): n.z > 0 visible
    // Left-Hand Side view (looking from -X -> +X onto right profile plane): n.x < 0 visible
    if (viewDir === 'front') return n.y > 1e-4;
    if (viewDir === 'top') return n.z > 1e-4;
    return n.x < -1e-4;
  });

  return edges.map((e) => {
    if (e.kind === 'axis') return 'axis';
    let adjCount = 0;
    let anyVis = false;
    for (let fi = 0; fi < faces.length; fi++) {
      const idxList = faces[fi].indices;
      if (idxList.includes(e.a) && idxList.includes(e.b)) {
        adjCount++;
        if (faceVisible[fi]) anyVis = true;
      }
    }
    if (adjCount === 0) return 'visible';
    return anyVis ? 'visible' : 'hidden';
  });
}

function solveSolidProblem(problem: ParsedProblem): SolvedProjection {
  const { thetaHP, phiVP, standard, baseSize, height, restingOn, solidKind, shape, sides } = problem;
  const upright = buildUprightSolid(problem);
  const isCircle = shape === 'circle' || solidKind === 'cylinder' || solidKind === 'cone';
  const sideCount =
    isCircle
      ? 0
      : solidKind === 'cube'
        ? 4
        : solidKind === 'tetrahedron'
          ? 3
          : resolveSideCount(shape, sides);

  const actualHeight =
    solidKind === 'tetrahedron'
      ? baseSize * Math.sqrt(2 / 3)
      : solidKind === 'cube'
        ? baseSize
        : height;

  // Position 1: Upright solid resting on HP
  const minX0 = Math.min(...upright.vertices.map((v) => v.x));
  const maxX0 = Math.max(...upright.vertices.map((v) => v.x));
  const minY0 = Math.min(...upright.vertices.map((v) => v.y));
  const width0 = maxX0 - minX0;

  const s1ShiftX = 18 - minX0;
  const s1ShiftY = 18 - minY0;
  const s1Verts: Vertex3D[] = upright.vertices.map((v) => ({
    x: v.x + s1ShiftX,
    y: v.y + s1ShiftY,
    z: v.z,
  }));

  // Position 2: Tilt around right-most base edge/corner so axis makes thetaHP with HP
  const baseTiltRad = toRad(90 - thetaHP);
  const s2VertsLocal: Vertex3D[] = upright.vertices.map((v) => {
    const dx = v.x - maxX0; // <= 0 at base
    return {
      x: maxX0 + dx * Math.cos(baseTiltRad) + v.z * Math.sin(baseTiltRad),
      y: v.y + s1ShiftY,
      z: -dx * Math.sin(baseTiltRad) + v.z * Math.cos(baseTiltRad),
    };
  });

  const s1MaxX = Math.max(...s1Verts.map((v) => v.x));
  const s2MinXLocal = Math.min(...s2VertsLocal.map((v) => v.x));
  const s2ShiftX = s1MaxX + 34 - s2MinXLocal;
  const s2Verts: Vertex3D[] = s2VertsLocal.map((v) => ({
    x: v.x + s2ShiftX,
    y: v.y,
    z: v.z,
  }));

  // Position 3: Rotate Position 2 in HP by phiVP (always generated for full 3-position layout)
  const phiRad = toRad(phiVP);
  const s2CenterX =
    (Math.min(...s2VertsLocal.map((v) => v.x)) + Math.max(...s2VertsLocal.map((v) => v.x))) / 2;
  const s2CenterY = s1ShiftY;
  const s3VertsLocal: Vertex3D[] = s2VertsLocal.map((v) => {
    const rx = v.x - s2CenterX;
    const ry = v.y - s2CenterY;
    return {
      x: s2CenterX + rx * Math.cos(phiRad) - ry * Math.sin(phiRad),
      y: s2CenterY + rx * Math.sin(phiRad) + ry * Math.cos(phiRad),
      z: v.z,
    };
  });
  const s3MinYLocal = Math.min(...s3VertsLocal.map((v) => v.y));
  const s3ShiftY = s3MinYLocal < 14 ? 14 - s3MinYLocal : 0;
  const s2MaxX = Math.max(...s2Verts.map((v) => v.x));
  const s3MinXLocal = Math.min(...s3VertsLocal.map((v) => v.x));
  const s3ShiftX = s2MaxX + 34 - s3MinXLocal;
  const s3Verts: Vertex3D[] = s3VertsLocal.map((v) => ({
    x: v.x + s3ShiftX,
    y: v.y + s3ShiftY,
    z: v.z,
  }));

  // Side View (Profile View) geometry across X₁Y₁ via 45° Mitre Line from Position 3
  const s3MaxX = Math.max(...s3Verts.map((v) => v.x));
  const mainRightX = s3MaxX + 20;
  const x1y1X = mainRightX + 12;
  const maxFinalY = Math.max(...s3Verts.map((v) => v.y));
  const maxAllZ = Math.max(
    actualHeight,
    ...s2Verts.map((v) => v.z),
    ...s3Verts.map((v) => v.z)
  );
  const mitreLen = maxFinalY + 12;
  const svRightX = x1y1X + mitreLen + 10;

  const lines: DrawingLine[] = [];
  const arcs: DrawingArc[] = [];
  const circles: DrawingCircle[] = [];
  const labels: DrawingLabel[] = [];
  const dimensions: DrawingDimension[] = [];

  lines.push({ id: 'xy-main', x1: -10, y1: 0, x2: mainRightX, y2: 0, layer: 'xy', step: 1, view: 'ref', pos: 'ref' });
  lines.push({ id: 'xy-sv-ext', x1: mainRightX, y1: 0, x2: svRightX, y2: 0, layer: 'xy', step: 5, view: 'sv', pos: 'sv' });
  labels.push({ id: 'lbl-x', x: -14, y: 3, text: 'X', align: 'end', tone: 'ink', step: 1, view: 'ref', pos: 'ref' });
  labels.push({ id: 'lbl-y', x: mainRightX + 3, y: -3, text: 'Y', align: 'start', tone: 'ink', step: 1, view: 'ref', pos: 'ref' });

  const headerZ = maxAllZ + 12;
  const stride = isCircle ? 6 : sideCount > 8 ? 2 : 1;

  // --- POSITION 1 (Step 1): Upright TV & FV ---
  const s1FVVis = classifyEdgesForView(s1Verts, upright.faces, upright.edges, 'front');
  const s1TVVis = classifyEdgesForView(s1Verts, upright.faces, upright.edges, 'top');

  upright.edges.forEach((e, idx) => {
    const a = s1Verts[e.a];
    const b = s1Verts[e.b];
    lines.push({
      id: `s1-tv-${idx}`,
      x1: a.x,
      y1: mapTV(a.y, standard),
      x2: b.x,
      y2: mapTV(b.y, standard),
      layer: s1TVVis[idx] === 'axis' ? 'center' : s1TVVis[idx] === 'hidden' ? 'hidden' : 'visible',
      step: 1,
      view: 'tv',
      pos: 1,
    });
    lines.push({
      id: `s1-fv-${idx}`,
      x1: a.x,
      y1: mapFV(a.z, standard),
      x2: b.x,
      y2: mapFV(b.z, standard),
      layer: s1FVVis[idx] === 'axis' ? 'center' : s1FVVis[idx] === 'hidden' ? 'hidden' : 'visible',
      step: 1,
      view: 'fv',
      pos: 1,
    });
  });

  for (let i = 0; i < upright.bodyVertexCount; i += stride) {
    const v = s1Verts[i];
    lines.push({
      id: `s1-proj-${i}`,
      x1: v.x,
      y1: mapTV(v.y, standard),
      x2: v.x,
      y2: mapFV(v.z, standard),
      layer: 'projector',
      step: 1,
      view: 'ref',
      pos: 1,
    });
  }

  labels.push({
    id: 'lbl-pos1',
    x: (Math.min(...s1Verts.map((v) => v.x)) + s1MaxX) / 2,
    y: mapFV(headerZ, standard),
    text: 'POS 1 (Simple)',
    align: 'middle',
    tone: 'muted',
    step: 1,
    view: 'fv',
    pos: 1,
  });

  dimensions.push({
    id: 'dim-h',
    x1: Math.min(...s1Verts.map((v) => v.x)) - 10,
    y1: mapFV(0, standard),
    x2: Math.min(...s1Verts.map((v) => v.x)) - 10,
    y2: mapFV(actualHeight, standard),
    label: `${fmt(actualHeight, 0)}`,
    offset: 0,
    step: 1,
    view: 'fv',
    pos: 1,
  });

  // --- POSITION 2 (Steps 2 & 3): Axis Tilted to HP ---
  const s2FVVis = classifyEdgesForView(s2Verts, upright.faces, upright.edges, 'front');
  const s2TVVis = classifyEdgesForView(s2Verts, upright.faces, upright.edges, 'top');

  upright.edges.forEach((e, idx) => {
    const a = s2Verts[e.a];
    const b = s2Verts[e.b];
    lines.push({
      id: `s2-fv-${idx}`,
      x1: a.x,
      y1: mapFV(a.z, standard),
      x2: b.x,
      y2: mapFV(b.z, standard),
      layer: s2FVVis[idx] === 'axis' ? 'center' : s2FVVis[idx] === 'hidden' ? 'hidden' : 'visible',
      step: 2,
      view: 'fv',
      pos: 2,
    });
    lines.push({
      id: `s2-tv-${idx}`,
      x1: a.x,
      y1: mapTV(a.y, standard),
      x2: b.x,
      y2: mapTV(b.y, standard),
      layer: s2TVVis[idx] === 'axis' ? 'center' : s2TVVis[idx] === 'hidden' ? 'hidden' : 'visible',
      step: 3,
      view: 'tv',
      pos: 2,
    });
  });

  for (let i = 0; i < upright.bodyVertexCount; i += stride) {
    const v1 = s1Verts[i];
    const v2 = s2Verts[i];
    lines.push({
      id: `s2-proj-v-${i}`,
      x1: v2.x,
      y1: mapFV(v2.z, standard),
      x2: v2.x,
      y2: mapTV(v2.y, standard),
      layer: 'projector',
      step: 3,
      view: 'ref',
      pos: 2,
    });
    lines.push({
      id: `s2-proj-h-${i}`,
      x1: v1.x,
      y1: mapTV(v1.y, standard),
      x2: v2.x,
      y2: mapTV(v2.y, standard),
      layer: 'projector',
      step: 3,
      view: 'tv',
      pos: 2,
    });
  }

  // Position 2 Front View: Visual Angle of Tilt θ (axis to HP) & Base Tilt (90°-θ)
  const axA = s2Verts[upright.axisIndices[0]];
  const axB = s2Verts[upright.axisIndices[1]];
  const s2MinXDraw = Math.min(...s2Verts.map((v) => v.x));
  const axAY = mapFV(axA.z, standard);
  const axBY = mapFV(axB.z, standard);

  if (thetaHP >= 89.5) {
    // Upright 90° right-angle symbol at base of axis
    const sq = 5;
    const dirY = standard === 'first-angle' ? -1 : 1;
    lines.push({
      id: 's2-angle-90-v',
      x1: axA.x + sq,
      y1: 0,
      x2: axA.x + sq,
      y2: dirY * sq,
      layer: 'construction',
      step: 2,
      view: 'fv',
      pos: 2,
    });
    lines.push({
      id: 's2-angle-90-h',
      x1: axA.x,
      y1: dirY * sq,
      x2: axA.x + sq,
      y2: dirY * sq,
      layer: 'construction',
      step: 2,
      view: 'fv',
      pos: 2,
    });
    labels.push({
      id: 'lbl-solid-theta',
      x: axA.x + sq + 3,
      y: dirY * (sq + 2),
      text: 'θ=90°',
      align: 'start',
      tone: 'angle',
      step: 2,
      view: 'fv',
      pos: 2,
    });
  } else {
    const axisAngDeg = toDeg(Math.atan2(axBY - axAY, axB.x - axA.x));
    const dzAxis = axB.z - axA.z;
    const xInt =
      Math.abs(dzAxis) > 0.01 ? axA.x - (axA.z * (axB.x - axA.x)) / dzAxis : axA.x;
    const canExtendToXY = axA.z > 0.5 && xInt >= s2MinXDraw - 10 && xInt <= s2MaxX;

    if (canExtendToXY) {
      // Extend axis centerline down to XY so θ is measured directly against XY
      lines.push({
        id: 's2-axis-ext-xy',
        x1: xInt,
        y1: 0,
        x2: axA.x,
        y2: axAY,
        layer: 'center',
        step: 2,
        view: 'fv',
        pos: 2,
      });
      addTiltAngleIndicator(arcs, labels, {
        id: 'solid-theta',
        cx: xInt,
        cy: 0,
        r: Math.min(18, Math.max(10, actualHeight * 0.28)),
        startAngleDeg: 0,
        endAngleDeg: axisAngDeg,
        text: `θ=${fmt(thetaHP, 0)}°`,
        step: 2,
        view: 'fv',
        pos: 2,
        labelPad: 4.5,
      });
    } else {
      // For shallow angles, draw a horizontal reference ray through axA so θ never collides with Pos 1
      const refLen = Math.min(26, Math.max(16, actualHeight * 0.42));
      lines.push({
        id: 's2-axis-ref-h',
        x1: axA.x,
        y1: axAY,
        x2: axA.x + refLen,
        y2: axAY,
        layer: 'construction',
        step: 2,
        view: 'fv',
        pos: 2,
      });
      addTiltAngleIndicator(arcs, labels, {
        id: 'solid-theta',
        cx: axA.x,
        cy: axAY,
        r: Math.min(16, refLen * 0.68),
        startAngleDeg: 0,
        endAngleDeg: axisAngDeg,
        text: `θ=${fmt(thetaHP, 0)}°`,
        step: 2,
        view: 'fv',
        pos: 2,
        labelPad: 4.5,
      });
    }

    // Also show base inclination (90° - θ) at the resting pivot on XY when clearly distinct
    const baseTiltDeg = 90 - thetaHP;
    if (baseTiltDeg >= 10 && baseTiltDeg <= 80) {
      const pivotX = maxX0 + s2ShiftX;
      const baseLeftX = pivotX - width0 * Math.cos(baseTiltRad);
      const baseLeftY = mapFV(width0 * Math.sin(baseTiltRad), standard);
      const baseAngDeg = toDeg(Math.atan2(baseLeftY - 0, baseLeftX - pivotX));
      addTiltAngleIndicator(arcs, labels, {
        id: 'solid-base-tilt',
        cx: pivotX,
        cy: 0,
        r: Math.min(12, Math.max(8, width0 * 0.3)),
        startAngleDeg: 180,
        endAngleDeg: baseAngDeg,
        text: `${fmt(baseTiltDeg, 0)}°`,
        step: 2,
        view: 'fv',
        pos: 2,
        labelPad: 4,
      });
    }
  }

  labels.push({
    id: 'lbl-pos2',
    x: (s2MinXDraw + s2MaxX) / 2,
    y: mapFV(headerZ, standard),
    text: `POS 2 (θ=${thetaHP}°)`,
    align: 'middle',
    tone: 'muted',
    step: 2,
    view: 'fv',
    pos: 2,
  });

  // --- POSITION 3 (Step 4): Rotated to VP at phiVP ---
  const s3FVVis = classifyEdgesForView(s3Verts, upright.faces, upright.edges, 'front');
  const s3TVVis = classifyEdgesForView(s3Verts, upright.faces, upright.edges, 'top');

  upright.edges.forEach((e, idx) => {
    const a = s3Verts[e.a];
    const b = s3Verts[e.b];
    lines.push({
      id: `s3-tv-${idx}`,
      x1: a.x,
      y1: mapTV(a.y, standard),
      x2: b.x,
      y2: mapTV(b.y, standard),
      layer: s3TVVis[idx] === 'axis' ? 'center' : s3TVVis[idx] === 'hidden' ? 'hidden' : 'visible',
      step: 4,
      view: 'tv',
      pos: 3,
    });
    lines.push({
      id: `s3-fv-${idx}`,
      x1: a.x,
      y1: mapFV(a.z, standard),
      x2: b.x,
      y2: mapFV(b.z, standard),
      layer: s3FVVis[idx] === 'axis' ? 'center' : s3FVVis[idx] === 'hidden' ? 'hidden' : 'visible',
      step: 4,
      view: 'fv',
      pos: 3,
    });
  });

  for (let i = 0; i < upright.bodyVertexCount; i += stride) {
    const v2 = s2Verts[i];
    const v3 = s3Verts[i];
    lines.push({
      id: `s3-proj-v-${i}`,
      x1: v3.x,
      y1: mapTV(v3.y, standard),
      x2: v3.x,
      y2: mapFV(v3.z, standard),
      layer: 'projector',
      step: 4,
      view: 'ref',
      pos: 3,
    });
    lines.push({
      id: `s3-proj-h-${i}`,
      x1: v2.x,
      y1: mapFV(v2.z, standard),
      x2: v3.x,
      y2: mapFV(v3.z, standard),
      layer: 'projector',
      step: 4,
      view: 'fv',
      pos: 3,
    });
  }

  // Position 3 Top View: Visual Angle of Tilt φ (VP inclination)
  const p3AxA = s3Verts[upright.axisIndices[0]];
  const p3AxB = s3Verts[upright.axisIndices[1]];
  const p3RefY = mapTV(p3AxA.y, standard);
  const p3PlanAxisLen = Math.hypot(p3AxB.x - p3AxA.x, p3AxB.y - p3AxA.y);
  const p3RefLen = Math.max(18, Math.min(30, p3PlanAxisLen > 6 ? p3PlanAxisLen * 0.75 : width0 * 0.7));

  lines.push({
    id: 's3-phi-ref-h',
    x1: p3AxA.x,
    y1: p3RefY,
    x2: p3AxA.x + p3RefLen,
    y2: p3RefY,
    layer: 'construction',
    step: 4,
    view: 'tv',
    pos: 3,
  });

  if (phiVP > 1.5) {
    const p3DirX = p3PlanAxisLen > 4 ? p3AxB.x - p3AxA.x : p3RefLen * Math.cos(phiRad);
    const p3DirY =
      p3PlanAxisLen > 4
        ? mapTV(p3AxB.y, standard) - p3RefY
        : mapTV(p3AxA.y + p3RefLen * Math.sin(phiRad), standard) - p3RefY;
    if (p3PlanAxisLen <= 4) {
      lines.push({
        id: 's3-phi-ref-rot',
        x1: p3AxA.x,
        y1: p3RefY,
        x2: p3AxA.x + p3DirX,
        y2: p3RefY + p3DirY,
        layer: 'center',
        step: 4,
        view: 'tv',
        pos: 3,
      });
    }
    const baseRefDeg = p3DirX >= 0 ? 0 : 180;
    const p3AxisAngDeg = toDeg(Math.atan2(p3DirY, p3DirX));
    addTiltAngleIndicator(arcs, labels, {
      id: 'solid-phi',
      cx: p3AxA.x,
      cy: p3RefY,
      r: Math.min(16, p3RefLen * 0.65),
      startAngleDeg: baseRefDeg,
      endAngleDeg: p3AxisAngDeg,
      text: `φ=${fmt(phiVP, 0)}°`,
      step: 4,
      view: 'tv',
      pos: 3,
      labelPad: 4.5,
    });
  } else {
    labels.push({
      id: 'lbl-solid-phi-0',
      x: p3AxA.x + p3RefLen + 2,
      y: p3RefY + 1,
      text: 'φ=0°',
      align: 'start',
      tone: 'angle',
      step: 4,
      view: 'tv',
      pos: 3,
    });
  }

  labels.push({
    id: 'lbl-pos3',
    x: (Math.min(...s3Verts.map((v) => v.x)) + s3MaxX) / 2,
    y: mapFV(headerZ, standard),
    text: `POS 3 (φ=${phiVP}°)`,
    align: 'middle',
    tone: 'primary',
    step: 4,
    view: 'fv',
    pos: 3,
  });

  // --- SIDE VIEW (Step 5): Projected from Position 3 via X₁Y₁ & 45° Mitre Line ---
  const svVis = classifyEdgesForView(s3Verts, upright.faces, upright.edges, 'side');

  lines.push({
    id: 'x1y1',
    x1: x1y1X,
    y1: mapFV(maxAllZ + 14, standard),
    x2: x1y1X,
    y2: mapTV(maxFinalY + 14, standard),
    layer: 'xy',
    step: 5,
    view: 'sv',
    pos: 'sv',
  });
  lines.push({
    id: 'mitre-45',
    x1: x1y1X,
    y1: 0,
    x2: x1y1X + mitreLen,
    y2: mapTV(mitreLen, standard),
    layer: 'construction',
    step: 5,
    view: 'sv',
    pos: 'sv',
  });

  upright.edges.forEach((e, idx) => {
    const a = s3Verts[e.a];
    const b = s3Verts[e.b];
    lines.push({
      id: `sv-edge-${idx}`,
      x1: x1y1X + a.y,
      y1: mapFV(a.z, standard),
      x2: x1y1X + b.y,
      y2: mapFV(b.z, standard),
      layer: svVis[idx] === 'axis' ? 'center' : svVis[idx] === 'hidden' ? 'hidden' : 'visible',
      step: 5,
      view: 'sv',
      pos: 'sv',
    });
  });

  const svProjStride = isCircle ? 6 : Math.max(2, Math.ceil(upright.bodyVertexCount / 8));
  for (let i = 0; i < upright.bodyVertexCount; i += svProjStride) {
    const v3 = s3Verts[i];
    const svX = x1y1X + v3.y;
    lines.push({
      id: `sv-proj-tv-${i}`,
      x1: v3.x,
      y1: mapTV(v3.y, standard),
      x2: svX,
      y2: mapTV(v3.y, standard),
      layer: 'projector',
      step: 5,
      view: 'sv',
      pos: 'sv',
    });
    lines.push({
      id: `sv-proj-up-${i}`,
      x1: svX,
      y1: mapTV(v3.y, standard),
      x2: svX,
      y2: mapFV(v3.z, standard),
      layer: 'projector',
      step: 5,
      view: 'sv',
      pos: 'sv',
    });
    lines.push({
      id: `sv-proj-fv-${i}`,
      x1: v3.x,
      y1: mapFV(v3.z, standard),
      x2: svX,
      y2: mapFV(v3.z, standard),
      layer: 'projector',
      step: 5,
      view: 'sv',
      pos: 'sv',
    });
  }

  labels.push({ id: 'lbl-x1', x: x1y1X, y: mapFV(maxAllZ + 17, standard), text: 'X₁', align: 'middle', tone: 'ink', step: 5, view: 'sv', pos: 'sv' });
  labels.push({ id: 'lbl-y1', x: x1y1X, y: mapTV(maxFinalY + 18, standard), text: 'Y₁', align: 'middle', tone: 'ink', step: 5, view: 'sv', pos: 'sv' });
  labels.push({ id: 'lbl-45', x: x1y1X + 12, y: mapTV(7, standard), text: '45°', align: 'start', tone: 'muted', step: 5, view: 'sv', pos: 'sv' });
  labels.push({ id: 'lbl-sv', x: x1y1X + mitreLen * 0.5, y: mapFV(headerZ, standard), text: 'SIDE VIEW (SV)', align: 'middle', tone: 'secondary', step: 5, view: 'sv', pos: 'sv' });

  // 3D models for all 3 positions
  const rayStride = isCircle ? 6 : 1;
  const modelPos1 = buildModel3DFromVerts(s1Verts, upright.faces, upright.edges, upright.bodyVertexCount, rayStride);
  const modelPos2 = buildModel3DFromVerts(s2Verts, upright.faces, upright.edges, upright.bodyVertexCount, rayStride);
  const modelPos3 = buildModel3DFromVerts(s3Verts, upright.faces, upright.edges, upright.bodyVertexCount, rayStride);

  const shapeDesc = isCircle ? '' : `${polygonNameFromSides(sideCount, false).toLowerCase()} `;
  const steps: ConstructionStep[] = [
    {
      stepNumber: 1,
      title: 'Position 1 — Simple Upright on HP',
      description: `Rest the ${shapeDesc}${solidKind} on HP on its base with a ${restingOn} perpendicular to XY. Draw Top View (true base shape) and project Front View.`,
    },
    {
      stepNumber: 2,
      title: `Position 2 (FV) — Tilt Axis to θ = ${thetaHP}° to HP`,
      description: `Tilt the Position 1 Front View by ${fmt(90 - thetaHP, 0)}° so the axis makes θ = ${thetaHP}° with HP while keeping the resting ${restingOn} on XY.`,
    },
    {
      stepNumber: 3,
      title: 'Position 2 (TV) — Project Foreshortened Top View',
      description: `Intersect vertical projectors from Position 2 Front View with horizontal projectors from Position 1 Top View. Mark obscured base/lateral edges dashed.`,
    },
    {
      stepNumber: 4,
      title: `Position 3 — Final Views at φ = ${phiVP}° to VP`,
      description: `Rotate Position 2 Top View by φ = ${phiVP}° to XY and project upward with horizontal loci from Position 2 Front View for the final Front View.`,
    },
    {
      stepNumber: 5,
      title: 'Side View (SV) — Project via X₁Y₁ & 45° Mitre Line',
      description: `Draw profile reference line X₁Y₁ and a 45° mitre line. Transfer depths from Position 3 Top View and heights from Front View to build the Side View with hidden edges.`,
    },
  ];

  const metrics: ComputedMetric[] = [
    { label: 'Base Sides', value: isCircle ? 'Circular' : `${sideCount} sides` },
    { label: 'Base / Axis', value: `${fmt(baseSize, 0)} × ${fmt(actualHeight, 0)}`, unit: 'mm' },
    { label: 'Tilt θ / φ', value: `${fmt(thetaHP, 0)}° / ${fmt(phiVP, 0)}°` },
    { label: 'Max Elevation', value: fmt(Math.max(...s3Verts.map((v) => v.z)), 1), unit: 'mm' },
  ];

  return {
    problem,
    bounds: computeBounds(lines, circles, labels),
    xyLineY: 0,
    lines,
    arcs,
    circles,
    labels,
    dimensions,
    steps,
    metrics,
    model3D: modelPos3,
    models3D: {
      1: modelPos1,
      2: modelPos2,
      3: modelPos3,
    },
  };
}

function isoProject(x: number, y: number, z: number): Point2D {
  const cos30 = Math.cos(toRad(30));
  const sin30 = Math.sin(toRad(30));
  return {
    x: (x - y) * cos30,
    y: -z + (x + y) * sin30, // SVG y-down: +z goes up (-y)
  };
}

function solveIsometricProblem(problem: ParsedProblem): SolvedProjection {
  const { shape, sides, solidKind, baseSize, topSize, height } = problem;
  const isCircle = shape === 'circle' || solidKind === 'cylinder' || solidKind === 'cone';
  const sideCount =
    isCircle
      ? 0
      : solidKind === 'cube'
        ? 4
        : solidKind === 'tetrahedron'
          ? 3
          : resolveSideCount(shape, sides);

  const actualHeight =
    solidKind === 'tetrahedron'
      ? baseSize * Math.sqrt(2 / 3)
      : solidKind === 'cube'
        ? baseSize
        : height;

  const upright = buildUprightSolid({
    ...problem,
    restingOn: 'base',
  });

  // Shift upright so minX=0, minY=0 for clean isometric box origin
  const baseVerts = upright.vertices.slice(0, upright.bodyVertexCount);
  const minX = Math.min(...baseVerts.map((v) => v.x));
  const maxX = Math.max(...baseVerts.map((v) => v.x));
  const minY = Math.min(...baseVerts.map((v) => v.y));
  const maxY = Math.max(...baseVerts.map((v) => v.y));
  const spanX = maxX - minX;
  const spanY = maxY - minY;

  const isoVerts: Vertex3D[] = upright.vertices.map((v) => ({
    x: v.x - minX,
    y: v.y - minY,
    z: v.z,
  }));

  const lines: DrawingLine[] = [];
  const arcs: DrawingArc[] = [];
  const circles: DrawingCircle[] = [];
  const labels: DrawingLabel[] = [];
  const dimensions: DrawingDimension[] = [];

  // Step 1: Isometric 30° Axes & Reference Horizon
  const origin = isoProject(0, 0, 0);
  const axisXEnd = isoProject(spanX + 16, 0, 0);
  const axisYEnd = isoProject(0, spanY + 16, 0);
  const axisZEnd = isoProject(0, 0, actualHeight + 14);

  lines.push({ id: 'iso-horiz', x1: -spanY - 12, y1: origin.y, x2: spanX + 16, y2: origin.y, layer: 'xy', step: 1, view: 'ref', pos: 'ref' });
  lines.push({ id: 'iso-ax-x', x1: origin.x, y1: origin.y, x2: axisXEnd.x, y2: axisXEnd.y, layer: 'construction', step: 1, view: 'ref', pos: 'ref' });
  lines.push({ id: 'iso-ax-y', x1: origin.x, y1: origin.y, x2: axisYEnd.x, y2: axisYEnd.y, layer: 'construction', step: 1, view: 'ref', pos: 'ref' });
  lines.push({ id: 'iso-ax-z', x1: origin.x, y1: origin.y, x2: axisZEnd.x, y2: axisZEnd.y, layer: 'center', step: 1, view: 'ref', pos: 'ref' });
  const isoAngX = toDeg(Math.atan2(axisXEnd.y - origin.y, axisXEnd.x - origin.x));
  const isoAngY = toDeg(Math.atan2(axisYEnd.y - origin.y, axisYEnd.x - origin.x));
  addTiltAngleIndicator(arcs, labels, {
    id: 'iso-30r',
    cx: origin.x,
    cy: origin.y,
    r: 14,
    startAngleDeg: 0,
    endAngleDeg: isoAngX,
    text: '30°',
    step: 1,
    view: 'ref',
    pos: 'ref',
    labelPad: 4.5,
  });
  addTiltAngleIndicator(arcs, labels, {
    id: 'iso-30l',
    cx: origin.x,
    cy: origin.y,
    r: 14,
    startAngleDeg: 180,
    endAngleDeg: isoAngY,
    text: '30°',
    step: 1,
    view: 'ref',
    pos: 'ref',
    labelPad: 4.5,
  });

  // Step 2: Enclosing Isometric Bounding Box
  const boxCorners = [
    isoProject(0, 0, 0),
    isoProject(spanX, 0, 0),
    isoProject(spanX, spanY, 0),
    isoProject(0, spanY, 0),
    isoProject(0, 0, actualHeight),
    isoProject(spanX, 0, actualHeight),
    isoProject(spanX, spanY, actualHeight),
    isoProject(0, spanY, actualHeight),
  ];
  const boxEdges: [number, number][] = [
    [0, 1], [1, 2], [2, 3], [3, 0],
    [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7],
  ];
  boxEdges.forEach(([a, b], idx) => {
    lines.push({
      id: `iso-box-${idx}`,
      x1: boxCorners[a].x,
      y1: boxCorners[a].y,
      x2: boxCorners[b].x,
      y2: boxCorners[b].y,
      layer: 'projector',
      step: 2,
      view: 'ref',
      pos: 'ref',
    });
  });

  // Step 3: Draw Solid Edges in Isometric (view vector (+1, +1, +1))
  const isoFaceVis = upright.faces.map((f) => {
    const n = faceNormal(isoVerts, f);
    return n.x + n.y + n.z > 1e-4;
  });

  upright.edges.forEach((e, idx) => {
    const pa = isoProject(isoVerts[e.a].x, isoVerts[e.a].y, isoVerts[e.a].z);
    const pb = isoProject(isoVerts[e.b].x, isoVerts[e.b].y, isoVerts[e.b].z);

    if (e.kind === 'axis') {
      lines.push({ id: 'iso-axis', x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, layer: 'center', step: 2, view: 'ref', pos: 'ref' });
      return;
    }

    let anyVis = false;
    let adjCount = 0;
    for (let fi = 0; fi < upright.faces.length; fi++) {
      const idxList = upright.faces[fi].indices;
      if (idxList.includes(e.a) && idxList.includes(e.b)) {
        adjCount++;
        if (isoFaceVis[fi]) anyVis = true;
      }
    }
    const isVis = adjCount === 0 || anyVis;

    lines.push({
      id: `iso-edge-${idx}`,
      x1: pa.x,
      y1: pa.y,
      x2: pb.x,
      y2: pb.y,
      layer: isVis ? 'visible' : 'hidden',
      step: isVis ? 3 : 4,
      view: 'fv',
      pos: 1,
    });
  });

  // Step 4: Dimensions
  const pB1 = isoProject(0, spanY, 0);
  const pB2 = isoProject(spanX, spanY, 0);
  dimensions.push({
    id: 'dim-iso-base',
    x1: pB1.x,
    y1: pB1.y + 8,
    x2: pB2.x,
    y2: pB2.y + 8,
    label: `${fmt(baseSize, 0)} mm`,
    offset: 0,
    step: 4,
    view: 'fv',
    pos: 1,
  });
  const pH1 = isoProject(spanX, 0, 0);
  const pH2 = isoProject(spanX, 0, actualHeight);
  dimensions.push({
    id: 'dim-iso-height',
    x1: pH1.x + 10,
    y1: pH1.y,
    x2: pH2.x + 10,
    y2: pH2.y,
    label: `${fmt(actualHeight, 0)} mm`,
    offset: 0,
    step: 4,
    view: 'fv',
    pos: 1,
  });

  const model3D = buildModel3DFromVerts(
    upright.vertices,
    upright.faces,
    upright.edges,
    upright.bodyVertexCount,
    isCircle ? 6 : 1
  );

  const shapeLabel = polygonNameFromSides(sideCount, isCircle).toLowerCase();
  const steps: ConstructionStep[] = [
    {
      stepNumber: 1,
      title: 'Establish Isometric 30° Axes',
      description: `Draw horizontal reference and two receding isometric axes at 30° left and 30° right, plus vertical Z-axis.`,
    },
    {
      stepNumber: 2,
      title: 'Construct Enclosing Isometric Box',
      description: `Layout the ${fmt(baseSize, 0)} × ${fmt(baseSize, 0)} × ${fmt(actualHeight, 0)} mm bounding prism and vertical axis centerline.`,
    },
    {
      stepNumber: 3,
      title: `Plot Visible ${solidKind === 'frustum' ? 'Frustum' : `${shapeLabel} ${solidKind}`} Edges`,
      description: `Locate bottom base (${baseSize} mm)${solidKind === 'frustum' ? ` and centered top face (${topSize} mm) at ${actualHeight} mm elevation` : ''} and join visible slant/vertical edges.`,
    },
    {
      stepNumber: 4,
      title: 'Add Hidden Edges & Dimensions',
      description: `Mark obscured rear edges dashed (optional in standard isometric views) and annotate base and height dimensions.`,
    },
  ];

  const metrics: ComputedMetric[] = [
    { label: 'Base Sides', value: isCircle ? 'Circular' : `${sideCount} sides` },
    { label: 'Bottom Base', value: fmt(baseSize, 1), unit: 'mm' },
    { label: 'Height', value: fmt(actualHeight, 1), unit: 'mm' },
    { label: 'Iso Axes', value: '30° / 30° / 90°' },
  ];

  return {
    problem,
    bounds: computeBounds(lines, circles, labels),
    xyLineY: origin.y,
    lines,
    arcs,
    circles,
    labels,
    dimensions,
    steps,
    metrics,
    model3D,
    models3D: {
      1: model3D,
      2: model3D,
      3: model3D,
    },
  };
}

export function solveProjection(problem: ParsedProblem): SolvedProjection {
  switch (problem.category) {
    case 'line':
      return solveLineProblem(problem);
    case 'plane':
      return solvePlaneProblem(problem);
    case 'isometric':
      return solveIsometricProblem(problem);
    case 'solid':
    default:
      return solveSolidProblem(problem);
  }
}
