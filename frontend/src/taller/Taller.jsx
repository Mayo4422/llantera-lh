import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Wrench, Bell, LogOut } from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import CampanaNotificaciones from '../components/CampanaNotificaciones';
import TallerOrdenes from './TallerOrdenes';
import TallerAvisos from './TallerAvisos';
import './taller.css';

function Taller() {
  const { usuario, cerrarSesion } = useAuth();
  const navigate = useNavigate();

  const salir = () => {
    cerrarSesion();
    navigate('/', { replace: true });
  };

  const primerNombre = usuario?.nombre_completo?.trim().split(/\s+/)[0] || '';

  return (
    <div className="taller">
      <header className="taller-encabezado">
        <div className="taller-saludo">
          <div className="logo-icono">LH</div>
          <div>
            <strong>Hola, {primerNombre}</strong>
            <small>Taller · Llantas y Servicios La Huerta</small>
          </div>
        </div>

        <div className="taller-encabezado-acciones">
          <CampanaNotificaciones />
          <button type="button" className="taller-boton-salir" onClick={salir}>
            <LogOut size={22} />
            Salir
          </button>
        </div>
      </header>

      <nav className="taller-pestanas" aria-label="Secciones del taller">
        <NavLink to="/ordenes" className={({ isActive }) => (isActive ? 'activa' : '')}>
          <Wrench size={24} />
          Mis trabajos
        </NavLink>
        <NavLink to="/notificaciones" className={({ isActive }) => (isActive ? 'activa' : '')}>
          <Bell size={24} />
          Avisos
        </NavLink>
      </nav>

      <main className="taller-contenido">
        <Routes>
          <Route path="/ordenes" element={<TallerOrdenes />} />
          <Route path="/notificaciones" element={<TallerAvisos />} />
          <Route path="*" element={<Navigate to="/ordenes" replace />} />
        </Routes>
      </main>
    </div>
  );
}

export default Taller;
