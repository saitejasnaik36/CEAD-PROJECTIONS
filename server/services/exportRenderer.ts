/// <reference types="node" />
import type { LayerVisibility, SolvedProjection } from '../../src/types/caed';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function sanitizeDxfText(str: string): string {
  return str.replace(/[\r\n]+/g, ' ').trim();
}

function isItemVisible(
  layers: LayerVisibility,
  view?: string,
  pos?: string | number
): boolean {
  if (!layers.sideView && (view === 'sv' || pos === 'sv')) return false;
  return true;
}

function isLayerVisible(layers: LayerVisibility, layer: string): boolean {
  if (layer === 'hidden') return layers.hidden;
  if (layer === 'projector') return layers.projectors;
  if (layer === 'construction' || layer === 'locus') return layers.construction;
  return true;
}

const SVG_LINE_STYLES: Record<string, { stroke: string; width: number; dash?: string }> = {
  visible: { stroke: '#004ac6', width: 0.9 },
  hidden: { stroke: '#434655', width: 0.5, dash: '2.5 1.8' },
  projector: { stroke: '#737686', width: 0.3, dash: '1.2 1.2' },
  center: { stroke: '#006780', width: 0.4, dash: '5 1.5 1.2 1.5' },
  locus: { stroke: '#006780', width: 0.4, dash: '5 1.5 1.2 1.5' },
  construction: { stroke: '#94a3b8', width: 0.35 },
  xy: { stroke: '#131b2e', width: 0.65 },
};

const DXF_LAYER_MAP: Record<string, { name: string; color: number }> = {
  visible: { name: 'VISIBLE', color: 5 },
  hidden: { name: 'HIDDEN', color: 8 },
  projector: { name: 'PROJECTORS', color: 9 },
  construction: { name: 'CONSTRUCTION', color: 9 },
  center: { name: 'CENTER', color: 4 },
  locus: { name: 'LOCUS', color: 4 },
  xy: { name: 'XY_AXIS', color: 7 },
};

export function renderProjectionSVG(
  solved: SolvedProjection,
  activeStep: number,
  layers: LayerVisibility
): string {
  const { bounds, lines, arcs, circles, labels, dimensions, problem } = solved;
  const w = Math.max(120, bounds.maxX - bounds.minX);
  const h = Math.max(100, bounds.maxY - bounds.minY);
  const footerH = h * 0.16;
  const totalH = h + footerH;

  const lineSvg = lines
    .filter(
      (l) =>
        l.step <= activeStep &&
        isLayerVisible(layers, l.layer) &&
        isItemVisible(layers, l.view, l.pos)
    )
    .map((l) => {
      const style = SVG_LINE_STYLES[l.layer] ?? { stroke: '#131b2e', width: 0.7 };
      const dash = style.dash ? `stroke-dasharray="${style.dash}" ` : '';
      return `<line x1="${l.x1.toFixed(2)}" y1="${l.y1.toFixed(2)}" x2="${l.x2.toFixed(2)}" y2="${l.y2.toFixed(2)}" stroke="${style.stroke}" stroke-width="${style.width}" ${dash}stroke-linecap="round" />`;
    })
    .join('\n    ');

  const circleSvg = circles
    .filter(
      (c) =>
        c.step <= activeStep &&
        isLayerVisible(layers, c.layer) &&
        isItemVisible(layers, c.view, c.pos)
    )
    .map((c) => {
      const style = SVG_LINE_STYLES[c.layer] ?? { stroke: '#004ac6', width: 0.7 };
      const dash = style.dash ? ` stroke-dasharray="${style.dash}"` : '';
      return `<circle cx="${c.cx.toFixed(2)}" cy="${c.cy.toFixed(2)}" r="${c.r.toFixed(2)}" fill="none" stroke="${style.stroke}" stroke-width="${style.width}"${dash} />`;
    })
    .join('\n    ');

  const arcSvg = arcs
    .filter((a) => {
      if (a.step > activeStep || !isItemVisible(layers, a.view, a.pos)) return false;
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
      return `<path d="M ${x1.toFixed(2)} ${y1.toFixed(2)} A ${a.r.toFixed(2)} ${a.r.toFixed(2)} 0 0 ${sweep} ${x2.toFixed(2)} ${y2.toFixed(2)}" fill="none" stroke="${isAngle ? '#973400' : '#94a3b8'}" stroke-width="${isAngle ? '0.5' : '0.35'}" ${isAngle ? '' : 'stroke-dasharray="1.5 1.5"'} />`;
    })
    .join('\n    ');

  const labelSvg = (
    layers.labels
      ? labels.filter((t) => t.step <= activeStep && isItemVisible(layers, t.view, t.pos))
      : []
  )
    .map(
      (t) =>
        `<text x="${t.x.toFixed(2)}" y="${t.y.toFixed(2)}" font-family="JetBrains Mono, monospace" font-size="3.6" fill="${t.tone === 'angle' ? '#973400' : '#131b2e'}" text-anchor="${t.align || 'start'}">${escapeXml(t.text)}</text>`
    )
    .join('\n    ');

  const dimSvg = (
    layers.dimensions
      ? dimensions.filter((d) => d.step <= activeStep && isItemVisible(layers, d.view, d.pos))
      : []
  )
    .map((d) => {
      const mx = (d.x1 + d.x2) / 2;
      const my = (d.y1 + d.y2) / 2;
      return `<g>
        <line x1="${d.x1.toFixed(2)}" y1="${d.y1.toFixed(2)}" x2="${d.x2.toFixed(2)}" y2="${d.y2.toFixed(2)}" stroke="#973400" stroke-width="0.35" />
        <text x="${mx.toFixed(2)}" y="${(my - 1.5).toFixed(2)}" font-family="JetBrains Mono, monospace" font-size="3.2" fill="#973400" text-anchor="middle">${escapeXml(d.label)}</text>
      </g>`;
    })
    .join('\n    ');

  const titleBlockY = bounds.maxY;
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.minX.toFixed(2)} ${bounds.minY.toFixed(2)} ${w.toFixed(2)} ${totalH.toFixed(2)}" width="1200" height="${Math.round((1200 * totalH) / w)}">
  <rect x="${bounds.minX.toFixed(2)}" y="${bounds.minY.toFixed(2)}" width="${w.toFixed(2)}" height="${totalH.toFixed(2)}" fill="#faf8ff" />
  <rect x="${(bounds.minX + 2).toFixed(2)}" y="${(bounds.minY + 2).toFixed(2)}" width="${(w - 4).toFixed(2)}" height="${(totalH - 4).toFixed(2)}" fill="none" stroke="#131b2e" stroke-width="0.6" />
  <g>
    ${lineSvg}
    ${circleSvg}
    ${arcSvg}
    ${dimSvg}
    ${labelSvg}
  </g>
  <g transform="translate(${(bounds.minX + 2).toFixed(2)}, ${titleBlockY.toFixed(2)})">
    <rect x="0" y="0" width="${(w - 4).toFixed(2)}" height="${(footerH - 2).toFixed(2)}" fill="#ffffff" stroke="#131b2e" stroke-width="0.5" />
    <text x="4" y="${(footerH * 0.42).toFixed(2)}" font-family="Space Grotesk, sans-serif" font-size="4.2" font-weight="600" fill="#131b2e">${escapeXml(problem.title)}</text>
    <text x="4" y="${(footerH * 0.74).toFixed(2)}" font-family="JetBrains Mono, monospace" font-size="3.1" fill="#434655">${escapeXml(problem.subtitle)} · ${problem.standard.toUpperCase()} · SCALE 1:1</text>
  </g>
