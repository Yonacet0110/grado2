import React, { useState } from 'react';
import { createAdmin } from './auth';

export default function CreateAdmin({ token }) {
  const [form, setForm] = useState({ nombre: '', email: '', password: '', cedula: '', telefono: '', direccion: '' });
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);

  const onChange = e => setForm({ ...form, [e.target.name]: e.target.value });

  const onSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setMessage(null);
    const data = { nombre: form.nombre, email: form.email, password: form.password, cedula: form.cedula, telefono: form.telefono, direccion: form.direccion };
    try {
      const res = await createAdmin(token, data);
      if (res.error) {
        setMessage({ type: 'error', text: res.error });
      } else {
        setMessage({ type: 'success', text: 'Administrador creado correctamente.' });
        setForm({ nombre: '', email: '', password: '', cedula: '', telefono: '', direccion: '' });
      }
    } catch (err) {
      setMessage({ type: 'error', text: 'Error al crear administrador' });
    }
    setLoading(false);
  };

  return (
    <div>
      <form className="create-admin-form" onSubmit={onSubmit} style={{marginTop:8}}>
        <div style={{display:'flex', gap:8}}>
          <input name="nombre" placeholder="Nombre" value={form.nombre} onChange={onChange} required />
          <input name="email" type="email" placeholder="Email" value={form.email} onChange={onChange} required />
        </div>
        <div style={{display:'flex', gap:8, marginTop:8}}>
          <input name="password" type="password" placeholder="Contraseña" value={form.password} onChange={onChange} required />
          <input name="cedula" placeholder="Cédula (opcional)" value={form.cedula} onChange={onChange} />
        </div>
        <div style={{display:'flex', gap:8, marginTop:8}}>
          <input name="telefono" placeholder="Teléfono (opcional)" value={form.telefono} onChange={onChange} />
          <input name="direccion" placeholder="Dirección (opcional)" value={form.direccion} onChange={onChange} />
        </div>
        <div style={{marginTop:8}}>
          <button className="btn primary" type="submit" disabled={loading}>{loading ? 'Creando...' : 'Crear administrador'}</button>
        </div>
        {message && <p style={{color: message.type === 'error' ? 'crimson' : 'green', marginTop:8}}>{message.text}</p>}
      </form>
    </div>
  );
}
