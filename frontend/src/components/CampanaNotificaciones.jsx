import { useEffect, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { io } from 'socket.io-client';
import { Bell, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { API_URL } from '../utils/config';

function CampanaNotificaciones() {
  const { peticion, token, autenticado, usuario } = useAuth();
  const navigate = useNavigate();
  const [total, setTotal] = useState(0);
  const [aviso, setAviso] = useState(null);
  const requiereCambio = Boolean(usuario?.debe_cambiar_contrasena);

  useEffect(() => {
    if (!autenticado || requiereCambio) return undefined;

    let activo = true;

    const consultar = () =>
      peticion('/notificaciones/no-leidas')
        .then((datos) => activo && setTotal(datos.total))
        .catch(() => {});

    consultar();
    window.addEventListener('notificaciones-actualizadas', consultar);

    const socket = io(API_URL, { auth: { token } });

    socket.on('connect', consultar);

    socket.on('notificacion', (notificacion) => {
      consultar();
      setAviso(notificacion);
      window.dispatchEvent(new Event('notificacion-recibida'));
    });

    return () => {
      activo = false;
      socket.disconnect();
      window.removeEventListener('notificaciones-actualizadas', consultar);
    };
  }, [peticion, token, autenticado, requiereCambio]);

  useEffect(() => {
    if (!aviso) return undefined;

    const temporizador = setTimeout(() => setAviso(null), 6000);
    return () => clearTimeout(temporizador);
  }, [aviso]);

  const abrirAviso = () => {
    if (aviso?.id_orden) {
      navigate(`/ordenes?orden=${aviso.id_orden}`);
    }
    setAviso(null);
  };

  return (
    <>
      <NavLink
        to="/notificaciones"
        className="enlace-notificaciones"
        aria-label={`Ver notificaciones (${total} sin leer)`}
        title="Notificaciones"
      >
        <Bell size={20} />
        {total > 0 && (
          <span className="contador-notificaciones">
            {total > 99 ? '99+' : total}
          </span>
        )}
      </NavLink>

      {aviso && (
        <div className="aviso-flotante" role="status">
          <Bell size={20} />
          <button type="button" className="aviso-flotante-texto" onClick={abrirAviso}>
            <strong>Nueva notificación</strong>
            <span>{aviso.mensaje}</span>
          </button>
          <button
            type="button"
            className="aviso-flotante-cerrar"
            aria-label="Cerrar aviso"
            onClick={() => setAviso(null)}
          >
            <X size={16} />
          </button>
        </div>
      )}
    </>
  );
}

export default CampanaNotificaciones;
