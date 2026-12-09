const path = require('path');
const express = require('express');
const session = require('express-session');
const bcrypt = require('bcryptjs');
const sqlite3 = require('sqlite3').verbose();

const PORT = process.env.PORT || 3000;
const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'inventario.db');
const SESSION_SECRET = process.env.SESSION_SECRET || 'tu-amigo-secreto-de-desarrollo';

// ====== DATOS DE LA TIENDA (edítalos con tu información real) ======
const STORE = {
  name: 'Tu Amigo',
  slogan: 'Tecnología y accesorios electrónicos al mejor precio',
  about: 'Somos una tienda de electrónicos enfocada en ofrecer productos confiables, atención cercana y precios justos para tu día a día.',
  address: 'Av. Principal #123, Ciudad',
  mapUrl: '',
  hours: ['Lunes a viernes: 9:00 – 19:00', 'Sábados: 9:00 – 14:00', 'Domingos: cerrado'],
  phone: '+591 70000000',
  whatsapp: '59170000000',
  email: 'contacto@tuamigo.com',
  social: {
    facebook: 'https://facebook.com/tuamigo',
    instagram: 'https://instagram.com/tuamigo',
    tiktok: 'https://tiktok.com/@tuamigo',
  },
};

// Descripciones del catálogo de ejemplo
const SEED_DESC = {
  'AUD-001': 'Audífonos inalámbricos con Bluetooth, sonido estéreo y micrófono integrado. Ideales para música y llamadas.',
  'CAR-010': 'Cargador de pared USB-C de 20W con carga rápida, compatible con la mayoría de smartphones y tablets.',
  'CAB-005': 'Cable HDMI de 2 metros para conectar TV, monitores y consolas con imagen en alta definición.',
  'MOU-020': 'Mouse inalámbrico ergonómico con receptor USB y gran autonomía de batería.',
  'PAR-030': 'Parlante portátil de 10W con Bluetooth, sonido potente y diseño compacto para llevar a todas partes.',
  'MEM-064': 'Memoria USB de 64GB para almacenar y transportar tus archivos de forma rápida y segura.',
};

const db = new sqlite3.Database(DB_PATH);

// ---------- Helpers con promesas ----------
const run = (sql, params = []) =>
  new Promise((resolve, reject) =>
    db.run(sql, params, function (err) {
      err ? reject(err) : resolve({ lastID: this.lastID, changes: this.changes });
    })
  );
const get = (sql, params = []) =>
  new Promise((resolve, reject) => db.get(sql, params, (e, r) => (e ? reject(e) : resolve(r))));
const all = (sql, params = []) =>
  new Promise((resolve, reject) => db.all(sql, params, (e, r) => (e ? reject(e) : resolve(r))));

// Cola de escritura: evita que dos transacciones se mezclen en la misma conexión
let queue = Promise.resolve();
function transaction(fn) {
  const task = queue.then(async () => {
    await run('BEGIN IMMEDIATE');
    try {
      const result = await fn();
      await run('COMMIT');
      return result;
    } catch (err) {
      await run('ROLLBACK').catch(() => {});
      throw err;
    }
  });
  queue = task.catch(() => {});
  return task;
}

