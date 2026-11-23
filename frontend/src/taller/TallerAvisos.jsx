import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck } from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import { avisarCambioNotificaciones, fecha, folio } from '../utils/formato';

function TallerAvisos() {
  const { peticion } = useAuth();
  const navigate = useNavigate();
  const [avisos, setAvisos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    try {
      const datos = await peticion('/notificaciones');
      setAvisos(datos.notificaciones);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [peticion]);

  useEffect(() => {
    cargar();
    window.addEventListener('notificacion-recibida', cargar);
    return () => window.removeEventListener('notificacion-recibida', cargar);
  }, [cargar]);

  const abrir = async (aviso) => {
    if (!Number(aviso.leida)) {
      try {
        await peticion(`/notificaciones/${aviso.id_notificacion}/leer`, { method: 'PATCH' });
        avisarCambioNotificaciones();
      } catch {
        return;
      }
    }
    navigate(`/ordenes?orden=${aviso.id_orden}`);
  };

  const leerTodos = async () => {
    try {
      await peticion('/notificaciones/leer-todas', { method: 'PATCH' });
      avisarCambioNotificaciones();
      cargar();
    } catch (err) {
      setError(err.message);
    }
  };

  const sinLeer = avisos.filter((a) => !Number(a.leida)).length;

  return (
    <div>
      <div className="taller-barra">
        <h1>Avisos {sinLeer > 0 && <span className="taller-contador">{sinLeer} nuevos</span>}</h1>
        {sinLeer > 0 && (
          <button type="button" className="taller-boton-secundario" onClick={leerTodos}>
            <CheckCheck size={22} />
            Marcar todos como vistos
          </button>
        )}
      </div>

      {error && <p role="alert" className="taller-error">{error}</p>}

      {cargando ? (
        <p className="taller-vacio">Cargando avisos...</p>
      ) : avisos.length === 0 ? (
        <div className="taller-vacio taller-vacio-grande">
          <Bell size={48} />
          <p>No tienes avisos.</p>
        </div>
      ) : (
        <ul className="taller-avisos">
          {avisos.map((a) => (
            <li key={a.id_notificacion}>
              <button
                type="button"
                className={Number(a.leida) ? 'leido' : 'nuevo'}
                onClick={() => abrir(a)}
              >
                <strong>{a.mensaje}</strong>
                <small>{folio(a.id_orden)} · {fecha(a.fecha_hora)}</small>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default TallerAvisos;
