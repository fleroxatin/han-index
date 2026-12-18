// A dashed square marks the available character cell. Solid lines show how
// the layout divides it. Enclosures also emphasize the enclosing sides.
const diagrams = {
  LR: 'M11 2v18',
  LL: 'M8 2v18M14 2v18',
  UD: 'M2 11h18',
  UU: 'M2 8h18M2 14h18',
  RD: 'M2 20V2H20M8 20V8H20',
  RU: 'M2 2V20H20M8 2V14H20',
  LD: 'M2 2H20V20M2 8H14V20',
  LU: 'M2 20H20V2M2 14H14V2',
  OD: 'M2 20V2H20V20M7 20V7H15V20',
  OU: 'M2 2V20H20V2M7 2V15H15V2',
  OR: 'M20 2H2V20H20M20 7H7V15H20',
  OL: 'M2 2H20V20H2M2 7H15V15H2',
  OC: 'M6.5 6.5h9v9h-9Z',
  XX: 'M7 7h13v13H7Z',
  SU: 'M2 7h18M2 15h18M8 11h6',
  MI: 'M5 11h12M8 8l-3 3 3 3M14 8l3 3-3 3',
  RO: 'M11 16.5a5.5 5.5 0 1 0-5.5-5.5M3.5 8.6L5.5 11l2.4-2.4',
  RP: 'M3.5 9a7.8 7.8 0 0 1 14.9-1M14 8h4.5V3.5M18.5 13a7.8 7.8 0 0 1-14.9 1M8 14H3.5v4.5',
}

export function layoutIcon(code) {
  const make = tag => document.createElementNS('http://www.w3.org/2000/svg', tag)
  const svg = make('svg')
  svg.setAttribute('viewBox', '0 0 22 22')
  svg.setAttribute('aria-hidden', 'true')
  if (code !== 'RP') {
    const frame = make('rect')
    frame.setAttribute('x', 2)
    frame.setAttribute('y', 2)
    frame.setAttribute('width', code === 'XX' ? 13 : 18)
    frame.setAttribute('height', code === 'XX' ? 13 : 18)
    frame.setAttribute('stroke-width', '1.15')
    frame.setAttribute('stroke-dasharray', code === 'XX' ? '2 1.25' : '2 1.6')
    frame.setAttribute('stroke-dashoffset', 1)
    frame.setAttribute('opacity', .8)
    svg.append(frame)
  }
  const lines = make('path')
  lines.setAttribute('d', diagrams[code])
  lines.setAttribute('stroke-linecap', 'round')
  svg.append(lines)
  return svg
}
