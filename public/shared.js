// Imágenes de producto: usa la URL guardada o genera una ilustración SVG según la categoría
(function () {
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ICONS = {
    speaker: '<rect x="24" y="14" width="32" height="52" rx="8"/><circle cx="40" cy="48" r="10"/><circle cx="40" cy="26" r="4"/>',
    audio: '<path d="M18 46V40a22 22 0 0 1 44 0v6"/><rect x="14" y="44" width="10" height="18" rx="4"/><rect x="56" y="44" width="10" height="18" rx="4"/>',
    plug: '<rect x="26" y="30" width="28" height="26" rx="5"/><path d="M32 30V18M48 30V18M40 56v8"/>',
    mouse: '<rect x="26" y="16" width="28" height="48" rx="14"/><path d="M40 16v18"/>',
    usb: '<rect x="28" y="30" width="24" height="34" rx="4"/><rect x="33" y="16" width="14" height="14"/>',
    box: '<path d="M16 28l24-12 24 12v28L40 68 16 56z"/><path d="M16 28l24 12 24-12M40 40v28"/>',
  };
  function iconFor(text) {
    const t = text.toLowerCase();
    if (/parlante|speaker|bocina/.test(t)) return 'speaker';
    if (/audio|sonido|aud[ií]fono|auricular/.test(t)) return 'audio';
    if (/cable|accesor|cargador|carg/.test(t)) return 'plug';
    if (/perif|mouse|rat[oó]n|teclado/.test(t)) return 'mouse';
    if (/almac|memoria|usb|disco/.test(t)) return 'usb';
    return 'box';
  }
  function placeholder(p) {
    let h = 0;
    for (const ch of p.category || '') h = (h * 31 + ch.charCodeAt(0)) % 360;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 80 80"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${h},70%,58%)"/><stop offset="1" stop-color="hsl(${(h + 40) % 360},70%,38%)"/></linearGradient></defs><rect width="80" height="80" fill="url(#g)"/><g fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${ICONS[iconFor((p.category || '') + ' ' + (p.name || ''))]}</g></svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  window.productImage = function (p) {
    const fallback = placeholder(p);
    const src = p.image_url ? esc(p.image_url) : fallback;
    return `<img class="pimg" src="${src}" alt="${esc(p.name)}" loading="lazy" onerror="this.onerror=null;this.src='${fallback}'">`;
  };
})();
