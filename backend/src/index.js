const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 4000;
const UPLOAD_DIR = process.env.UPLOAD_DIR || 'uploads';

// Asegurar directorio de uploads
const uploadsPath = path.join(__dirname, '..', UPLOAD_DIR);
if (!fs.existsSync(uploadsPath)) {
  fs.mkdirSync(uploadsPath, { recursive: true });
}

// Configurar Multer para recibir múltiples archivos opcionales
const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsPath),
  filename: (req, file, cb) => {
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${unique}-${safeName}`);
  }
});
const upload = multer({ storage });

// Middlewares
app.use(cors());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(`/${UPLOAD_DIR}`, express.static(uploadsPath));

// Rutas
const publicRoutes = require('./routes/public');
const adminRoutes = require('./routes/admin');
const authRoutes = require('./routes/auth');

// DB pool (used to ensure superadmin exists)
const { pool } = require('./db');
const bcrypt = require('bcrypt');

// Inyección de multer en la ruta de crear solicitud (para campos + archivos)
app.post('/solicitar', upload.any(), (req, res, next) => {
  // Reenviar a la ruta real una vez que multer haya procesado los archivos
  req.url = '/solicitar';
  publicRoutes.handle(req, res, next);
});

app.use(publicRoutes);
app.use(authRoutes);
app.use(adminRoutes);

app.get('/health', (_req, res) => res.json({ ok: true }));

app.listen(PORT, () => {
  console.log(`API escuchando en http://localhost:${PORT}`);
});

// Asegurar que exista el superadmin definido en .env (si no existe, lo crea)
(async function ensureSuperAdmin() {
  const email = process.env.SUPER_ADMIN_EMAIL;
  const password = process.env.SUPER_ADMIN_PASSWORD;
  const nombre = process.env.SUPER_ADMIN_NAME || 'Super Administrador';
  if (!email || !password) {
    console.log('SUPER_ADMIN_EMAIL o SUPER_ADMIN_PASSWORD no definidos — omitiendo creación automática');
    return;
  }

  let conn;
  try {
    conn = await pool.getConnection();
    // Intentar actualizar enum rol si es necesario (no fatal)
    try {
      await conn.query("ALTER TABLE usuarios MODIFY rol ENUM('estudiante','admin','super_admin') NOT NULL DEFAULT 'estudiante'");
      console.log('Migración: columna rol actualizada para incluir super_admin (si fue necesario)');
    } catch (mErr) {
      console.warn('Advertencia migración rol:', mErr.message || mErr);
    }

    const [rows] = await conn.query('SELECT id, rol FROM usuarios WHERE email = ?', [email]);
    if (rows.length) {
      const existing = rows[0];
      if (existing.rol !== 'super_admin') {
        await conn.query('UPDATE usuarios SET rol = ? WHERE id = ?', ['super_admin', existing.id]);
        console.log('Superadmin existente actualizado a rol super_admin:', email);
      } else {
        console.log('Superadmin ya existe en la BD con rol super_admin:', email);
      }
      return;
    }

    const hash = await bcrypt.hash(password, 10);
    const [res] = await conn.query(
      'INSERT INTO usuarios (nombre, email, password_hash, rol, cedula, telefono, direccion) VALUES (?,?,?,?,?,?,?)',
      [nombre, email, hash, 'super_admin', null, null, null]
    );
    console.log('Superadmin creado con id', res.insertId, 'email', email);
  } catch (err) {
    console.error('Error al asegurar superadmin:', err.message || err);
  } finally {
    if (conn) conn.release();
  }
})();

