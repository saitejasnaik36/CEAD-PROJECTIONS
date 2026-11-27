import {
  ParsedProblem,
  PolygonKind,
  ProblemCategory,
  ProjectionStandard,
  RestingCondition,
  SolidKind,
} from '../types/caed';

function extractNumber(text: string, patterns: RegExp[], fallback: number): number {
  for (const re of patterns) {
    const m = text.match(re);
    if (m && m[1]) {
      const val = parseFloat(m[1]);
      if (!Number.isNaN(val) && Number.isFinite(val)) {
        return val;
      }
    }
  }
  return fallback;
}

export function polygonNameFromSides(sides: number, isCircle: boolean): string {
  if (isCircle) return 'Circular';
  const map: Record<number, string> = {
    3: 'Triangular',
    4: 'Square',
    5: 'Pentagonal',
    6: 'Hexagonal',
    7: 'Heptagonal',
    8: 'Octagonal',
    9: 'Nonagonal',
    10: 'Decagonal',
    11: 'Hendecagonal',
    12: 'Dodecagonal',
  };
  return map[sides] || `${sides}-Sided`;
}

function fixIndefiniteArticle(text: string): string {
  return text.replace(
    /\b(a|an)\s+(triangular|square|pentagonal|hexagonal|heptagonal|octagonal|nonagonal|decagonal|hendecagonal|dodecagonal|\d+\s*-?\s*sided)\b/gi,
    (_match, article: string, word: string) => {
      const needsAn = /^(octagonal|8\b|11\b)/i.test(word);
      const isCap = article[0] === article[0].toUpperCase();
      const nextArticle = needsAn ? (isCap ? 'An' : 'an') : isCap ? 'A' : 'a';
      return `${nextArticle} ${word}`;
    }
  );
}

export function updatePromptTextForSides(currentPrompt: string, newSides: number): string {
  const clamped = Math.max(3, Math.min(12, Math.round(newSides)));
  const polyAdj = polygonNameFromSides(clamped, false).toLowerCase();
  const trimmed = currentPrompt.trim();

  if (!trimmed) {
    return fixIndefiniteArticle(
      `A ${polyAdj} prism of 25mm base and 60mm axis rests on HP on one of its base edges with its axis inclined at 40° to HP and 30° to VP.`
    );
  }

  let next = trimmed;
  let replaced = false;

  // 1. Update explicit numeric side mentions ("7-sided", "8 sided", "6 sides", "sides = 7")
  if (/\b\d+\s*-?\s*sided\b/i.test(next)) {
    next = next.replace(/\b\d+(\s*-?\s*sided)\b/gi, `${clamped}$1`);
    replaced = true;
  }
  if (/\b\d+\s*sides?\b/i.test(next)) {
    next = next.replace(/\b\d+(\s*sides?)\b/gi, `${clamped}$1`);
    replaced = true;
  }
  if (/\bsides?\s*(?:=|is|of|:)\s*\d+\b/i.test(next)) {
    next = next.replace(/(\bsides?\s*(?:=|is|of|:)\s*)\d+\b/gi, `$1${clamped}`);
    replaced = true;
  }

  // 2. Replace named polygon adjectives (triangular..dodecagonal, circular)
  const polyAdjRegex =
    /\b(triangular|triangle|square|pentagonal|pentagon|hexagonal|hexagon|heptagonal|heptagon|octagonal|octagon|nonagonal|nonagon|dodecagonal|dodecagon|hendecagonal|hendecagon|decagonal|decagon|circular)\b/gi;
  if (polyAdjRegex.test(next)) {
    next = next.replace(polyAdjRegex, (match) => {
      const isCap = match[0] === match[0].toUpperCase();
      return isCap ? polyAdj.charAt(0).toUpperCase() + polyAdj.slice(1) : polyAdj;
    });
    replaced = true;
  }

  // 3. Replace fixed-shape solids (cylinder, cone, cube, tetrahedron)
  if (!replaced && /\b(cylinder|cone|cube|tetrahedron)\b/i.test(next)) {
    next = next.replace(/\b(cylinder|cone|cube|tetrahedron)\b/i, (match) => {
      const lower = match.toLowerCase();
      const targetKind = lower === 'cone' || lower === 'tetrahedron' ? 'pyramid' : 'prism';
      const isCap = match[0] === match[0].toUpperCase();
      const adj = isCap ? polyAdj.charAt(0).toUpperCase() + polyAdj.slice(1) : polyAdj;
      return `${adj} ${targetKind}`;
    });
    replaced = true;
  }

  // 4. Insert polygon adjective before prism/pyramid/frustum/lamina/plane/plate if missing
  if (!replaced && /\b(prism|pyramid|frustum|lamina|plane|plate|disc|disk)\b/i.test(next)) {
    next = next.replace(
      /\b(prism|pyramid|frustum|lamina|plane|plate|disc|disk)\b/i,
      `${polyAdj} $1`
    );
    replaced = true;
  }

  // 5. Fallback for non-polygonal prompts (e.g., straight line problems)
  if (!replaced) {
    next = `A ${polyAdj} prism of 25mm base and 60mm axis rests on HP on one of its base edges with its axis inclined at 40° to HP and 30° to VP.`;
  }

  return fixIndefiniteArticle(next);
}

