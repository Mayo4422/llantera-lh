import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CarFront,
  Clock,
  CheckCircle2,
  CalendarCheck,
  Wallet,
  Search,
  Info,
  Eye,
  RefreshCw,
  Filter
} from 'lucide-react';

import Modal from '../components/Modal';
import DetalleOrden from '../components/DetalleOrden';
import Comprobante from '../components/Comprobante';
import { useAuth } from '../context/AuthContext';
import { useCatalogos } from '../hooks/useCatalogos';
import { Etiqueta, FilaVacia, Mensajes, Tarjeta } from '../components/Comunes';
import { ESTATUS, dinero, fecha, folio } from '../utils/formato';

const COBRO_INICIAL = {
  codigo_nota: '',
  total_cobrado: '',
  id_forma_pago: '',
  descuento: '0',
  motivo_descuento: ''
};

const TIPO_CLIENTE_MAYOREO = 2;

const ENTREGA_INICIAL = { cliente_conforme: true, observaciones: '' };

const situacion = (e) => {
  if (Number(e.id_estatus) === ESTATUS.ENTREGADO) return 'entregado';
  return e.id_cobro ? 'por_entregar' : 'por_cobrar';
};

const esHoy = (valor) => {
  if (!valor) return false;
  const d = new Date(String(valor).replace(' ', 'T'));
  return d.toDateString() === new Date().toDateString();
};

