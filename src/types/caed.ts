export type ProblemCategory = 'line' | 'plane' | 'solid' | 'isometric';

export type ProjectionStandard = 'first-angle' | 'third-angle';

export type PolygonKind = 'polygon' | 'triangle' | 'square' | 'pentagon' | 'hexagon' | 'circle';

export type SolidKind =
  | 'prism'
  | 'pyramid'
  | 'cylinder'
  | 'cone'
  | 'cube'
  | 'tetrahedron'
  | 'frustum';

export type RestingCondition = 'base' | 'edge' | 'corner';

export type OrthographicViewFilter = 'all' | 'fv' | 'tv' | 'sv';

export type PositionStageFilter = 'all' | 1 | 2 | 3;

export interface ParsedProblem {
  rawPrompt: string;
  category: ProblemCategory;
  title: string;
  subtitle: string;
  // Common geometric parameters
  shape: PolygonKind;
  sides: number; // 3..12 for polygonal bases (24 internally for circle)
  solidKind: SolidKind;
  baseSize: number; // mm (side length, diameter, or line length)
  topSize: number; // mm (used for frustum top base/diameter)
  height: number; // mm (axis height or prism/pyramid height)
  hA: number; // mm above HP (for points/lines)
  dA: number; // mm in front of VP (for points/lines)
  thetaHP: number; // degrees: inclination to HP (line/plane surface/solid axis)
  phiVP: number; // degrees: inclination to VP
  restingOn: RestingCondition;
  standard: ProjectionStandard;
}

export interface Point2D {
  x: number;
  y: number;
}

export type PrimitiveViewTag = 'fv' | 'tv' | 'sv' | 'ref';
export type PrimitivePosTag = 1 | 2 | 3 | 'sv' | 'ref';

export interface DrawingLine {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  layer: 'visible' | 'hidden' | 'construction' | 'projector' | 'center' | 'locus' | 'xy';
  step: number;
  view?: PrimitiveViewTag;
  pos?: PrimitivePosTag;
}

export interface DrawingArc {
  id: string;
  cx: number;
  cy: number;
  r: number;
  startAngle: number; // degrees
  endAngle: number; // degrees
  layer: 'construction' | 'projector' | 'visible' | 'angle';
  step: number;
  view?: PrimitiveViewTag;
  pos?: PrimitivePosTag;
}

export interface DrawingCircle {
  id: string;
  cx: number;
  cy: number;
  r: number;
  layer: 'visible' | 'hidden' | 'construction';
  step: number;
  view?: PrimitiveViewTag;
  pos?: PrimitivePosTag;
}

export interface DrawingLabel {
  id: string;
  x: number;
  y: number;
  text: string;
  align?: 'start' | 'middle' | 'end';
  tone?: 'primary' | 'secondary' | 'muted' | 'ink' | 'angle';
  step: number;
  view?: PrimitiveViewTag;
  pos?: PrimitivePosTag;
}

export interface DrawingDimension {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
  offset?: number;
  step: number;
  view?: PrimitiveViewTag;
  pos?: PrimitivePosTag;
}

export interface ConstructionStep {
  stepNumber: number;
  title: string;
  description: string;
}

export interface Vertex3D {
  x: number;
  y: number;
  z: number;
  label?: string;
}

export interface Face3D {
  indices: number[];
  color?: string;
}

export interface Edge3D {
  a: number;
  b: number;
  kind?: 'visible' | 'axis' | 'construction';
}

export interface Model3D {
  vertices: Vertex3D[];
  faces: Face3D[];
  edges: Edge3D[];
  projectionRays: { from: Vertex3D; toHP: Vertex3D; toVP: Vertex3D; toPP?: Vertex3D }[];
  boundsRadius: number;
}

export interface ComputedMetric {
  label: string;
  value: string;
  unit?: string;
}

export interface SolvedProjection {
  problem: ParsedProblem;
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
  xyLineY: number;
  lines: DrawingLine[];
  arcs: DrawingArc[];
  circles: DrawingCircle[];
  labels: DrawingLabel[];
  dimensions: DrawingDimension[];
  steps: ConstructionStep[];
  metrics: ComputedMetric[];
  model3D: Model3D;
  models3D: {
    1: Model3D;
    2: Model3D;
    3: Model3D;
  };
}

export interface LayerVisibility {
  construction: boolean;
  projectors: boolean;
  hidden: boolean;
  dimensions: boolean;
  labels: boolean;
  rays3D: boolean;
  sideView: boolean;
}

export interface AiPositionAnalysis {
  quadrant: string;
  position1: string;
  position2: string;
  position3: string;
}

export interface AiAnswerPayload {
  answer: string;
  positionAnalysis: AiPositionAnalysis;
  draftingChecklist: string[];
  recommendedPositionStage: PositionStageFilter;
  recommendedViewFilter: OrthographicViewFilter;
}

export interface AiSolveResponse {
  problem: ParsedProblem;
  solved: SolvedProjection;
  aiAnswer: AiAnswerPayload;
  source: 'gemini' | 'deterministic-fallback';
  model?: string;
  warning?: string;
}
