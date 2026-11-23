import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, BellRing, MailOpen, Package, Search, Inbox, CheckCheck, RefreshCw, Eye, Filter } from 'lucide-react';

import DetalleOrden from '../components/DetalleOrden';
import { useAuth } from '../context/AuthContext';
import { FilaVacia, Mensajes, Tarjeta } from '../components/Comunes';
import { avisarCambioNotificaciones, fecha, folio } from '../utils/formato';

const TIPOS = {
  PIEZA_SOLICITADA: 'Pieza',
  AUTORIZACION: 'Autorización',
  VEHICULO_TERMINADO: 'Vehículo terminado',
  CAMBIO_ESTATUS: 'Cambio de estatus',
  ORDEN_ASIGNADA: 'Orden asignada'
};

function Notificaciones() {
  const { peticion, usuario } = useAuth();

  const [notificaciones, setNotificaciones] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todas');
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [detalle, setDetalle] = useState(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const datos = await peticion('/notificaciones');
      setNotificaciones(datos.notificaciones);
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

  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();

    return notificaciones.filter((n) => {
      const leida = Number(n.leida) === 1;
      const coincideFiltro =
        filtro === 'todas' ||
        (filtro === 'sin-leer' && !leida) ||
        (filtro === 'leidas' && leida);

      const coincideTexto = [n.mensaje, n.origen, TIPOS[n.tipo], folio(n.id_orden)]
        .some((campo) => String(campo || '').toLowerCase().includes(texto));

      return coincideFiltro && coincideTexto;
    });
  }, [notificaciones, busqueda, filtro]);

  const sinLeer = notificaciones.filter((n) => Number(n.leida) !== 1).length;

  const marcar = async (n) => {
    try {
      await peticion(`/notificaciones/${n.id_notificacion}/leer`, { method: 'PATCH' });
      await cargar();
      avisarCambioNotificaciones();
    } catch (err) {
      setError(err.message);
    }
  };

  const marcarTodas = async () => {
    try {
      const datos = await peticion('/notificaciones/leer-todas', { method: 'PATCH' });
      setMensaje(datos.mensaje);
      await cargar();
      avisarCambioNotificaciones();
    } catch (err) {
      setError(err.message);
    }
  };

  const abrir = async (n) => {
    if (Number(n.leida) !== 1) await marcar(n);
    setDetalle(n.id_orden);
  };

  return (
    <div className="contenedor">
      <div className="encabezado-pagina">
        <div>
          <h1>Notificaciones</h1>
          <p>
            Comunicación operativa entre los trabajadores
            {usuario?.rol === 'Administrador' ? ' (como administrador ves los avisos de todos los roles)' : ''}
          </p>
        </div>

        <button type="button" className="boton-nuevo" onClick={marcarTodas} disabled={sinLeer === 0}>
          <CheckCheck size={18} />
          Marcar todas como leídas
        </button>
      </div>

      <div className="estadisticas">
        <Tarjeta titulo="Total de notificaciones" valor={notificaciones.length} icono={Bell} />
        <Tarjeta titulo="Sin leer" valor={sinLeer} icono={BellRing} />
        <Tarjeta titulo="Leídas" valor={notificaciones.length - sinLeer} icono={MailOpen} />
        <Tarjeta
          titulo="Avisos de piezas"
          valor={notificaciones.filter((n) => n.tipo === 'PIEZA_SOLICITADA').length}
          icono={Package}
        />
      </div>

      <Mensajes error={error} mensaje={mensaje} />

      <div className="tarjeta-tabla">
        <div className="tabla-encabezado">
          <div>
            <h3>Bandeja de notificaciones</h3>
            <p>Avisos de servicios, piezas y entregas</p>
          </div>

          <button type="button" className="boton-icono" onClick={cargar} disabled={cargando}
            title="Actualizar" aria-label="Actualizar notificaciones">
            <RefreshCw size={18} />
          </button>
        </div>

        <div className="tabla-filtros">
          <div className="filtro-busqueda">
            <Search size={18} />
            <input
              type="search"
              placeholder="Buscar notificación..."
              aria-label="Buscar notificación"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>

          <div className="filtro-rol">
            <Filter size={18} />
            <select aria-label="Filtrar notificaciones" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
              <option value="todas">Todas</option>
              <option value="sin-leer">Sin leer</option>
              <option value="leidas">Leídas</option>
            </select>
          </div>
        </div>

        <div className="tabla-responsive">
          <table className="tabla-datos">
            <thead>
              <tr>
                <th>Tipo</th>
                <th>Notificación</th>
                <th>Orden</th>
                <th>Fecha</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <FilaVacia columnas={6} titulo="Cargando notificaciones..." />
              ) : filtradas.length === 0 ? (
                <FilaVacia columnas={6} icono={Inbox} titulo="No hay notificaciones" texto="Los avisos de los trabajadores aparecerán aquí." />
              ) : (
                filtradas.map((n) => {
                  const leida = Number(n.leida) === 1;

                  return (
                    <tr key={n.id_notificacion} className={leida ? '' : 'fila-no-leida'}>
                      <td>{TIPOS[n.tipo] || n.tipo}</td>
                      <td>
                        {n.mensaje}
                        <br />
                        <small>De {n.origen}{usuario?.rol === 'Administrador' ? ` · para ${n.rol_destino}` : ''}</small>
                      </td>
                      <td>{folio(n.id_orden)}</td>
                      <td>{fecha(n.fecha_hora)}</td>
                      <td>{leida ? 'Leída' : <strong>Sin leer</strong>}</td>
                      <td>
                        <div className="acciones-tabla">
                          <button type="button" className="boton-icono" title="Ver orden"
                            aria-label={`Ver orden ${folio(n.id_orden)}`} onClick={() => abrir(n)}>
                            <Eye size={16} />
                          </button>
                          {!leida && (
                            <button type="button" className="boton-texto" onClick={() => marcar(n)}>
                              Marcar leída
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {detalle && <DetalleOrden idOrden={detalle} onCerrar={() => setDetalle(null)} onCambio={cargar} />}
    </div>
  );
}

export default Notificaciones;
