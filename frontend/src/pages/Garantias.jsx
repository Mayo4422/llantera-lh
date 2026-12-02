import { useCallback, useEffect, useState } from 'react';
import { ShieldCheck, ShieldX, ClipboardList, Search, RefreshCw, Filter, Eye, FileText } from 'lucide-react';

import DetalleOrden from '../components/DetalleOrden';
import Comprobante from '../components/Comprobante';
import { useAuth } from '../context/AuthContext';
import { Etiqueta, FilaVacia, Mensajes, Tarjeta } from '../components/Comunes';
import { fecha, folio } from '../utils/formato';

function Garantias() {
  const { peticion, usuario } = useAuth();
  const esRecepcion = usuario?.rol === 'Administrador' || usuario?.rol === 'Recepción';

  const [garantias, setGarantias] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState('');
  const [texto, setTexto] = useState('');
  const [busqueda, setBusqueda] = useState('');
  const [estado, setEstado] = useState('');
  const [detalle, setDetalle] = useState(null);
  const [comprobante, setComprobante] = useState(null);

  const cargar = useCallback(async () => {
    setCargando(true);

    const parametros = new URLSearchParams();
    if (busqueda) parametros.set('q', busqueda);
    if (estado) parametros.set('estado', estado);

    try {
      const datos = await peticion(`/garantias?${parametros}`);
      setGarantias(datos.garantias);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [peticion, busqueda, estado]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const buscar = (e) => {
    e.preventDefault();
    setBusqueda(texto.trim());
  };

  const vigentes = garantias.filter((g) => Number(g.vigente) === 1).length;

  return (
    <div className="contenedor">
      <div className="encabezado-pagina">
        <div>
          <h1>Garantías</h1>
          <p>Consulta si el servicio de un vehículo entregado sigue en garantía</p>
        </div>
      </div>

      <div className="estadisticas">
        <Tarjeta titulo="Servicios entregados" valor={garantias.length} icono={ClipboardList} />
        <Tarjeta titulo="Garantías vigentes" valor={vigentes} icono={ShieldCheck} />
        <Tarjeta titulo="Garantías vencidas" valor={garantias.length - vigentes} icono={ShieldX} />
      </div>

      <Mensajes error={error} />

      <div className="tarjeta-tabla">
        <div className="tabla-encabezado">
          <div>
            <h3>Servicios con garantía</h3>
            <p>Servicios generales: 30 días · Llantas: 2 años, contados desde la entrega</p>
          </div>

          <button type="button" className="boton-icono" onClick={cargar} disabled={cargando}
            title="Actualizar" aria-label="Actualizar garantías">
            <RefreshCw size={18} />
          </button>
        </div>

        <div className="tabla-filtros">
          <form className="filtro-busqueda" onSubmit={buscar}>
            <Search size={18} />
            <input
              type="search"
              placeholder="Buscar por placas, cliente, teléfono o folio y presiona Enter..."
              aria-label="Buscar garantías"
              value={texto}
              onChange={(e) => {
                setTexto(e.target.value);
                if (!e.target.value) setBusqueda('');
              }}
            />
          </form>

          <div className="filtro-rol">
            <Filter size={18} />
            <select aria-label="Filtrar por vigencia" value={estado} onChange={(e) => setEstado(e.target.value)}>
              <option value="">Todas</option>
              <option value="vigentes">Vigentes</option>
              <option value="vencidas">Vencidas</option>
            </select>
          </div>
        </div>

        <div className="tabla-responsive">
          <table className="tabla-datos">
            <thead>
              <tr>
                <th>Orden</th>
                <th>Cliente</th>
                <th>Vehículo</th>
                <th>Servicio</th>
                <th>Entregado</th>
                <th>Garantía hasta</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <FilaVacia columnas={7} titulo="Cargando garantías..." />
              ) : garantias.length === 0 ? (
                <FilaVacia
                  columnas={7}
                  icono={ShieldCheck}
                  titulo="No hay servicios entregados para mostrar"
                  texto="Las garantías aparecen cuando recepción confirma la entrega del vehículo."
                />
              ) : (
                garantias.map((g) => (
                  <tr key={g.id_orden}>
                    <td><strong>{folio(g.id_orden)}</strong></td>
                    <td>{g.cliente}<br /><small>{g.telefono_cliente}</small></td>
                    <td>{g.marca} {g.modelo} {g.anio}<br /><small>{g.placas || 'Sin placas'}</small></td>
                    <td>{g.categoria}<br /><small>{g.tipo_garantia} · {g.dias_garantia} días</small></td>
                    <td>{fecha(g.fecha_entrega, false)}</td>
                    <td>
                      {fecha(g.garantia_hasta, false)}
                      <br />
                      {Number(g.vigente) === 1
                        ? <Etiqueta texto={`Vigente · ${g.dias_restantes} días`} color="#16A34A" />
                        : <Etiqueta texto="Vencida" color="#DC2626" />}
                    </td>
                    <td>
                      {esRecepcion && (
                        <div className="acciones-tabla">
                          <button type="button" className="boton-icono" title="Ver orden"
                            aria-label={`Ver orden ${folio(g.id_orden)}`} onClick={() => setDetalle(g.id_orden)}>
                            <Eye size={16} />
                          </button>
                          <button type="button" className="boton-icono" title="Ver comprobante"
                            aria-label={`Ver comprobante de ${folio(g.id_orden)}`} onClick={() => setComprobante(g.id_orden)}>
                            <FileText size={16} />
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {detalle && <DetalleOrden idOrden={detalle} onCerrar={() => setDetalle(null)} onCambio={cargar} />}
      {comprobante && <Comprobante idOrden={comprobante} onCerrar={() => setComprobante(null)} />}
    </div>
  );
}

export default Garantias;
