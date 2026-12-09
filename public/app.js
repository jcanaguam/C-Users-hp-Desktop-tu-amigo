(() => {
  const $ = (s) => document.querySelector(s);
  const money = (n) => 'Bs ' + Number(n).toLocaleString('es-BO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let products = [];
  let toastTimer;

  async function api(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      ...options,
      body: options.body ? JSON.stringify(options.body) : undefined,
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && url !== '/api/login') { showLogin(); throw new Error('Sesión expirada'); }
    if (!res.ok) throw new Error(data.error || 'Error inesperado');
    return data;
  }

  function toast(message, type = 'success') {
    const t = $('#toast');
    t.textContent = message;
    t.className = 'toast ' + type;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.add('hidden'), 3500);
  }

  // ---------- Vistas ----------
  function showLogin() {
    $('#app-view').classList.add('hidden');
    $('#login-view').classList.remove('hidden');
  }
  function showApp(username) {
    $('#login-view').classList.add('hidden');
    $('#app-view').classList.remove('hidden');
    $('#user-name').textContent = username;
    refreshAll();
  }
  function switchTab(name) {
    document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
    document.querySelectorAll('.panel').forEach((p) => p.classList.add('hidden'));
    $('#tab-' + name).classList.remove('hidden');
  }

  // ---------- Render ----------
  const typeBadge = (t) => `<span class="badge ${t.toLowerCase()}">${t}</span>`;

  function renderDashboard(d) {
    $('#kpi-products').textContent = d.kpis.total_products;
    $('#kpi-units').textContent = d.kpis.total_units;
    $('#kpi-value').textContent = money(d.kpis.total_value);
    $('#kpi-low').textContent = d.kpis.low_stock;
    $('#dash-movements').innerHTML = d.movements.length
      ? d.movements.map((m) => `<tr><td>${esc(m.created_at)}</td><td>${esc(m.sku)}</td><td>${esc(m.name)}</td><td>${typeBadge(m.type)}</td><td>${m.quantity}</td><td>${esc(m.username)}</td></tr>`).join('')
      : '<tr><td class="empty" colspan="6">Sin movimientos todavía</td></tr>';
  }

  function stockStatus(p) {
    if (p.stock <= 0) return '<span class="badge low">Agotado</span>';
    if (p.stock < p.min_stock) return '<span class="badge low">Stock bajo</span>';
    if (p.stock === p.min_stock) return '<span class="badge min">En mínimo</span>';
    return '<span class="badge ok">Óptimo</span>';
  }

  function renderProducts() {
    const q = $('#search').value.trim().toLowerCase();
    const list = products.filter((p) => !q || [p.sku, p.name, p.category].some((v) => v.toLowerCase().includes(q)));
    $('#products-body').innerHTML = list.length
      ? list.map((p) => `<tr class="${p.stock <= p.min_stock ? 'low-row' : ''} ${p.visible ? '' : 'hidden-row'}"><td>${productImage(p)}</td><td><strong>${esc(p.sku)}</strong></td><td>${esc(p.name)}</td><td>${esc(p.category)}</td><td>${p.stock}</td><td>${p.min_stock}</td><td>${money(p.price)}</td><td>${stockStatus(p)}</td><td><span class="badge ${p.visible ? 'ok' : 'off'}">${p.visible ? 'Visible' : 'Oculto'}</span></td><td><div class="row-actions"><button class="btn small" data-act="edit" data-id="${p.id}">Editar</button><button class="btn small" data-act="toggle" data-id="${p.id}">${p.visible ? 'Ocultar' : 'Mostrar'}</button></div></td></tr>`).join('')
      : '<tr><td class="empty" colspan="10">No se encontraron productos</td></tr>';
  }

  function renderProductSelect() {
    const sel = $('#mv-product');
    const current = sel.value;
    sel.innerHTML = products.map((p) => `<option value="${p.id}">${esc(p.sku)} · ${esc(p.name)} (stock: ${p.stock})</option>`).join('');
    if (current) sel.value = current;
  }

  function renderHistory(list) {
    $('#history-body').innerHTML = list.length
      ? list.map((m) => `<tr><td>${esc(m.created_at)}</td><td>${esc(m.sku)}</td><td>${esc(m.name)}</td><td>${typeBadge(m.type)}</td><td>${m.quantity}</td><td>${esc(m.note)}</td><td>${esc(m.username)}</td></tr>`).join('')
      : '<tr><td class="empty" colspan="7">Sin movimientos todavía</td></tr>';
  }

  async function refreshAll() {
    try {
      const [dash, prods, hist] = await Promise.all([api('/api/dashboard'), api('/api/products'), api('/api/movements')]);
      products = prods;
      renderDashboard(dash);
      renderProducts();
      renderProductSelect();
      renderHistory(hist);
    } catch (e) {
      if (e.message !== 'Sesión expirada') toast(e.message, 'error');
    }
  }

  // ---------- Eventos ----------
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#login-error');
    err.classList.add('hidden');
    try {
      const u = await api('/api/login', { method: 'POST', body: { username: $('#login-user').value, password: $('#login-pass').value } });
      $('#login-pass').value = '';
      showApp(u.username);
    } catch (ex) {
      err.textContent = ex.message;
      err.classList.remove('hidden');
    }
  });

  $('#logout-btn').addEventListener('click', async () => {
    await api('/api/logout', { method: 'POST' }).catch(() => {});
    showLogin();
  });

  document.querySelectorAll('.tab').forEach((b) => b.addEventListener('click', () => switchTab(b.dataset.tab)));
  $('#search').addEventListener('input', renderProducts);

  $('#product-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await api('/api/products', {
        method: 'POST',
        body: {
          sku: f.sku.value.trim().toUpperCase(), name: f.name.value, category: f.category.value, image_url: f.image_url.value.trim(), description: f.description.value.trim(), visible: f.visible.checked,
          stock: Number(f.stock.value), min_stock: Number(f.min_stock.value), price: Number(f.price.value),
        },
      });
      f.reset();
      toast('Producto registrado correctamente');
      refreshAll();
    } catch (ex) { toast(ex.message, 'error'); }
  });

  $('#movement-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      const p = await api('/api/movements', {
        method: 'POST',
        body: { product_id: Number(f.product_id.value), type: f.type.value, quantity: Number(f.quantity.value), note: f.note.value },
      });
      f.quantity.value = 1;
      f.note.value = '';
      toast(`Movimiento registrado. Stock actual de ${p.sku}: ${p.stock}`);
      refreshAll();
    } catch (ex) { toast(ex.message, 'error'); }
  });

  // Editar / ocultar productos
  const dlg = $('#edit-dialog');
  $('#products-body').addEventListener('click', async (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const p = products.find((x) => x.id === Number(btn.dataset.id));
    if (!p) return;
    if (btn.dataset.act === 'toggle') {
      try {
        await api(`/api/products/${p.id}/visibility`, { method: 'PATCH', body: { visible: !p.visible } });
        toast(p.visible ? `"${p.name}" ahora está oculto en la tienda` : `"${p.name}" ahora es visible en la tienda`);
        refreshAll();
      } catch (ex) { toast(ex.message, 'error'); }
      return;
    }
    const f = $('#edit-form');
    f.pid.value = p.id;
    $('#edit-sku').textContent = '· ' + p.sku;
    f.name.value = p.name;
    f.category.value = p.category;
    f.min_stock.value = p.min_stock;
    f.price.value = p.price;
    f.image_url.value = p.image_url || '';
    f.description.value = p.description || '';
    f.visible.checked = !!p.visible;
    $('#edit-error').classList.add('hidden');
    dlg.showModal();
  });
  $('#edit-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = e.target;
    try {
      await api(`/api/products/${f.pid.value}`, {
        method: 'PUT',
        body: {
          name: f.name.value, category: f.category.value, min_stock: Number(f.min_stock.value), price: Number(f.price.value),
          image_url: f.image_url.value.trim(), description: f.description.value.trim(), visible: f.visible.checked,
        },
      });
      dlg.close();
      toast('Producto actualizado correctamente');
      refreshAll();
    } catch (ex) {
      const err = $('#edit-error');
      err.textContent = ex.message;
      err.classList.remove('hidden');
    }
  });
  $('#edit-cancel').addEventListener('click', () => dlg.close());

  // ---------- Inicio ----------
  api('/api/me').then((u) => showApp(u.username)).catch(showLogin);
})();