// ---------- Inicialización de la base de datos ----------
async function initDb() {
  await run('PRAGMA foreign_keys = ON');
  await run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`);
  await run(`CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    sku TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
    min_stock INTEGER NOT NULL DEFAULT 0 CHECK (min_stock >= 0),
    price REAL NOT NULL DEFAULT 0 CHECK (price >= 0),
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`);
  const cols = (await all('PRAGMA table_info(products)')).map((c) => c.name);
  if (!cols.includes('image_url')) await run('ALTER TABLE products ADD COLUMN image_url TEXT');
  if (!cols.includes('description')) await run('ALTER TABLE products ADD COLUMN description TEXT');
  if (!cols.includes('visible')) await run('ALTER TABLE products ADD COLUMN visible INTEGER NOT NULL DEFAULT 1');
  for (const [sku, d] of Object.entries(SEED_DESC)) {
    await run('UPDATE products SET description = ? WHERE sku = ? AND description IS NULL', [d, sku]);
  }
  await run(`CREATE TABLE IF NOT EXISTS movements (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    product_id INTEGER NOT NULL REFERENCES products(id),
    type TEXT NOT NULL CHECK (type IN ('ENTRADA','SALIDA')),
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    note TEXT,
    username TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now','localtime'))
  )`);

  const admin = await get('SELECT id FROM users WHERE username = ?', ['admin']);
  if (!admin) {
    await run('INSERT INTO users (username, password_hash) VALUES (?, ?)', [
      'admin',
      bcrypt.hashSync('admin123', 10),
    ]);
    console.log('Usuario inicial creado: admin / admin123');
  }

  const { total } = await get('SELECT COUNT(*) AS total FROM products');
  if (total === 0) {
    const seed = [
      ['AUD-001', 'Audífonos Bluetooth P47', 'Audio', 25, 8, 85],
      ['CAR-010', 'Cargador USB-C 20W', 'Accesorios', 40, 15, 60],
      ['CAB-005', 'Cable HDMI 2m', 'Cables', 6, 10, 35],
      ['MOU-020', 'Mouse inalámbrico', 'Periféricos', 18, 5, 70],
      ['PAR-030', 'Parlante portátil 10W', 'Audio', 3, 5, 150],
      ['MEM-064', 'Memoria USB 64GB', 'Almacenamiento', 30, 10, 55],
    ];
    for (const [sku, name, category, stock, min, price] of seed) {
      const r = await run(
        'INSERT INTO products (sku, name, category, stock, min_stock, price) VALUES (?,?,?,?,?,?)',
        [sku, name, category, stock, min, price]
      );
      await run(
        "INSERT INTO movements (product_id, type, quantity, note, username) VALUES (?, 'ENTRADA', ?, 'Stock inicial', 'sistema')",
        [r.lastID, stock]
      );
    }
    console.log('Catálogo inicial de ejemplo creado.');
  }
}

// ---------- Express ----------
const app = express();
app.set('trust proxy', 1);
app.use(express.json());
app.use(
  session({
    secret: SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { httpOnly: true, sameSite: 'lax', maxAge: 1000 * 60 * 60 * 8 },
  })
);
app.use(express.static(path.join(__dirname, 'public')));

const requireAuth = (req, res, next) =>
  req.session && req.session.user ? next() : res.status(401).json({ error: 'No autenticado' });

// Rutas públicas (tienda)
app.get('/api/public/store', (req, res) => res.json(STORE));
app.get('/api/public/products', async (req, res) => {
  try {
    const rows = await all('SELECT id, sku, name, category, price, image_url, description, stock, min_stock FROM products WHERE visible = 1 ORDER BY id DESC');
    res.json(
      rows.map(({ stock, min_stock, ...p }) => ({
        ...p,
        availability: stock <= 0 ? 'agotado' : stock <= min_stock ? 'pocas' : 'disponible',
      }))
    );
  } catch (e) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Autenticación
app.post('/api/login', async (req, res) => {
  try {
    const username = String(req.body.username || '').trim();
    const password = String(req.body.password || '');
    const user = await get('SELECT * FROM users WHERE username = ?', [username]);
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: 'Usuario o contraseña incorrectos' });
    }
    req.session.user = { id: user.id, username: user.username };
    res.json({ username: user.username });
  } catch (e) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});
app.post('/api/logout', (req, res) => req.session.destroy(() => res.json({ ok: true })));
app.get('/api/me', (req, res) =>
  req.session.user ? res.json(req.session.user) : res.status(401).json({ error: 'No autenticado' })
);

// Dashboard
app.get('/api/dashboard', requireAuth, async (req, res) => {
  try {
    const kpis = await get(`SELECT
      COUNT(*) AS total_products,
      COALESCE(SUM(stock),0) AS total_units,
      COALESCE(SUM(stock * price),0) AS total_value,
      COALESCE(SUM(CASE WHEN stock <= min_stock THEN 1 ELSE 0 END),0) AS low_stock
      FROM products`);
    const movements = await all(`SELECT m.id, m.type, m.quantity, m.note, m.username, m.created_at,
      p.sku, p.name FROM movements m JOIN products p ON p.id = m.product_id
      ORDER BY m.id DESC LIMIT 10`);
    res.json({ kpis, movements });
  } catch (e) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Productos
app.get('/api/products', requireAuth, async (req, res) => {
  try {
    res.json(await all('SELECT * FROM products ORDER BY name COLLATE NOCASE'));
  } catch (e) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});
app.post('/api/products', requireAuth, async (req, res) => {
  try {
    const sku = String(req.body.sku || '').trim().toUpperCase();
    const name = String(req.body.name || '').trim();
    const category = String(req.body.category || '').trim();
    const stock = Number(req.body.stock);
    const minStock = Number(req.body.min_stock);
    const price = Number(req.body.price);
    const imageUrl = String(req.body.image_url || '').trim();
    const description = String(req.body.description || '').trim().slice(0, 500);
    const visible = req.body.visible === false || req.body.visible === 0 ? 0 : 1;
    if (!sku || !name || !category) return res.status(400).json({ error: 'SKU, nombre y categoría son obligatorios' });
    if (!Number.isInteger(stock) || stock < 0) return res.status(400).json({ error: 'El stock debe ser un entero mayor o igual a 0' });
    if (!Number.isInteger(minStock) || minStock < 0) return res.status(400).json({ error: 'El stock mínimo debe ser un entero mayor o igual a 0' });
    if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: 'El precio debe ser un número mayor o igual a 0' });

    if (imageUrl && !/^https?:\/\//i.test(imageUrl)) return res.status(400).json({ error: 'La imagen debe ser una URL http(s) válida' });

    const id = await transaction(async () => {
      const r = await run(
        'INSERT INTO products (sku, name, category, stock, min_stock, price, image_url, description, visible) VALUES (?,?,?,?,?,?,?,?,?)',
        [sku, name, category, stock, minStock, price, imageUrl || null, description || null, visible]
      );
      if (stock > 0) {
        await run(
          "INSERT INTO movements (product_id, type, quantity, note, username) VALUES (?, 'ENTRADA', ?, 'Stock inicial', ?)",
          [r.lastID, stock, req.session.user.username]
        );
      }
      return r.lastID;
    });
    res.status(201).json(await get('SELECT * FROM products WHERE id = ?', [id]));
  } catch (e) {
    if (String(e.message).includes('UNIQUE')) return res.status(409).json({ error: 'Ya existe un producto con ese SKU' });
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Editar producto (el stock solo cambia mediante movimientos)
app.put('/api/products/:id', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const name = String(req.body.name || '').trim();
    const category = String(req.body.category || '').trim();
    const minStock = Number(req.body.min_stock);
    const price = Number(req.body.price);
    const imageUrl = String(req.body.image_url || '').trim();
    const description = String(req.body.description || '').trim().slice(0, 500);
    const visible = req.body.visible ? 1 : 0;
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Producto inválido' });
    if (!name || !category) return res.status(400).json({ error: 'Nombre y categoría son obligatorios' });
    if (!Number.isInteger(minStock) || minStock < 0) return res.status(400).json({ error: 'El stock mínimo debe ser un entero mayor o igual a 0' });
    if (!Number.isFinite(price) || price < 0) return res.status(400).json({ error: 'El precio debe ser un número mayor o igual a 0' });
    if (imageUrl && !/^https?:\/\//i.test(imageUrl)) return res.status(400).json({ error: 'La imagen debe ser una URL http(s) válida' });
    const changes = await transaction(async () =>
      (await run(
        'UPDATE products SET name = ?, category = ?, min_stock = ?, price = ?, image_url = ?, description = ?, visible = ? WHERE id = ?',
        [name, category, minStock, price, imageUrl || null, description || null, visible, id]
      )).changes
    );
    if (!changes) return res.status(404).json({ error: 'Producto no encontrado' });
    res.json(await get('SELECT * FROM products WHERE id = ?', [id]));
  } catch (e) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Mostrar u ocultar un producto en la tienda
app.patch('/api/products/:id/visibility', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) return res.status(400).json({ error: 'Producto inválido' });
    const changes = await transaction(async () =>
      (await run('UPDATE products SET visible = ? WHERE id = ?', [req.body.visible ? 1 : 0, id])).changes
    );
    if (!changes) return res.status(404).json({ error: 'Producto no encontrado' });
    res.json(await get('SELECT * FROM products WHERE id = ?', [id]));
  } catch (e) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});

// Movimientos
app.get('/api/movements', requireAuth, async (req, res) => {
  try {
    res.json(
      await all(`SELECT m.id, m.type, m.quantity, m.note, m.username, m.created_at, p.sku, p.name
        FROM movements m JOIN products p ON p.id = m.product_id ORDER BY m.id DESC LIMIT 100`)
    );
  } catch (e) {
    res.status(500).json({ error: 'Error del servidor' });
  }
});
app.post('/api/movements', requireAuth, async (req, res) => {
  try {
    const productId = Number(req.body.product_id);
    const type = String(req.body.type || '').toUpperCase();
    const quantity = Number(req.body.quantity);
    const note = String(req.body.note || '').trim().slice(0, 200);
    if (!Number.isInteger(productId)) return res.status(400).json({ error: 'Seleccione un producto' });
    if (!['ENTRADA', 'SALIDA'].includes(type)) return res.status(400).json({ error: 'Tipo de movimiento inválido' });
    if (!Number.isInteger(quantity) || quantity <= 0) return res.status(400).json({ error: 'La cantidad debe ser un entero mayor a 0' });

    const product = await transaction(async () => {
      const p = await get('SELECT * FROM products WHERE id = ?', [productId]);
      if (!p) throw Object.assign(new Error('Producto no encontrado'), { status: 404 });
      const delta = type === 'ENTRADA' ? quantity : -quantity;
      const r = await run('UPDATE products SET stock = stock + ? WHERE id = ? AND stock + ? >= 0', [delta, productId, delta]);
      if (r.changes === 0) {
        throw Object.assign(new Error(`Stock insuficiente: disponible ${p.stock}, solicitado ${quantity}`), { status: 400 });
      }
      await run('INSERT INTO movements (product_id, type, quantity, note, username) VALUES (?,?,?,?,?)', [
        productId, type, quantity, note, req.session.user.username,
      ]);
      return get('SELECT * FROM products WHERE id = ?', [productId]);
    });
    res.status(201).json(product);
  } catch (e) {
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Error del servidor' });
  }
});

app.use('/api', (req, res) => res.status(404).json({ error: 'Ruta no encontrada' }));

initDb()
  .then(() => app.listen(PORT, () => console.log(`Tu Amigo corriendo en http://localhost:${PORT}`)))
  .catch((err) => {
    console.error('Error al inicializar la base de datos:', err);
    process.exit(1);
  });
