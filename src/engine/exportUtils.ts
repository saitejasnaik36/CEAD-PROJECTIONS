import { LayerVisibility, SolvedProjection } from '../types/caed';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportAsSVG(
  solved: SolvedProjection,
  activeStep: number,
  layers: LayerVisibility
) {
  const { bounds, lines, arcs, labels, dimensions, problem } = solved;
  const w = Math.max(120, bounds.maxX - bounds.minX);
  const h = Math.max(100, bounds.maxY - bounds.minY);
  const footerH = h * 0.16;
  const totalH = h + footerH;

  const isItemVisible = (view?: string, pos?: string | number): boolean => {
    if (!layers.sideView && (view === 'sv' || pos === 'sv')) return false;
    return true;
  };

  const isLayerVisible = (layer: string): boolean => {
    if (layer === 'hidden') return layers.hidden;
    if (layer === 'projector') return layers.projectors;
    if (layer === 'construction' || layer === 'locus') return layers.construction;
    return true;
  };

  const lineSvg = lines
    .filter((l) => l.step <= activeStep && isLayerVisible(l.layer) && isItemVisible(l.view, l.pos))
    .map((l) => {
      let stroke = '#131b2e';
      let sw = 0.7;
      let dash = '';
      if (l.layer === 'visible') {
        stroke = '#004ac6';
        sw = 0.9;
      } else if (l.layer === 'hidden') {
        stroke = '#434655';
        sw = 0.5;
        dash = 'stroke-dasharray="2.5 1.8"';
      } else if (l.layer === 'projector') {
        stroke = '#737686';
        sw = 0.3;
        dash = 'stroke-dasharray="1.2 1.2"';
      } else if (l.layer === 'center' || l.layer === 'locus') {
        stroke = '#006780';
        sw = 0.4;
        dash = 'stroke-dasharray="5 1.5 1.2 1.5"';
      } else if (l.layer === 'construction') {
        stroke = '#94a3b8';
        sw = 0.35;
      } else if (l.layer === 'xy') {
        stroke = '#131b2e';
        sw = 0.65;
      }
      return `<line x1="${l.x1.toFixed(2)}" y1="${l.y1.toFixed(2)}" x2="${l.x2.toFixed(2)}" y2="${l.y2.toFixed(2)}" stroke="${stroke}" stroke-width="${sw}" ${dash} stroke-linecap="round" />`;
    })
    .join('\n    ');

  const arcSvg = arcs
    .filter((a) => {
      if (a.step > activeStep || !isItemVisible(a.view, a.pos)) return false;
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
    layers.labels ? labels.filter((t) => t.step <= activeStep && isItemVisible(t.view, t.pos)) : []
  )
    .map(
      (t) =>
        `<text x="${t.x.toFixed(2)}" y="${t.y.toFixed(2)}" font-family="JetBrains Mono, monospace" font-size="3.6" fill="${t.tone === 'angle' ? '#973400' : '#131b2e'}" text-anchor="${t.align || 'start'}">${escapeXml(t.text)}</text>`
    )
    .join('\n    ');

  const dimSvg = (
    layers.dimensions
      ? dimensions.filter((d) => d.step <= activeStep && isItemVisible(d.view, d.pos))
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
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${bounds.minX.toFixed(2)} ${bounds.minY.toFixed(2)} ${w.toFixed(2)} ${totalH.toFixed(2)}" width="1200" height="${Math.round((1200 * totalH) / w)}">
  <rect x="${bounds.minX.toFixed(2)}" y="${bounds.minY.toFixed(2)}" width="${w.toFixed(2)}" height="${totalH.toFixed(2)}" fill="#faf8ff" />
  <rect x="${(bounds.minX + 2).toFixed(2)}" y="${(bounds.minY + 2).toFixed(2)}" width="${(w - 4).toFixed(2)}" height="${(totalH - 4).toFixed(2)}" fill="none" stroke="#131b2e" stroke-width="0.6" />
  <g>
    ${lineSvg}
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

  const slug = problem.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  downloadBlob(svg, `caed-${slug}.svg`, 'image/svg+xml;charset=utf-8');
}

export function exportAsDXF(
  solved: SolvedProjection,
  activeStep: number,
  layers: LayerVisibility
) {
  const { lines, labels, problem } = solved;
  const parts: string[] = [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$INSUNITS',
    '70',
    '4', // millimeters
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'ENTITIES',
  ];

  const isItemVisible = (view?: string, pos?: string | number): boolean => {
    if (!layers.sideView && (view === 'sv' || pos === 'sv')) return false;
    return true;
  };

  const isLayerVisible = (layer: string): boolean => {
    if (layer === 'hidden') return layers.hidden;
    if (layer === 'projector') return layers.projectors;
    if (layer === 'construction' || layer === 'locus') return layers.construction;
    return true;
  };

  const layerMap: Record<string, { name: string; color: number }> = {
    visible: { name: 'VISIBLE', color: 5 },
    hidden: { name: 'HIDDEN', color: 8 },
    projector: { name: 'PROJECTORS', color: 9 },
    construction: { name: 'CONSTRUCTION', color: 9 },
    center: { name: 'CENTER', color: 4 },
    locus: { name: 'LOCUS', color: 4 },
    xy: { name: 'XY_AXIS', color: 7 },
  };

  for (const l of lines) {
    if (l.step > activeStep || !isLayerVisible(l.layer) || !isItemVisible(l.view, l.pos)) continue;
    const meta = layerMap[l.layer] || layerMap.visible;
    // Invert Y so DXF +Y is upward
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

  if (layers.labels) {
    for (const t of labels) {
      if (t.step > activeStep || !isItemVisible(t.view, t.pos)) continue;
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
        t.text
      );
    }
  }

  parts.push('0', 'ENDSEC', '0', 'EOF');
  const slug = problem.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  downloadBlob(parts.join('\n'), `caed-${slug}.dxf`, 'application/dxf');
}
