import { ProblemCategory } from '../types/caed';

export interface SampleProblemItem {
  id: string;
  shortTitle: string;
  category: ProblemCategory;
  categoryLabel: string;
  prompt: string;
  difficulty: 'Fundamental' | 'Intermediate' | 'Advanced';
  keySpecs: string;
}

export const HERO_SAMPLE_CHIPS: SampleProblemItem[] = [
  {
    id: 'chip-lines',
    shortTitle: 'Projections of Points & Lines',
    category: 'line',
    categoryLabel: 'Points & Lines',
    prompt:
      'A line AB 70mm long has its end A 15mm above HP and 20mm in front of VP. It is inclined at 30° to HP and 45° to VP.',
    difficulty: 'Intermediate',
    keySpecs: 'TL 70 mm · θ = 30° · φ = 45°',
  },
  {
    id: 'chip-planes',
    shortTitle: 'Planes (Lamina)',
    category: 'plane',
    categoryLabel: 'Planes',
    prompt:
      'A regular pentagonal lamina of 30mm side rests on HP on one of its edges such that the surface is inclined at 45° to HP.',
    difficulty: 'Fundamental',
    keySpecs: 'Side 30 mm · Edge on HP · θ = 45°',
  },
  {
    id: 'chip-solids',
    shortTitle: 'Solids (Prisms & Pyramids)',
    category: 'solid',
    categoryLabel: 'Solids',
    prompt:
      'A hexagonal prism of 25mm base and 60mm axis rests on HP on one of its base edges with its axis inclined at 40° to HP.',
    difficulty: 'Intermediate',
    keySpecs: 'Base 25 mm · Axis 60 mm · θ = 40°',
  },
  {
    id: 'chip-isometric',
    shortTitle: 'Isometric Views',
    category: 'isometric',
    categoryLabel: 'Isometric',
    prompt:
      'Draw the isometric view of a frustum of a square pyramid of 40mm bottom base, 20mm top base, and 50mm height.',
    difficulty: 'Intermediate',
    keySpecs: '40 → 20 mm · Height 50 mm',
  },
];

export const ALL_SAMPLE_PROBLEMS: SampleProblemItem[] = [
  ...HERO_SAMPLE_CHIPS,
  {
    id: 'line-steep',
    shortTitle: 'Inclined Line AB (80mm)',
    category: 'line',
    categoryLabel: 'Points & Lines',
    prompt:
      'A line AB 80mm long has its end A 20mm above HP and 15mm in front of VP. It is inclined at 45° to HP and 30° to VP.',
    difficulty: 'Intermediate',
    keySpecs: 'TL 80 mm · θ = 45° · φ = 30°',
  },
  {
    id: 'line-shallow',
    shortTitle: 'Line AB Near Reference Planes',
    category: 'line',
    categoryLabel: 'Points & Lines',
    prompt:
      'A line AB 65mm long has its end A 10mm above HP and 12mm in front of VP. It is inclined at 25° to HP and 40° to VP.',
    difficulty: 'Fundamental',
    keySpecs: 'TL 65 mm · θ = 25° · φ = 40°',
  },
  {
    id: 'plane-hex-corner',
    shortTitle: 'Hexagonal Lamina on Corner',
    category: 'plane',
    categoryLabel: 'Planes',
    prompt:
      'A regular hexagonal lamina of 25mm side rests on HP on one of its corners with its surface inclined at 40° to HP and diagonal inclined at 35° to VP.',
    difficulty: 'Advanced',
    keySpecs: 'Side 25 mm · θ = 40° · φ = 35°',
  },
  {
    id: 'plane-square-vp',
    shortTitle: 'Square Lamina (Two-Plane Tilt)',
    category: 'plane',
    categoryLabel: 'Planes',
    prompt:
      'A square lamina of 35mm side rests on HP on one of its edges with its surface inclined at 35° to HP and resting edge inclined at 45° to VP.',
    difficulty: 'Intermediate',
    keySpecs: 'Side 35 mm · θ = 35° · φ = 45°',
  },
  {
    id: 'solid-sq-pyramid',
    shortTitle: 'Square Pyramid Inclined to HP & VP',
    category: 'solid',
    categoryLabel: 'Solids',
    prompt:
      'A square pyramid of 30mm base and 65mm axis rests on HP on one of its base edges with its axis inclined at 45° to HP and 30° to VP.',
    difficulty: 'Advanced',
    keySpecs: 'Base 30 mm · Axis 65 mm · θ = 45° · φ = 30°',
  },
  {
    id: 'solid-pent-pyramid',
    shortTitle: 'Pentagonal Pyramid on Base Edge',
    category: 'solid',
    categoryLabel: 'Solids',
    prompt:
      'A pentagonal pyramid of 25mm base and 60mm axis rests on HP on one of its base edges with its axis inclined at 35° to HP.',
    difficulty: 'Intermediate',
    keySpecs: 'Base 25 mm · Axis 60 mm · θ = 35°',
  },
  {
    id: 'solid-cone',
    shortTitle: 'Right Circular Cone Inclined to HP',
    category: 'solid',
    categoryLabel: 'Solids',
    prompt:
      'A cone of 40mm diameter and 60mm axis rests on HP on a point of its base rim with its axis inclined at 45° to HP.',
    difficulty: 'Intermediate',
    keySpecs: 'Dia 40 mm · Axis 60 mm · θ = 45°',
  },
  {
    id: 'solid-cylinder',
    shortTitle: 'Right Circular Cylinder on HP',
    category: 'solid',
    categoryLabel: 'Solids',
    prompt:
      'A cylinder of 36mm diameter and 55mm axis rests on HP on its base rim with its axis inclined at 40° to HP.',
    difficulty: 'Intermediate',
    keySpecs: 'Dia 36 mm · Axis 55 mm · θ = 40°',
  },
  {
    id: 'iso-frustum-cone',
    shortTitle: 'Frustum of Circular Cone',
    category: 'isometric',
    categoryLabel: 'Isometric',
    prompt:
      'Draw the isometric view of a frustum of a cone of 44mm bottom base diameter, 24mm top base diameter, and 50mm height.',
    difficulty: 'Intermediate',
    keySpecs: 'Ø44 → Ø24 mm · Height 50 mm',
  },
  {
    id: 'iso-hex-prism',
    shortTitle: 'Isometric Hexagonal Prism',
    category: 'isometric',
    categoryLabel: 'Isometric',
    prompt:
      'Draw the isometric view of a hexagonal prism of 25mm base side and 55mm height resting on HP.',
    difficulty: 'Fundamental',
    keySpecs: 'Base 25 mm · Height 55 mm',
  },
];