function detectShapeAndSides(lower: string): { shape: PolygonKind; sides: number } {
  if (/(circ|cylinder|cone|sphere)/.test(lower)) {
    return { shape: 'circle', sides: 0 };
  }

  // Check explicit numeric side counts first: "7 sides", "8-sided", "sides = 7", "polygon of 9 sides"
  const explicitSides = extractNumber(
    lower,
    [
      /(\d+)\s*-?\s*sided/,
      /(?:with|of|having)\s*(\d+)\s*sides?/,
      /sides?\s*(?:=|is|of|:)?\s*(\d+)/,
      /(\d+)\s*sides?\b/,
    ],
    -1
  );
  if (explicitSides >= 3 && explicitSides <= 12) {
    const s = Math.round(explicitSides);
    const named: Record<number, PolygonKind> = {
      3: 'triangle',
      4: 'square',
      5: 'pentagon',
      6: 'hexagon',
    };
    return { shape: named[s] || 'polygon', sides: s };
  }

  if (/(triang|tetrahedron)/.test(lower)) return { shape: 'triangle', sides: 3 };
  if (/(square|cube)/.test(lower)) return { shape: 'square', sides: 4 };
  if (/pentagon/.test(lower)) return { shape: 'pentagon', sides: 5 };
  if (/hexagon/.test(lower)) return { shape: 'hexagon', sides: 6 };
  if (/heptagon/.test(lower)) return { shape: 'polygon', sides: 7 };
  if (/octagon/.test(lower)) return { shape: 'polygon', sides: 8 };
  if (/nonagon/.test(lower)) return { shape: 'polygon', sides: 9 };
  if (/dodecagon/.test(lower)) return { shape: 'polygon', sides: 12 };
  if (/hendecagon/.test(lower)) return { shape: 'polygon', sides: 11 };
  if (/decagon/.test(lower)) return { shape: 'polygon', sides: 10 };

  return { shape: 'hexagon', sides: 6 };
}

