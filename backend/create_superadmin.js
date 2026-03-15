require('dotenv').config();
const { pool } = require('./src/db');
const bcrypt = require('bcrypt');

(async function() {
  const email = process.env.SUPER_ADMIN_EMAIL;
  const password = process.env.SUPER_ADMIN_PASSWORD;
  const nombre = process.env.SUPER_ADMIN_NAME || 'Super Administrador';
  if (!email || !password) {
    console.error('SUPER_ADMIN_EMAIL o SUPER_ADMIN_PASSWORD no definidos en .env');
    process.exit(1);
  }

  let conn;
  try {
    conn = await pool.getConnection();
    // Asegurar que la columna rol acepte el valor 'super_admin'
    try {
      await conn.query("ALTER TABLE usuarios MODIFY rol ENUM('estudiante','admin','super_admin') NOT NULL DEFAULT 'estudiante'");
      console.log('Migración: columna rol actualizada para incluir super_admin (si fue necesario)');
    } catch (mErr) {
      // Si la tabla no existe aún o la alteración falla, seguir intentando (no fatal)
      console.warn('Advertencia migración rol:', mErr.message || mErr);
    }

    const [rows] = await conn.query('SELECT id, rol FROM usuarios WHERE email = ?', [email]);
    if (rows.length) {
      const existing = rows[0];
      if (existing.rol !== 'super_admin') {
        await conn.query('UPDATE usuarios SET rol = ? WHERE id = ?', ['super_admin', existing.id]);
        console.log('Superadmin existente actualizado a rol super_admin:', email);
      } else {
        console.log('Superadmin ya existe con rol super_admin:', email);
      }
      process.exit(0);
    }
    const hash = await bcrypt.hash(password, 10);
    const [res] = await conn.query(
      'INSERT INTO usuarios (nombre, email, password_hash, rol, cedula, telefono, direccion) VALUES (?,?,?,?,?,?,?)',
      [nombre, email, hash, 'super_admin', null, null, null]
    );
    console.log('Superadmin creado con id', res.insertId, 'email', email);
    process.exit(0);
  } catch (err) {
    console.error('Error creando superadmin:', err.message || err);
    process.exit(1);
  } finally {
    if (conn) conn.release();
  }
})();
