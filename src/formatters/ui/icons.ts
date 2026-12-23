// Inline geometry keeps offline reports independent of icon fonts and CDNs.
const paths = {
  gear: 'M10 2h4l.5 2.4 2 .9 2.2-1.1 2.7 3-1.4 2 .7 2.1 2.3.7-.5 3.8-2.5.1-1.3 1.8.7 2.3-3.6 1.7-1.6-1.8h-2.4L10 22l-3.6-1.6.6-2.5-1.5-1.7-2.4-.1L2 12.5l2.3-1 .5-2.3-1.5-2 2.7-3 2.2 1.1 1.5-.8zM15.6 12a3.6 3.6 0 1 1-7.2 0 3.6 3.6 0 0 1 7.2 0',
  eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Zm13 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  command: 'M8 8H5a3 3 0 1 1 3-3v14a3 3 0 1 1-3-3h14a3 3 0 1 1-3 3V5a3 3 0 1 1 3 3H8Z',
  alphabet: 'M3 11l3.5-8L10 11M4 9h5m-6 5h7l-7 7h7M17 4v16m-4-4 4 4 4-4',
  commit: 'M2 12h5m10 0h5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0',
  compare: 'M5 8a2.5 2.5 0 1 0 0-5 2.5 2.5 0 1 0 0 5v7a3 3 0 0 0 3 3h3m-3-3 3 3-3 3M19 16a2.5 2.5 0 1 0 0 5 2.5 2.5 0 1 0 0-5V9a3 3 0 0 0-3-3h-3m3 3-3-3 3-3',
  folderPlus: 'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z M12 10v7M8.5 13.5h7',
  more: 'M5 12h.3M12 12h.3M19 12h.3',
  pin: 'M9 3h9l-2 7 4 4v1H5v-1l4-4zM12.5 15v6',
  terminal: 'M3 4h18v16H3zM6 9l3 3-3 3m6 0h5',
  cube: 'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5M12 12v10',
  bolt: 'M13 2 4 14h7l-1 8 10-13h-8z',
  edit: 'm15 5 4 4M4 16l13-13 4 4L8 20l-5 1z',
  settings: 'M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0m6 10a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  remove: 'M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  folder: 'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z M3 10h18',
  open: 'M3 16V6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2M3 19l3-8h16l-3 8z',
  branch: 'M6 3v12m0 0a3 3 0 1 0 .01 0M18 9a3 3 0 1 0-.01 0M18 9c0 7-12 1-12 7',
  refresh: 'M20 11a8 8 0 1 0-2 7M20 5v6h-6',
  down: 'm6 9 6 6 6-6',
  up: 'm6 15 6-6 6 6',
  left: 'm15 6-6 6 6 6',
  right: 'm9 6 6 6-6 6',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0M15.5 15.5 21 21',
  copy: 'M9 9h11v12H9z M15 5V3H4v12h1',
  clipboard: 'M8 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 3h6v4H9zM8 12h8m-8 4h6',
  sun: 'M16 12a4 4 0 1 0-8 0 4 4 0 0 0 8 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5',
  moon: 'M20 15A9 9 0 0 1 9 4a8.7 8.7 0 1 0 11 11Z',
  keys: 'M2 5h20v14H2zM6 9h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M6 12h.1m3.9 0h.1m3.9 0h.1m3.9 0h.1M8 15.5h8',
  check: 'm5 12 4 4L19 6',
  circle: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
  alert: 'M10.3 4.5a2 2 0 0 1 3.4 0l8 13.5a2 2 0 0 1-1.7 3H4a2 2 0 0 1-1.7-3zM12 9v5m0 3v.2',
  time: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l3 2',
  files: 'M8 3h8l5 5v10H8zM16 3v5h5M3 7v14h13',
  list: 'M4 6h1m4 0h11M4 12h1m4 0h11M4 18h1m4 0h11',
  layers: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  graph: 'M2 9h6v6H2zM16 3h6v6h-6zM16 15h6v6h-6zM8 12h2q2 0 2-2V8q0-2 2-2h2M9 12h1q2 0 2 2v2q0 2 2 2h2',
  impact: 'M12 10v4m-2-2h4M6 6a8.5 8.5 0 0 0 0 12M18 6a8.5 8.5 0 0 1 0 12M8.5 8.5a5 5 0 0 0 0 7M15.5 8.5a5 5 0 0 1 0 7',
  expand: 'M4 10V4h6m4 0h6v6m0 4v6h-6m-4 0H4v-6',
  shrink: 'M10 4v6H4m16 0h-6V4m0 16v-6h6M4 14h6v6',
  plus: 'M5 12h14M12 5v14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M6 18 18 6',
  sort: 'M6 4v16m-4-4 4 4 4-4M13 6h9m-9 5h6m-6 5h3',
  code: 'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
  unified: 'M3 4h18v16H3zM7 8h10M7 12h6m-6 4h8',
  split: 'M3 4h18v16H3zM12 4v16',
  wrap: 'M3 6h18M3 11h14a3 3 0 0 1 0 6h-5m3-3-3 3 3 3M3 16h4',
  focus: 'M3 4h18v16H3zM9 4v16',
  link: 'M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 6a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5m0-9v.2'
};
export const iconSheet = '<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>' +
  Object.entries(paths).map(([name, d]) =>
    '<symbol viewBox="0 0 24 24" id="i-' + name + '"><path d="' + d + '"/></symbol>'
  ).join('') + '</defs></svg>';

export function icon(name: string, size = 16): string {
  return '<svg aria-hidden="true" width="' + size + '" height="' + size +
    '" class="icon"><use href="#i-' + name + '"/></svg>';
}