export function buildProblemTitleAndSubtitle(problem: Omit<ParsedProblem, 'title' | 'subtitle'>): {
  title: string;
  subtitle: string;
} {
  const { category, shape, sides, solidKind, baseSize, topSize, height, thetaHP, phiVP, restingOn } =
    problem;

  if (category === 'line') {
    return {
      title: `Straight Line AB (${baseSize} mm)`,
      subtitle: `θ = ${thetaHP}° to HP · φ = ${phiVP}° to VP · FV / TV / SV`,
    };
  }

  const isCircle = shape === 'circle' || solidKind === 'cylinder' || solidKind === 'cone';
  const shapeName = polygonNameFromSides(sides, isCircle);

  if (category === 'plane') {
    return {
      title: `${shapeName} Lamina (${isCircle ? 'Ø' : `${sides} sides · `}${baseSize} mm)`,
      subtitle: `Pos 1→3 · Resting on ${restingOn} · θ = ${thetaHP}° HP · φ = ${phiVP}° VP`,
    };
  }

  const prettyKind = solidKind.charAt(0).toUpperCase() + solidKind.slice(1);

  if (category === 'isometric') {
    const title =
      solidKind === 'frustum'
        ? `Frustum of ${shapeName} ${isCircle ? 'Cone' : 'Pyramid'}`
        : `Isometric ${isCircle ? '' : `${shapeName} `}${prettyKind}`;
    return {
      title,
      subtitle:
        solidKind === 'frustum'
          ? `${isCircle ? 'Circular' : `${sides} sides`} · Base ${baseSize} → Top ${topSize} mm · H ${height} mm`
          : `${isCircle ? 'Circular' : `${sides} sides`} · Base ${baseSize} mm · H ${height} mm`,
    };
  }

  const baseDesc =
    solidKind === 'cylinder' || solidKind === 'cone'
      ? `Ø${baseSize} × ${height} mm`
      : solidKind === 'cube'
        ? `${baseSize} mm edge`
        : `${sides} sides · ${baseSize} × ${height} mm`;

  return {
    title: `${isCircle || solidKind === 'cube' || solidKind === 'tetrahedron' ? '' : `${shapeName} `}${prettyKind} (${baseDesc})`,
    subtitle: `Pos 1→3 · ${restingOn} on HP · θ = ${thetaHP}° HP · φ = ${phiVP}° VP`,
  };
}

