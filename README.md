# Tu Amigo · Sistema web de inventarios

Prototipo funcional para la tienda de electrónicos **Tu Amigo**.
Stack: Node.js + Express, SQLite embebida (`inventario.db`), HTML/CSS/JS nativo.

## Ejecutar en local (VS Code)
```bash
npm install
npm start
```
Tienda pública: http://localhost:3000 — Panel de administración: http://localhost:3000/admin.html (`admin` / `admin123`).

Los datos de la tienda (dirección, horarios, teléfono, redes) se editan en el objeto `STORE` al inicio de `server.js`.

La base de datos, el usuario administrador y un catálogo de ejemplo se crean automáticamente al arrancar.

## Despliegue en Render (Web Service nativo de Node)
- Runtime/Language: **Node**
- Build Command: `npm install`
- Start Command: `npm start`
- Variable de entorno: `SESSION_SECRET` = una cadena larga y aleatoria

> En el plan gratuito de Render el disco es efímero: `inventario.db` se reinicia en cada despliegue o reinicio, y el sistema vuelve a crear el admin y el catálogo de ejemplo. Es suficiente para una presentación académica.

## Estructura
```
server.js          API, sesiones y base de datos
public/index.html  Página principal (inicio, catálogo, info y redes)
public/site.css    Estilos de la tienda
public/site.js     Lógica de la tienda
public/admin.html  Panel de administración (login)
public/styles.css  Estilos del panel
public/app.js      Lógica del panel
public/shared.js   Imágenes de producto (URL o ilustración por categoría)
```

## Panel de administración
- Productos: registrar, **editar** (nombre, categoría, mínimo, precio, imagen, descripción) y **ocultar/mostrar** en la tienda.
- El stock solo cambia mediante Movimientos (ENTRADA / SALIDA).
- En la tienda, al hacer clic en un producto se abre una ventana con su descripción.