function ControlEntregas() {
  const { peticion, usuario } = useAuth();
  const { catalogos } = useCatalogos();

  const [entregas, setEntregas] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('pendientes');
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');

  const [ordenCobro, setOrdenCobro] = useState(null);
  const [cobro, setCobro] = useState({ ...COBRO_INICIAL });
  const [ordenEntrega, setOrdenEntrega] = useState(null);
  const [entrega, setEntrega] = useState({ ...ENTREGA_INICIAL });
  const [errorFormulario, setErrorFormulario] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [detalle, setDetalle] = useState(null);
  const [comprobante, setComprobante] = useState(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const datos = await peticion('/entregas');
      setEntregas(datos.entregas);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [peticion]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();

    return entregas.filter((e) => {
      const s = situacion(e);
      const coincideFiltro =
        filtro === 'todos' ||
        (filtro === 'pendientes' && s !== 'entregado') ||
        filtro === s;

      const coincideTexto = [folio(e.id_orden), e.cliente, e.placas, e.vehiculo, e.codigo_nota]
        .some((campo) => String(campo || '').toLowerCase().includes(texto));

      return coincideFiltro && coincideTexto;
    });
  }, [entregas, busqueda, filtro]);

  const cuenta = (s) => entregas.filter((e) => situacion(e) === s).length;
  const puedeDescontar =
    usuario?.rol === 'Administrador' && Number(ordenCobro?.id_tipo_cliente) === TIPO_CLIENTE_MAYOREO;
  const neto = Number(cobro.total_cobrado || 0) - (puedeDescontar ? Number(cobro.descuento || 0) : 0);

  const cerrarFormularios = useCallback(() => {
    setOrdenCobro(null);
    setOrdenEntrega(null);
    setErrorFormulario('');
  }, []);

  const guardarCobro = async () => {
    const total = Number(cobro.total_cobrado);
    const descuento = puedeDescontar ? Number(cobro.descuento || 0) : 0;

    if (!cobro.codigo_nota.trim()) return setErrorFormulario('Escribe el código de la nota de venta.');
    if (cobro.total_cobrado === '' || !Number.isFinite(total) || total < 0) {
      return setErrorFormulario('Ingresa el total cobrado.');
    }
    if (!cobro.id_forma_pago) return setErrorFormulario('Selecciona la forma de pago.');
    if (!Number.isFinite(descuento) || descuento < 0 || descuento > total) {
      return setErrorFormulario('El descuento debe estar entre 0 y el total.');
    }
    if (descuento > 0 && cobro.motivo_descuento.trim().length < 3) {
      return setErrorFormulario('Indica el motivo del descuento.');
    }

    setGuardando(true);

    try {
      const datos = await peticion(`/entregas/${ordenCobro.id_orden}/cobro`, {
        method: 'POST',
        body: {
          codigo_nota: cobro.codigo_nota.trim(),
          total_cobrado: total,
          id_forma_pago: Number(cobro.id_forma_pago),
          descuento,
          motivo_descuento: cobro.motivo_descuento.trim()
        }
      });
      setMensaje(datos.mensaje);
      cerrarFormularios();
      await cargar();
    } catch (err) {
      setErrorFormulario(err.message);
    } finally {
      setGuardando(false);
    }
  };

  const guardarEntrega = async () => {
    if (!entrega.cliente_conforme && entrega.observaciones.trim().length < 5) {
      return setErrorFormulario('Describe la inconformidad del cliente en las observaciones.');
    }

    setGuardando(true);

    try {
      const datos = await peticion(`/entregas/${ordenEntrega.id_orden}/entrega`, {
        method: 'POST',
        body: {
          cliente_conforme: entrega.cliente_conforme,
          observaciones: entrega.observaciones.trim()
        }
      });
      setMensaje(datos.mensaje);
      setComprobante(ordenEntrega.id_orden);
      cerrarFormularios();
      await cargar();
    } catch (err) {
      setErrorFormulario(err.message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="contenedor">
      <div className="encabezado-pagina">
        <div>
          <h1>Control de entregas</h1>
          <p>Cobro en recepción y entrega de los vehículos terminados</p>
        </div>
      </div>

      <div className="estadisticas">
        <Tarjeta titulo="Por cobrar" valor={cuenta('por_cobrar')} icono={Wallet} />
        <Tarjeta titulo="Cobrados, por entregar" valor={cuenta('por_entregar')} icono={Clock} />
        <Tarjeta titulo="Vehículos entregados" valor={cuenta('entregado')} icono={CheckCircle2} />
        <Tarjeta
          titulo="Entregas de hoy"
          valor={entregas.filter((e) => esHoy(e.fecha_entrega)).length}
          icono={CalendarCheck}
        />
      </div>

      <div className="entregas-aviso">
        <Info size={20} />
        <div>
          <strong>Proceso de entrega</strong>
          <p>
            Cuando el mecánico marca la orden como Terminado, recepción recibe una notificación.
            Primero se registra el cobro con el código de la nota y después se confirma la
            entrega. El sistema no permite entregar un vehículo sin cobro registrado.
          </p>
        </div>
      </div>

      <Mensajes error={error} mensaje={mensaje} />

      <div className="tarjeta-tabla">
        <div className="tabla-encabezado">
          <div>
            <h3>Registro de entregas</h3>
            <p>Órdenes terminadas y vehículos entregados</p>
          </div>

          <button type="button" className="boton-icono" onClick={cargar} disabled={cargando}
            title="Actualizar lista" aria-label="Actualizar entregas">
            <RefreshCw size={18} />
          </button>
        </div>

        <div className="tabla-filtros">
          <div className="filtro-busqueda">
            <Search size={18} />
            <input
              type="search"
              placeholder="Buscar por folio, cliente, placas o nota..."
              aria-label="Buscar entrega"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>

          <div className="filtro-rol">
            <Filter size={18} />
            <select aria-label="Filtrar entregas" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
              <option value="pendientes">Pendientes (por cobrar o entregar)</option>
              <option value="por_cobrar">Por cobrar</option>
              <option value="por_entregar">Cobrados, por entregar</option>
              <option value="entregado">Entregados</option>
              <option value="todos">Todos</option>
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
                <th>Terminado</th>
                <th>Cobro</th>
                <th>Entrega</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <FilaVacia columnas={7} titulo="Cargando entregas..." />
              ) : filtradas.length === 0 ? (
                <FilaVacia
                  columnas={7}
                  icono={CarFront}
                  titulo="No hay registros para mostrar"
                  texto="Las órdenes terminadas aparecerán aquí."
                />
              ) : (
                filtradas.map((e) => {
                  const s = situacion(e);

                  return (
                    <tr key={e.id_orden}>
                      <td><strong>{folio(e.id_orden)}</strong><br /><small>{e.categoria}</small></td>
                      <td>{e.cliente}<br /><small>{e.telefono_cliente}</small></td>
                      <td>{e.vehiculo}<br /><small>{e.placas || 'Sin placas'}</small></td>
                      <td>{fecha(e.fecha_terminado)}<br /><small>{e.mecanico}</small></td>
                      <td>
                        {e.id_cobro ? (
                          <>
                            <strong>{dinero(Number(e.total_cobrado) - Number(e.descuento))}</strong>
                            <br />
                            <small>Nota {e.codigo_nota} · {e.forma_pago}</small>
                          </>
                        ) : (
                          <Etiqueta texto="Por cobrar" color="#DC2626" />
                        )}
                      </td>
                      <td>
                        {e.id_entrega ? (
                          <>
                            <Etiqueta texto={e.estatus} color={e.color_hex} />
                            <br />
                            <small>{fecha(e.fecha_entrega)} · {e.entregado_por}</small>
                            {!Number(e.cliente_conforme) && <small className="aviso-piezas">Cliente inconforme</small>}
                          </>
                        ) : (
                          <Etiqueta texto="Listo para entrega" color="#16A34A" />
                        )}
                      </td>
                      <td>
                        <div className="acciones-tabla">
                          <button type="button" className="boton-icono" title="Ver orden"
                            aria-label={`Ver orden ${folio(e.id_orden)}`} onClick={() => setDetalle(e.id_orden)}>
                            <Eye size={16} />
                          </button>
                          {s === 'por_cobrar' && (
                            <button type="button" className="boton-texto" onClick={() => {
                              setCobro({ ...COBRO_INICIAL });
                              setErrorFormulario('');
                              setOrdenCobro(e);
                            }}>
                              Registrar cobro
                            </button>
                          )}
                          {s === 'por_entregar' && (
                            <button type="button" className="boton-texto boton-exito" onClick={() => {
                              setEntrega({ ...ENTREGA_INICIAL });
                              setErrorFormulario('');
                              setOrdenEntrega(e);
                            }}>
                              Confirmar entrega
                            </button>
                          )}
                          {s === 'entregado' && (
                            <button type="button" className="boton-texto" onClick={() => setComprobante(e.id_orden)}>
                              Comprobante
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

      <Modal
        abierto={Boolean(ordenCobro)}
        titulo={ordenCobro ? `Cobro de la orden ${folio(ordenCobro.id_orden)}` : ''}
        descripcion={ordenCobro ? `${ordenCobro.cliente} · ${ordenCobro.vehiculo}` : ''}
        onCerrar={cerrarFormularios}
        onGuardar={guardarCobro}
        guardando={guardando}
        textoGuardar="Registrar cobro"
      >
        {errorFormulario && <p role="alert" className="mensaje-error">{errorFormulario}</p>}

        <div className="formulario-columnas">
          <div className="campo-formulario">
            <label htmlFor="cobro-nota">Código de la nota</label>
            <input id="cobro-nota" type="text" maxLength={30} placeholder="Ej. A-10234"
              value={cobro.codigo_nota} onChange={(e) => setCobro({ ...cobro, codigo_nota: e.target.value })} />
          </div>
          <div className="campo-formulario">
            <label htmlFor="cobro-forma">Forma de pago</label>
            <select id="cobro-forma" value={cobro.id_forma_pago}
              onChange={(e) => setCobro({ ...cobro, id_forma_pago: e.target.value })}>
              <option value="">Selecciona</option>
              {catalogos.formasPago.map((f) => (
                <option key={f.id_forma_pago} value={f.id_forma_pago}>{f.nombre}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="formulario-columnas">
          <div className="campo-formulario">
            <label htmlFor="cobro-total">Total del servicio ($)</label>
            <input id="cobro-total" type="number" min={0} step="0.01" placeholder="0.00"
              value={cobro.total_cobrado} onChange={(e) => setCobro({ ...cobro, total_cobrado: e.target.value })} />
          </div>
          {puedeDescontar && (
            <div className="campo-formulario">
              <label htmlFor="cobro-descuento">Descuento mayoreo ($)</label>
              <input id="cobro-descuento" type="number" min={0} step="0.01"
                value={cobro.descuento} onChange={(e) => setCobro({ ...cobro, descuento: e.target.value })} />
            </div>
          )}
        </div>

        {Number(cobro.descuento) > 0 && (
          <div className="campo-formulario">
            <label htmlFor="cobro-motivo">Motivo del descuento</label>
            <input id="cobro-motivo" type="text" maxLength={200}
              value={cobro.motivo_descuento} onChange={(e) => setCobro({ ...cobro, motivo_descuento: e.target.value })} />
          </div>
        )}

        <p className="resumen-cobro">Importe a pagar: <strong>{dinero(neto > 0 ? neto : 0)}</strong></p>
      </Modal>

      <Modal
        abierto={Boolean(ordenEntrega)}
        titulo={ordenEntrega ? `Entrega de la orden ${folio(ordenEntrega.id_orden)}` : ''}
        descripcion={ordenEntrega ? `${ordenEntrega.cliente} · ${ordenEntrega.vehiculo}` : ''}
        onCerrar={cerrarFormularios}
        onGuardar={guardarEntrega}
        guardando={guardando}
        textoGuardar="Confirmar entrega"
      >
        {errorFormulario && <p role="alert" className="mensaje-error">{errorFormulario}</p>}

        {ordenEntrega && (
          <p className="resumen-cobro">
            Cobro registrado: nota <strong>{ordenEntrega.codigo_nota}</strong> por{' '}
            <strong>{dinero(Number(ordenEntrega.total_cobrado) - Number(ordenEntrega.descuento))}</strong>
          </p>
        )}

        <label className="campo-casilla">
          <input type="checkbox" checked={entrega.cliente_conforme}
            onChange={(e) => setEntrega({ ...entrega, cliente_conforme: e.target.checked })} />
          El cliente recibió el vehículo conforme
        </label>

        <div className="campo-formulario">
          <label htmlFor="entrega-obs">
            Observaciones {entrega.cliente_conforme ? '(opcional)' : '(obligatorio)'}
          </label>
          <textarea id="entrega-obs" rows={3} maxLength={300}
            value={entrega.observaciones} onChange={(e) => setEntrega({ ...entrega, observaciones: e.target.value })} />
        </div>
      </Modal>

      {detalle && <DetalleOrden idOrden={detalle} onCerrar={() => setDetalle(null)} onCambio={cargar} />}
      {comprobante && <Comprobante idOrden={comprobante} onCerrar={() => setComprobante(null)} />}
    </div>
  );
}

export default ControlEntregas;