export function parseEngineeringPrompt(
  prompt: string,
  standard: ProjectionStandard = 'first-angle'
): ParsedProblem {
  const rawPrompt =
    prompt.trim() ||
    'A hexagonal prism of 25mm base and 60mm axis rests on HP on one of its base edges with its axis inclined at 40° to HP and 30° to VP.';
  const lower = rawPrompt.toLowerCase();

  // Determine category
  let category: ProblemCategory = 'solid';
  if (/isometric/.test(lower) || /frustum/.test(lower)) {
    category = 'isometric';
  } else if (
    /(lamina|plane|plate|disc|disk)/.test(lower) &&
    !/(prism|pyramid|cylinder|cone|cube|tetrahedron)/.test(lower)
  ) {
    category = 'plane';
  } else if (
    /\bline\b|\bpoint\b|ends?\s+[a-z]\b|true\s+length/.test(lower) &&
    !/(prism|pyramid|cylinder|cone|lamina)/.test(lower)
  ) {
    category = 'line';
  } else if (/(prism|pyramid|cylinder|cone|cube|tetrahedron|solid|sides?)/.test(lower)) {
    category = 'solid';
  }

  const { shape: detectedShape, sides: detectedSides } = detectShapeAndSides(lower);

  // Detect solid kind
  let solidKind: SolidKind = 'prism';
  if (/frustum/.test(lower)) solidKind = 'frustum';
  else if (/pyramid/.test(lower)) solidKind = 'pyramid';
  else if (/cylinder/.test(lower)) solidKind = 'cylinder';
  else if (/cone/.test(lower)) solidKind = 'cone';
  else if (/tetrahedron/.test(lower)) solidKind = 'tetrahedron';
  else if (/cube/.test(lower)) solidKind = 'cube';
  else if (/prism/.test(lower)) solidKind = 'prism';

  const shape: PolygonKind =
    solidKind === 'cylinder' || solidKind === 'cone'
      ? 'circle'
      : solidKind === 'cube'
        ? 'square'
        : solidKind === 'tetrahedron'
          ? 'triangle'
          : detectedShape;

  const sides =
    shape === 'circle'
      ? 0
      : solidKind === 'cube'
        ? 4
        : solidKind === 'tetrahedron'
          ? 3
          : Math.max(3, Math.min(12, detectedSides || 6));

  // Detect resting condition
  let restingOn: RestingCondition = 'edge';
  if (/(corner|apex|vertex)/.test(lower)) restingOn = 'corner';
  else if (/(edge|side)/.test(lower) && /(rest|on hp|in hp)/.test(lower)) restingOn = 'edge';
  else if (/on one of its edges/.test(lower) || /base edge/.test(lower)) restingOn = 'edge';

  // Angles
  const thetaHP = extractNumber(
    lower,
    [
      /(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)?\s*(?:to|with)\s*(?:the\s*)?h\.?p\.?/,
      /(?:inclined|inclination|angle)\s*(?:at|of)?\s*(\d+(?:\.\d+)?)\s*(?:°|deg)?\s*(?:to|with)?\s*h\.?p\.?/,
      /theta\s*=?\s*(\d+(?:\.\d+)?)/,
    ],
    category === 'line' ? 30 : category === 'plane' ? 45 : 40
  );

  const explicitlyParallelVP = /parallel\s+to\s+(?:the\s*)?v\.?p\.?/.test(lower);
  const phiVP = extractNumber(
    lower,
    [
      /(\d+(?:\.\d+)?)\s*(?:°|deg(?:rees?)?)?\s*(?:to|with)\s*(?:the\s*)?v\.?p\.?/,
      /phi\s*=?\s*(\d+(?:\.\d+)?)/,
    ],
    explicitlyParallelVP ? 0 : category === 'line' ? 45 : 30
  );

  if (category === 'line') {
    const baseSize = extractNumber(
      lower,
      [
        /(\d+(?:\.\d+)?)\s*mm\s*(?:long|length)/,
        /(?:length|long)\s*(?:of|is|=)?\s*(\d+(?:\.\d+)?)\s*mm/,
        /\bab\s*(?:is|=)?\s*(\d+(?:\.\d+)?)\s*mm/,
      ],
      70
    );
    const hA = extractNumber(
      lower,
      [
        /(\d+(?:\.\d+)?)\s*mm\s*above\s*(?:the\s*)?h\.?p\.?/,
        /above\s*h\.?p\.?\s*(?:by|is)?\s*(\d+(?:\.\d+)?)\s*mm/,
      ],
      15
    );
    const dA = extractNumber(
      lower,
      [
        /(\d+(?:\.\d+)?)\s*mm\s*in\s*front\s*of\s*(?:the\s*)?v\.?p\.?/,
        /in\s*front\s*of\s*v\.?p\.?\s*(?:by|is)?\s*(\d+(?:\.\d+)?)\s*mm/,
      ],
      20
    );

    let validTheta = Math.min(80, Math.max(0, thetaHP));
    let validPhi = Math.min(80, Math.max(0, phiVP));
    if (validTheta + validPhi >= 89) {
      validPhi = Math.max(5, 85 - validTheta);
    }

    const base: Omit<ParsedProblem, 'title' | 'subtitle'> = {
      rawPrompt,
      category,
      shape: 'square',
      sides: 4,
      solidKind: 'prism',
      baseSize,
      topSize: 0,
      height: baseSize,
      hA,
      dA,
      thetaHP: validTheta,
      phiVP: validPhi,
      restingOn: 'base',
      standard,
    };
    return { ...base, ...buildProblemTitleAndSubtitle(base) };
  }

  if (category === 'plane') {
    const baseSize = extractNumber(
      lower,
      [
        /(\d+(?:\.\d+)?)\s*mm\s*(?:side|edge|diameter|radius)/,
        /(?:side|edge|diameter)\s*(?:of|is|=)?\s*(\d+(?:\.\d+)?)\s*mm/,
      ],
      30
    );
    const base: Omit<ParsedProblem, 'title' | 'subtitle'> = {
      rawPrompt,
      category,
      shape,
      sides,
      solidKind: 'prism',
      baseSize,
      topSize: baseSize,
      height: 0,
      hA: 0,
      dA: 25,
      thetaHP: Math.min(85, Math.max(5, thetaHP)),
      phiVP: Math.min(85, Math.max(0, phiVP)),
      restingOn,
      standard,
    };
    return { ...base, ...buildProblemTitleAndSubtitle(base) };
  }

  if (category === 'isometric') {
    const bottomBase = extractNumber(
      lower,
      [
        /(\d+(?:\.\d+)?)\s*mm\s*(?:bottom|lower)\s*(?:base|side|diameter)?/,
        /(?:bottom|lower)\s*(?:base|side|diameter)\s*(?:of|is)?\s*(\d+(?:\.\d+)?)\s*mm/,
        /(\d+(?:\.\d+)?)\s*mm\s*(?:base|side|diameter|edge)/,
      ],
      40
    );
    const topBase = extractNumber(
      lower,
      [
        /(\d+(?:\.\d+)?)\s*mm\s*(?:top|upper)\s*(?:base|side|diameter)?/,
        /(?:top|upper)\s*(?:base|side|diameter)\s*(?:of|is)?\s*(\d+(?:\.\d+)?)\s*mm/,
      ],
      solidKind === 'frustum'
        ? Math.round(bottomBase * 0.5)
        : solidKind === 'pyramid' || solidKind === 'cone'
          ? 0
          : bottomBase
    );
    const height = extractNumber(
      lower,
      [
        /(\d+(?:\.\d+)?)\s*mm\s*(?:height|high|axis|tall|long)/,
        /(?:height|axis)\s*(?:of|is)?\s*(\d+(?:\.\d+)?)\s*mm/,
      ],
      50
    );

    const base: Omit<ParsedProblem, 'title' | 'subtitle'> = {
      rawPrompt,
      category,
      shape,
      sides,
      solidKind,
      baseSize: bottomBase,
      topSize: topBase,
      height,
      hA: 0,
      dA: 25,
      thetaHP: 90,
      phiVP: 0,
      restingOn: 'base',
      standard,
    };
    return { ...base, ...buildProblemTitleAndSubtitle(base) };
  }

  // Solid orthographic (3 positions + FV/TV/SV)
  const baseSize = extractNumber(
    lower,
    [
      /(\d+(?:\.\d+)?)\s*mm\s*(?:base|side|edge|diameter)/,
      /(?:base|side|diameter)\s*(?:of|is|=)?\s*(\d+(?:\.\d+)?)\s*mm/,
    ],
    25
  );
  const height = extractNumber(
    lower,
    [
      /(\d+(?:\.\d+)?)\s*mm\s*(?:axis|height|high|long)/,
      /(?:axis|height)\s*(?:of|is|=)?\s*(\d+(?:\.\d+)?)\s*mm/,
    ],
    solidKind === 'cube' ? baseSize : 60
  );

  const validTheta = Math.min(90, Math.max(10, thetaHP));
  const validPhi = Math.min(85, Math.max(0, phiVP));

  const base: Omit<ParsedProblem, 'title' | 'subtitle'> = {
    rawPrompt,
    category: 'solid',
    shape,
    sides,
    solidKind,
    baseSize,
    topSize:
      solidKind === 'pyramid' || solidKind === 'cone' || solidKind === 'tetrahedron'
        ? 0
        : solidKind === 'frustum'
          ? Math.max(8, Math.round(baseSize * 0.55))
          : baseSize,
    height,
    hA: 0,
    dA: 25,
    thetaHP: validTheta,
    phiVP: validPhi,
    restingOn,
    standard,
  };
  return { ...base, ...buildProblemTitleAndSubtitle(base) };
}
