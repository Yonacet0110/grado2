const express = require('express');
const router = express.Router();
const { pool } = require('../db');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');

const JWT_SECRET = process.env.JWT_SECRET || 'change_this_secret';

// Middleware para verificar token
function verifyToken(req, res, next) {
  const auth = req.headers.authorization || '';
  const parts = auth.split(' ');
  const token = parts.length === 2 && parts[0] === 'Bearer' ? parts[1] : null;
  if (!token) return res.status(401).json({ error: 'No autorizado' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    req.user = payload;
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Token inválido' });
  }
}

// Middleware para verificar que sea admin o super_admin
function verifyAdmin(req, res, next) {
  if (!req.user || (req.user.rol !== 'admin' && req.user.rol !== 'super_admin')) {
    return res.status(403).json({ error: 'Acceso denegado: se requiere rol de administrador' });
  }
  next();
}

// Middleware para verificar que sea super_admin
function verifySuperAdmin(req, res, next) {
  if (!req.user || req.user.rol !== 'super_admin') {
    return res.status(403).json({ error: 'Acceso denegado: se requiere rol de super administrador' });
  }
  next();
}

// Listar solicitudes pendientes
router.get('/admin/pendientes', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT s.id, s.estatus, s.fecha_solicitud, s.fecha_cita,
              u.nombre AS estudiante, u.email, u.cedula,
              a.titulo AS ayuda
         FROM solicitudes s
         JOIN usuarios u ON u.id = s.usuario_id
         JOIN ayudas a ON a.id = s.ayuda_id
        WHERE s.estatus = 'Pendiente'
        ORDER BY s.fecha_solicitud DESC`
    );
    res.json(rows);
  } catch (err) {
    console.error('Error GET /admin/pendientes', err);
    res.status(500).json({ error: 'Error al obtener pendientes' });
  }
});

// Actualizar estatus de solicitud
router.put('/admin/actualizar-estatus', verifyToken, verifyAdmin, async (req, res) => {
  const { id, estatus, fecha_cita, observaciones } = req.body;
  if (!id || !estatus) {
    return res.status(400).json({ error: 'id y estatus son requeridos' });
  }
  if (!['Pendiente', 'Cita', 'Aprobado', 'Rechazado'].includes(estatus)) {
    return res.status(400).json({ error: 'Estatus inválido' });
  }
  try {
    const [result] = await pool.query(
      'UPDATE solicitudes SET estatus = ?, fecha_cita = ?, observaciones = ? WHERE id = ?',
      [estatus, fecha_cita || null, observaciones || null, id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Solicitud no encontrada' });
    }
    res.json({ ok: true });
  } catch (err) {
    console.error('Error PUT /admin/actualizar-estatus', err);
    res.status(500).json({ error: 'Error al actualizar estatus' });
  }
});

// Estadísticas simples para dashboard
router.get('/admin/stats', verifyToken, verifyAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT estatus, COUNT(*) AS total
         FROM solicitudes
        GROUP BY estatus`
    );
    res.json(rows);
  } catch (err) {
    console.error('Error GET /admin/stats', err);
    res.status(500).json({ error: 'Error al obtener estadísticas' });
  }
});

// Crear un nuevo administrador (solo para super_admin)
router.post('/admin/crear-admin', verifyToken, verifySuperAdmin, async (req, res) => {
  const { nombre, email, password, cedula = null, telefono = null, direccion = null } = req.body;
  if (!nombre || !email || !password) {
    return res.status(400).json({ error: 'Faltan campos obligatorios' });
  }

  const conn = await pool.getConnection();
  try {
    const [exists] = await conn.query('SELECT id FROM usuarios WHERE email = ?', [email]);
    if (exists.length) {
      return res.status(409).json({ error: 'El email ya está registrado' });
    }

    const hash = await bcrypt.hash(password, 10);
    const [result] = await conn.query(
      'INSERT INTO usuarios (nombre, email, password_hash, rol, cedula, telefono, direccion) VALUES (?,?,?,?,?,?,?)',
      [nombre, email, hash, 'admin', cedula || null, telefono || null, direccion || null]
    );

    const userId = result.insertId;
    res.status(201).json({ id: userId, nombre, email, rol: 'admin' });
  } catch (err) {
    console.error('Error POST /admin/crear-admin', err);
    res.status(500).json({ error: 'Error al crear administrador' });
  } finally {
    conn.release();
  }
});

module.exports = router;