</svg>`;
}

export function renderProjectionDXF(
  solved: SolvedProjection,
  activeStep: number,
  layers: LayerVisibility
): string {
  const { lines, circles, labels } = solved;
  const parts: string[] = [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$INSUNITS',
    '70',
    '4',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
  ];

  for (const l of lines) {
    if (
      l.step > activeStep ||
      !isLayerVisible(layers, l.layer) ||
      !isItemVisible(layers, l.view, l.pos)
    ) {
      continue;
    }
    const meta = DXF_LAYER_MAP[l.layer] || DXF_LAYER_MAP.visible;
    parts.push(
      '0',
      'LINE',
      '8',
      meta.name,
      '62',
      String(meta.color),
      '10',
      l.x1.toFixed(4),
      '20',
      (-l.y1).toFixed(4),
      '30',
      '0.0',
      '11',
      l.x2.toFixed(4),
      '21',
      (-l.y2).toFixed(4),
      '31',
      '0.0'
    );
  }

  for (const c of circles) {
    if (
      c.step > activeStep ||
      !isLayerVisible(layers, c.layer) ||
      !isItemVisible(layers, c.view, c.pos)
    ) {
      continue;
    }
    const meta = DXF_LAYER_MAP[c.layer] || DXF_LAYER_MAP.visible;
    parts.push(
      '0',
      'CIRCLE',
      '8',
      meta.name,
      '62',
      String(meta.color),
      '10',
      c.cx.toFixed(4),
      '20',
      (-c.cy).toFixed(4),
      '30',
      '0.0',
      '40',
      c.r.toFixed(4)
    );
  }

  if (layers.labels) {
    for (const t of labels) {
      if (t.step > activeStep || !isItemVisible(layers, t.view, t.pos)) continue;
      parts.push(
        '0',
        'TEXT',
        '8',
        'ANNOTATIONS',
        '10',
        t.x.toFixed(4),
        '20',
        (-t.y).toFixed(4),
        '30',
        '0.0',
        '40',
        '3.5',
        '1',
        sanitizeDxfText(t.text)
      );
    }
  }

  parts.push('0', 'ENDSEC', '0', 'EOF');
  return parts.join('\n');
}
