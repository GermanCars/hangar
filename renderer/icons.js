// Line icons drawn for Hangar (24x24, stroked with currentColor).
const ICONS = (() => {
  const svg = (body, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${body}</svg>`;

  // 8-tooth cog outline
  const cog = (() => {
    const pts = [];
    const teeth = 8;
    for (let i = 0; i < teeth * 4; i++) {
      const a = (i / (teeth * 4)) * Math.PI * 2 - Math.PI / 2;
      const r = i % 4 < 2 ? 9.6 : 7.4;
      pts.push(`${(12 + r * Math.cos(a)).toFixed(2)} ${(12 + r * Math.sin(a)).toFixed(2)}`);
    }
    return `M${pts.join('L')}Z`;
  })();

  return {
    brand: svg('<path d="M12 2.5 20.5 7.3v9.4L12 21.5 3.5 16.7V7.3z"/><path d="M10 8.6v6.8l5.6-3.4z" class="solid"/>'),
    home: svg('<path d="M3.5 10.5 12 3.5l8.5 7"/><path d="M5.5 9v11.5h4.5v-6h4v6h4.5V9"/>'),
    heart: svg('<path d="M12 20s-7.4-4.4-9-9.1C1.8 7.6 4 4.5 7.3 4.5c2 0 3.5 1.1 4.7 2.8 1.2-1.7 2.7-2.8 4.7-2.8 3.3 0 5.5 3.1 4.3 6.4C19.4 15.6 12 20 12 20z"/>'),
    heartFill: svg('<path d="M12 20s-7.4-4.4-9-9.1C1.8 7.6 4 4.5 7.3 4.5c2 0 3.5 1.1 4.7 2.8 1.2-1.7 2.7-2.8 4.7-2.8 3.3 0 5.5 3.1 4.3 6.4C19.4 15.6 12 20 12 20z"/>', 'fill'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    refresh: svg('<path d="M19.5 9A8 8 0 0 0 5 7.5"/><path d="M4.5 3.5v4.5H9"/><path d="M4.5 15A8 8 0 0 0 19 16.5"/><path d="M19.5 20.5V16H15"/>'),
    search: svg('<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>'),
    play: svg('<path d="M7.5 4.8v14.4L19.5 12z"/>', 'fill'),
    cog: svg(`<path d="${cog}"/><circle cx="12" cy="12" r="3"/>`),
    folder: svg('<path d="M3.5 6.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v8.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z"/>'),
    external: svg('<path d="M14 4.5h5.5V10"/><path d="M19.5 4.5 11 13"/><path d="M18 14v4.5a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 4 18.5v-11A1.5 1.5 0 0 1 5.5 6H10"/>'),
    back: svg('<path d="M19.5 12h-15"/><path d="m10.5 6-6 6 6 6"/>'),
    close: svg('<path d="m6 6 12 12M18 6 6 18"/>'),
    star: svg('<path d="m12 3.5 2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8L3.5 9.7l5.9-.8z"/>', 'fill'),
    clock: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    grid: svg('<rect x="4" y="4" width="6.5" height="6.5" rx="1.3"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.3"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.3"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.3"/>'),
    chevronLeft: svg('<path d="m14.5 5-7 7 7 7"/>'),
    chevronRight: svg('<path d="m9.5 5 7 7-7 7"/>'),
    library: svg('<path d="M5 4.5v15M9.5 4.5v15"/><path d="m14 5.5 4.5-1 2.8 14.4-4.5 1z"/>'),
    trash: svg('<path d="M4.5 7h15M9.5 7V4.5h5V7"/><path d="M6.5 7l1 12.5h9L17.5 7"/>'),
    pencil: svg('<path d="M15.5 4.5l4 4L9 19H5v-4z"/>'),
    launcher: svg('<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 9h17"/><path d="M10 13.5l2.5 2.5 4-4"/>'),
  };
})();
