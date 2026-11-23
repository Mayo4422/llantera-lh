import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RefreshCw, CarFront } from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import { ESTATUS, folio, vehiculoTexto } from '../utils/formato';
import TallerOrden from './TallerOrden';

function TarjetaOrden({ orden, onAbrir }) {
  return (
    <button
      type="button"
      className="taller-tarjeta"
      style={{ '--color': orden.color_hex }}
      onClick={() => onAbrir(orden.id_orden)}
    >
      <span className="taller-tarjeta-estatus">{orden.estatus}</span>
      <strong className="taller-tarjeta-vehiculo">{vehiculoTexto(orden)}</strong>
      <span className="taller-tarjeta-placas">{orden.placas || 'Sin placas'} · {orden.color}</span>
      <span className="taller-tarjeta-servicio">{orden.categoria}</span>
      <span className="taller-tarjeta-problema">{orden.problema_reportado}</span>
      <span className="taller-tarjeta-folio">{folio(orden.id_orden)}</span>
    </button>
  );
}

function Grupo({ titulo, ordenes, vacio, onAbrir }) {
  return (
    <section className="taller-grupo">
      <h2>{titulo} <span>{ordenes.length}</span></h2>
      {ordenes.length === 0 ? (
        <p className="taller-vacio">{vacio}</p>
      ) : (
        <div className="taller-tarjetas">
          {ordenes.map((o) => (
            <TarjetaOrden key={o.id_orden} orden={o} onAbrir={onAbrir} />
          ))}
        </div>
      )}
    </section>
  );
}

function TallerOrdenes() {
  const { peticion, usuario } = useAuth();
  const [parametros, setParametros] = useSearchParams();
  const [ordenes, setOrdenes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');

  const ordenAbierta = Number(parametros.get('orden')) || null;

  const cargar = useCallback(async () => {
    try {
      const datos = await peticion('/ordenes?abiertas=1');
      setOrdenes(datos.ordenes);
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

  const abrir = (id) => setParametros({ orden: String(id) });
  const cerrar = () => {
    setParametros({});
    cargar();
  };

  if (ordenAbierta) {
    return <TallerOrden idOrden={ordenAbierta} onRegresar={cerrar} />;
  }

  const mias = ordenes.filter((o) => Number(o.id_mecanico) === Number(usuario?.id_usuario));
  const enTrabajo = mias
    .filter((o) => Number(o.id_estatus) !== ESTATUS.TERMINADO)
    .sort((a, b) => String(a.fecha_llegada).localeCompare(String(b.fecha_llegada)));
  const terminadas = mias.filter((o) => Number(o.id_estatus) === ESTATUS.TERMINADO);
  const libres = ordenes
    .filter((o) => !o.id_mecanico)
    .sort((a, b) => String(a.fecha_llegada).localeCompare(String(b.fecha_llegada)));

  return (
    <div>
      <div className="taller-barra">
        <h1>Mis trabajos</h1>
        <button type="button" className="taller-boton-secundario" onClick={cargar}>
          <RefreshCw size={22} />
          Actualizar
        </button>
      </div>

      {error && <p role="alert" className="taller-error">{error}</p>}

      {cargando ? (
        <p className="taller-vacio">Cargando trabajos...</p>
      ) : (
        <>
          <Grupo
            titulo="En mis manos"
            ordenes={enTrabajo}
            vacio="No tienes trabajos en curso. Toma uno de los que están libres."
            onAbrir={abrir}
          />
          <Grupo
            titulo="Libres para tomar"
            ordenes={libres}
            vacio="No hay vehículos esperando mecánico."
            onAbrir={abrir}
          />
          {terminadas.length > 0 && (
            <Grupo
              titulo="Terminados (esperando entrega)"
              ordenes={terminadas}
              vacio=""
              onAbrir={abrir}
            />
          )}
          {ordenes.length === 0 && (
            <div className="taller-vacio taller-vacio-grande">
              <CarFront size={48} />
              <p>Por ahora no hay vehículos en el taller.</p>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default TallerOrdenes;
