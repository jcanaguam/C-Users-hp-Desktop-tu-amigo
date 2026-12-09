(async () => {
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const money = (n) => 'Bs ' + Number(n).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const AV = { disponible: ['Disponible', 'ok'], pocas: ['Pocas unidades', 'low'], agotado: ['Agotado', 'out'] };
  let store, products = [], category = 'Todas';

  try {
    [store, products] = await Promise.all([
      fetch('/api/public/store').then((r) => r.json()),
      fetch('/api/public/products').then((r) => r.json()),
    ]);
  } catch (e) {
    $('#grid').innerHTML = '<p class="sub">No se pudo cargar el catálogo. Intenta nuevamente.</p>';
    return;
  }

  const wa = (text) => `https://wa.me/${store.whatsapp}?text=${encodeURIComponent(text)}`;

  // Datos de la tienda
  document.title = `${store.name} · Tienda de electrónicos`;
  $('#logo').textContent = store.name;
  $('#hero-title').textContent = store.name;
  $('#hero-slogan').textContent = store.slogan;
  $('#hero-wa').href = wa(`Hola ${store.name}, quisiera más información.`);
  $('#about').textContent = store.about;
  $('#address').textContent = store.address;
  if (store.mapUrl) { const m = $('#map'); m.href = store.mapUrl; m.classList.remove('hidden'); }
  $('#hours').innerHTML = store.hours.map(esc).join('<br>');
  $('#contact').innerHTML = [`Tel: ${esc(store.phone)}`, esc(store.email)].join('<br>');
  const links = { ...store.social, whatsapp: wa('Hola, quisiera más información.') };
  const names = { facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', whatsapp: 'WhatsApp' };
  $('#social').innerHTML = Object.entries(links)
    .filter(([, url]) => url)
    .map(([k, url]) => `<a class="s-${esc(k)}" href="${esc(url)}" target="_blank" rel="noopener">${esc(names[k] || k)}</a>`)
    .join('');
  $('#foot').textContent = `© ${new Date().getFullYear()} ${store.name}. Todos los derechos reservados.`;

  // Productos
  const card = (p) => {
    const [label, cls] = AV[p.availability] || AV.disponible;
    const msg = `Hola, me interesa el producto ${p.name} (${p.sku}).`;
    return `<article class="pcard" data-id="${p.id}" tabindex="0"><div class="pimgw">${productImage(p)}</div><div class="pbody">
      <span class="cat">${esc(p.category)}</span><h3>${esc(p.name)}</h3>
      <div class="prow"><strong>${money(p.price)}</strong><span class="tag ${cls}">${label}</span></div>
      <a class="btn solid small" href="${esc(wa(msg))}" target="_blank" rel="noopener">Consultar</a></div></article>`;
  };

  function renderChips() {
    const cats = ['Todas', ...new Set(products.map((p) => p.category))];
    $('#chips').innerHTML = cats.map((c) => `<button class="chip ${c === category ? 'active' : ''}" data-c="${esc(c)}">${esc(c)}</button>`).join('');
  }
  function renderGrid() {
    const q = $('#q').value.trim().toLowerCase();
    const list = products.filter((p) =>
      (category === 'Todas' || p.category === category) &&
      (!q || `${p.name} ${p.category} ${p.sku}`.toLowerCase().includes(q)));
    $('#grid').innerHTML = list.map(card).join('');
    $('#empty').classList.toggle('hidden', list.length > 0);
  }

  $('#featured').innerHTML = products.slice(0, 4).map(card).join('');
  $('#chips').addEventListener('click', (e) => {
    const b = e.target.closest('.chip');
    if (!b) return;
    category = b.dataset.c;
    renderChips();
    renderGrid();
  });
  $('#q').addEventListener('input', renderGrid);

  // Ventana emergente con la descripción del producto
  const dlg = $('#pmodal');
  function openProduct(id) {
    const p = products.find((x) => x.id === id);
    if (!p) return;
    const [label, cls] = AV[p.availability] || AV.disponible;
    $('#pmodal-body').innerHTML = `<div class="mimg">${productImage(p)}</div><div class="mtxt">
      <span class="cat">${esc(p.category)}</span><h3>${esc(p.name)}</h3>
      <div class="prow"><strong>${money(p.price)}</strong><span class="tag ${cls}">${label}</span></div>
      <p class="desc">${esc(p.description) || 'Consúltanos para conocer más detalles de este producto.'}</p>
      <small class="code">Código: ${esc(p.sku)}</small>
      <a class="btn solid" href="${esc(wa(`Hola, me interesa el producto ${p.name} (${p.sku}).`))}" target="_blank" rel="noopener">Consultar por WhatsApp</a></div>`;
    dlg.showModal();
  }
  document.addEventListener('click', (e) => {
    if (e.target === dlg || e.target.closest('#pclose')) return dlg.close();
    if (e.target.closest('a')) return;
    const c = e.target.closest('.pcard');
    if (c) openProduct(Number(c.dataset.id));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.classList && e.target.classList.contains('pcard')) openProduct(Number(e.target.dataset.id));
  });
  renderChips();
  renderGrid();
})();
