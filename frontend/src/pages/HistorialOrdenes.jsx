import { useCallback, useEffect, useMemo, useState } from 'react';
import { History, ClipboardList, Activity, UserRound, Search, RefreshCw, Filter, Eye } from 'lucide-react';

import DetalleOrden from '../components/DetalleOrden';
import { useAuth } from '../context/AuthContext';
import { useCatalogos } from '../hooks/useCatalogos';
import { Etiqueta, FilaVacia, Mensajes, Tarjeta } from '../components/Comunes';
import { fecha, folio } from '../utils/formato';

function HistorialOrdenes() {
  const { peticion } = useAuth();
  const { catalogos } = useCatalogos();

  const [historial, setHistorial] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [estatus, setEstatus] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [detalle, setDetalle] = useState(null);

  const cargar = useCallback(async () => {
    setCargando(true);

    const parametros = new URLSearchParams();
    if (estatus) parametros.set('id_estatus', estatus);
    if (desde) parametros.set('desde', desde);
    if (hasta) parametros.set('hasta', hasta);

    try {
      const datos = await peticion(`/historial?${parametros}`);
      setHistorial(datos.historial);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [peticion, estatus, desde, hasta]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const filtrado = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();

    return historial.filter((h) =>
      [folio(h.id_orden), h.cliente, h.placas, h.usuario, h.comentario, h.vehiculo]
        .some((campo) => String(campo || '').toLowerCase().includes(texto))
    );
  }, [historial, busqueda]);

  const hoy = new Date().toDateString();

  return (
    <div className="contenedor">
      <div className="encabezado-pagina">
        <div>
          <h1>Historial de órdenes</h1>
          <p>Trazabilidad de los cambios de estatus de cada servicio</p>
        </div>
      </div>

      <div className="estadisticas">
        <Tarjeta titulo="Movimientos" valor={historial.length} icono={History} />
        <Tarjeta titulo="Órdenes involucradas" valor={new Set(historial.map((h) => h.id_orden)).size} icono={ClipboardList} />
        <Tarjeta
          titulo="Movimientos de hoy"
          valor={historial.filter((h) => new Date(String(h.fecha_hora).replace(' ', 'T')).toDateString() === hoy).length}
          icono={Activity}
        />
        <Tarjeta titulo="Usuarios participantes" valor={new Set(historial.map((h) => h.usuario)).size} icono={UserRound} />
      </div>

      <Mensajes error={error} />

      <div className="tarjeta-tabla">
        <div className="tabla-encabezado">
          <div>
            <h3>Movimientos registrados</h3>
            <p>Quién cambió cada orden, cuándo y por qué</p>
          </div>

          <button type="button" className="boton-icono" onClick={cargar} disabled={cargando}
            title="Actualizar" aria-label="Actualizar historial">
            <RefreshCw size={18} />
          </button>
        </div>

        <div className="tabla-filtros">
          <div className="filtro-busqueda">
            <Search size={18} />
            <input
              type="search"
              placeholder="Buscar por folio, cliente, placas, usuario o comentario..."
              aria-label="Buscar en el historial"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>

          <div className="filtro-rol">
            <Filter size={18} />
            <select aria-label="Filtrar por estatus" value={estatus} onChange={(e) => setEstatus(e.target.value)}>
              <option value="">Todos los estatus</option>
              {catalogos.estatus.map((e) => (
                <option key={e.id_estatus} value={e.id_estatus}>{e.nombre}</option>
              ))}
            </select>
          </div>

          <div className="filtro-fechas">
            <label>Desde <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
            <label>Hasta <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
          </div>
        </div>

        <div className="tabla-responsive">
          <table className="tabla-datos">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Orden</th>
                <th>Cliente / vehículo</th>
                <th>Estatus</th>
                <th>Comentario</th>
                <th>Usuario</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <FilaVacia columnas={7} titulo="Cargando historial..." />
              ) : filtrado.length === 0 ? (
                <FilaVacia columnas={7} icono={History} titulo="No hay movimientos para mostrar" />
              ) : (
                filtrado.map((h) => (
                  <tr key={h.id_historial}>
                    <td>{fecha(h.fecha_hora)}</td>
                    <td><strong>{folio(h.id_orden)}</strong></td>
                    <td>{h.cliente}<br /><small>{h.vehiculo} · {h.placas || 'Sin placas'}</small></td>
                    <td><Etiqueta texto={h.estatus} color={h.color_hex} /></td>
                    <td>{h.comentario || '—'}</td>
                    <td>{h.usuario}</td>
                    <td>
                      <button type="button" className="boton-icono" title="Ver orden"
                        aria-label={`Ver orden ${folio(h.id_orden)}`} onClick={() => setDetalle(h.id_orden)}>
                        <Eye size={16} />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {detalle && <DetalleOrden idOrden={detalle} onCerrar={() => setDetalle(null)} onCambio={cargar} />}
    </div>
  );
}

export default HistorialOrdenes;
