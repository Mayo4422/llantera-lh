import { useCallback, useEffect, useState } from 'react';
import { Wrench, UserCheck, Package, Stethoscope } from 'lucide-react';

import Modal from './Modal';
import { Etiqueta, EtiquetaSolicitud, Mensajes } from './Comunes';
import { useAuth } from '../context/AuthContext';
import { useCatalogos } from '../hooks/useCatalogos';
import {
  ESTATUS,
  TRANSICIONES,
  folio,
  fecha,
  dinero,
  vehiculoTexto
} from '../utils/formato';

const ESTATUS_SERVICIO = [
  ESTATUS.RECIBIDO,
  ESTATUS.EN_DIAGNOSTICO,
  ESTATUS.EN_PROCESO,
  ESTATUS.ESPERANDO_REFACCION
];

function DetalleOrden({ idOrden, onCerrar, onCambio }) {
  const { peticion, usuario } = useAuth();
  const { catalogos } = useCatalogos();

  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const [mecanico, setMecanico] = useState('');
  const [diagnostico, setDiagnostico] = useState('');
  const [comentario, setComentario] = useState('');
  const [pieza, setPieza] = useState({ nombre_pieza: '', cantidad: '1', nota: '' });

  const rol = usuario?.rol;
  const esMecanico = rol === 'Mecánico';
  const esRecepcion = rol === 'Recepción' || rol === 'Administrador';
  const esTaller = rol === 'Mecánico' || rol === 'Administrador';

  const cargar = useCallback(async () => {
    try {
      const respuesta = await peticion(`/ordenes/${idOrden}`);
      setDatos(respuesta);
      setMecanico(respuesta.orden.id_mecanico ? String(respuesta.orden.id_mecanico) : '');
      setDiagnostico(respuesta.orden.diagnostico || '');
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [peticion, idOrden]);

  useEffect(() => {
    if (idOrden) cargar();
  }, [idOrden, cargar]);

  const ejecutar = async (ruta, opciones, exito) => {
    setOcupado(true);
    setError('');
    setMensaje('');

    try {
      const respuesta = await peticion(ruta, opciones);
      setMensaje(exito || respuesta.mensaje);
      await cargar();
      onCambio?.();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const cambiarEstatus = async (idEstatus) => {
    if (idEstatus === ESTATUS.CANCELADO) {
      if (comentario.trim().length < 5) {
        setError('Escribe el motivo de la cancelación en el comentario (mínimo 5 caracteres).');
        return;
      }
      if (!window.confirm('¿Confirmas la cancelación de la orden? Esta acción no se puede deshacer.')) {
        return;
      }
    }

    const listo = await ejecutar(`/ordenes/${idOrden}/estatus`, {
      method: 'PATCH',
      body: { id_estatus: idEstatus, comentario: comentario.trim() }
    });

    if (listo) setComentario('');
  };

  const solicitarPieza = async () => {
    const cantidad = Number(pieza.cantidad);

    if (pieza.nombre_pieza.trim().length < 2) {
      setError('Escribe el nombre de la pieza.');
      return;
    }

    if (!Number.isInteger(cantidad) || cantidad < 1) {
      setError('La cantidad debe ser un número entero mayor que cero.');
      return;
    }

    const listo = await ejecutar('/solicitudes', {
      method: 'POST',
      body: {
        id_orden: idOrden,
        nombre_pieza: pieza.nombre_pieza.trim(),
        cantidad,
        nota: pieza.nota.trim()
      }
    }, 'Solicitud enviada a recepción');

    if (listo) setPieza({ nombre_pieza: '', cantidad: '1', nota: '' });
  };

  const orden = datos?.orden;
  const idEstatus = Number(orden?.id_estatus);
  const cerrada = idEstatus === ESTATUS.ENTREGADO || idEstatus === ESTATUS.CANCELADO;
  const nombreEstatus = (id) =>
    catalogos.estatus.find((e) => Number(e.id_estatus) === id)?.nombre || `Estatus ${id}`;

  const siguientes = (TRANSICIONES[idEstatus] || []).filter(
    (id) => !(esMecanico && id === ESTATUS.CANCELADO)
  );

  return (
    <Modal
      abierto
      ancho
      titulo={orden ? `Orden ${folio(orden.id_orden)}` : 'Orden de servicio'}
      descripcion={orden ? `${orden.cliente} · ${vehiculoTexto(orden)} · ${orden.placas || 'Sin placas'}` : 'Cargando...'}
      onCerrar={onCerrar}
      guardando={ocupado}
    >
      <Mensajes error={error} mensaje={mensaje} />

      {!orden ? (
        !error && <p>Cargando orden...</p>
      ) : (
        <div className="detalle-orden">
          <div className="detalle-cabecera">
            <Etiqueta texto={orden.estatus} color={orden.color_hex} />
            <span>Llegada: {fecha(orden.fecha_llegada)}</span>
            <span>Registró: {orden.usuario_registro}</span>
          </div>

          <dl className="lista-datos">
            <div><dt>Servicio</dt><dd>{orden.categoria}</dd></div>
            <div><dt>Mecánico</dt><dd>{orden.mecanico || 'Sin asignar'}</dd></div>
            <div><dt>Kilometraje</dt><dd>{Number(orden.kilometraje_ingreso).toLocaleString('es-MX')} km</dd></div>
            <div><dt>Teléfono del cliente</dt><dd>{orden.telefono_cliente}</dd></div>
            <div><dt>Requiere diagnóstico</dt><dd>{Number(orden.requiere_diagnostico) ? 'Sí' : 'No'}</dd></div>
            <div className="dato-ancho"><dt>Problema reportado</dt><dd>{orden.problema_reportado}</dd></div>
            {orden.observaciones && (
              <div className="dato-ancho"><dt>Observaciones</dt><dd>{orden.observaciones}</dd></div>
            )}
            {orden.motivo_cancelacion && (
              <div className="dato-ancho"><dt>Motivo de cancelación</dt><dd>{orden.motivo_cancelacion}</dd></div>
            )}
          </dl>

          {!cerrada && (
            <section className="detalle-seccion">
              <h4><Wrench size={16} /> Acciones</h4>

              {esRecepcion && (
                <div className="fila-accion">
                  <label htmlFor="detalle-mecanico">Mecánico asignado</label>
                  <select
                    id="detalle-mecanico"
                    value={mecanico}
                    onChange={(e) => setMecanico(e.target.value)}
                  >
                    <option value="">Sin asignar</option>
                    {catalogos.mecanicos.map((m) => (
                      <option key={m.id_usuario} value={m.id_usuario}>{m.nombre_completo}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="boton-texto"
                    disabled={ocupado || mecanico === String(orden.id_mecanico || '')}
                    onClick={() => ejecutar(`/ordenes/${idOrden}/mecanico`, {
                      method: 'PATCH',
                      body: { id_mecanico: mecanico ? Number(mecanico) : null }
                    })}
                  >
                    <UserCheck size={15} /> Asignar
                  </button>
                </div>
              )}

              {esMecanico && !orden.id_mecanico && (
                <button
                  type="button"
                  className="boton-guardar"
                  disabled={ocupado}
                  onClick={() => ejecutar(`/ordenes/${idOrden}/mecanico`, { method: 'PATCH', body: {} }, 'Tomaste esta orden')}
                >
                  <UserCheck size={16} /> Tomar esta orden
                </button>
              )}

              {siguientes.length > 0 && (
                <div className="bloque-estatus">
                  <label htmlFor="detalle-comentario">Cambiar estatus (comentario opcional; obligatorio para cancelar)</label>
                  <input
                    id="detalle-comentario"
                    type="text"
                    maxLength={200}
                    placeholder="Comentario para el historial"
                    value={comentario}
                    onChange={(e) => setComentario(e.target.value)}
                  />
                  <div className="botones-estatus">
                    {siguientes.map((id) => (
                      <button
                        key={id}
                        type="button"
                        className={id === ESTATUS.CANCELADO ? 'boton-peligro' : 'boton-texto'}
                        disabled={ocupado}
                        onClick={() => cambiarEstatus(id)}
                      >
                        {id === ESTATUS.CANCELADO ? 'Cancelar orden' : `Pasar a ${nombreEstatus(id)}`}
                      </button>
                    ))}
                  </div>
                  {idEstatus === ESTATUS.TERMINADO && (
                    <small className="ayuda">
                      La orden está lista. Recepción registra el cobro y la entrega en Control de entregas.
                    </small>
                  )}
                </div>
              )}

              {esTaller && idEstatus !== ESTATUS.TERMINADO && (
                <div className="bloque-estatus">
                  <label htmlFor="detalle-diagnostico"><Stethoscope size={15} /> Diagnóstico</label>
                  <textarea
                    id="detalle-diagnostico"
                    rows={3}
                    maxLength={5000}
                    placeholder="Describe la falla encontrada y el trabajo a realizar"
                    value={diagnostico}
                    onChange={(e) => setDiagnostico(e.target.value)}
                  />
                  <button
                    type="button"
                    className="boton-texto"
                    disabled={ocupado || diagnostico.trim().length < 5 || diagnostico === (orden.diagnostico || '')}
                    onClick={() => ejecutar(`/ordenes/${idOrden}/diagnostico`, {
                      method: 'PATCH',
                      body: { diagnostico: diagnostico.trim() }
                    })}
                  >
                    Guardar diagnóstico
                  </button>
                </div>
              )}

              {esTaller && ESTATUS_SERVICIO.includes(idEstatus) && (
                <div className="bloque-estatus">
                  <label><Package size={15} /> Solicitar pieza a recepción</label>
                  <div className="formulario-columnas columnas-pieza">
                    <input
                      type="text"
                      aria-label="Nombre de la pieza"
                      maxLength={100}
                      placeholder="Nombre de la pieza"
                      value={pieza.nombre_pieza}
                      onChange={(e) => setPieza({ ...pieza, nombre_pieza: e.target.value })}
                    />
                    <input
                      type="number"
                      aria-label="Cantidad"
                      min={1}
                      value={pieza.cantidad}
                      onChange={(e) => setPieza({ ...pieza, cantidad: e.target.value })}
                    />
                  </div>
                  <input
                    type="text"
                    aria-label="Nota de la pieza"
                    maxLength={200}
                    placeholder="Nota (medida, marca, urgencia...)"
                    value={pieza.nota}
                    onChange={(e) => setPieza({ ...pieza, nota: e.target.value })}
                  />
                  <button type="button" className="boton-texto" disabled={ocupado} onClick={solicitarPieza}>
                    Enviar solicitud
                  </button>
                  <small className="ayuda">Si la orden está en diagnóstico o en proceso pasa a “Esperando refacción”.</small>
                </div>
              )}
            </section>
          )}

          {orden.diagnostico && (
            <section className="detalle-seccion">
              <h4><Stethoscope size={16} /> Diagnóstico registrado</h4>
              <p className="texto-largo">{orden.diagnostico}</p>
            </section>
          )}

          <section className="detalle-seccion">
            <h4><Package size={16} /> Piezas solicitadas ({datos.solicitudes.length})</h4>
            {datos.solicitudes.length === 0 ? (
              <p className="ayuda">No se han solicitado piezas.</p>
            ) : (
              <ul className="lista-simple">
                {datos.solicitudes.map((s) => (
                  <li key={s.id_solicitud}>
                    <EtiquetaSolicitud id={s.id_estado_solicitud} texto={s.estado} />
                    <strong>{s.cantidad} × {s.nombre_pieza}</strong>
                    {s.nota && <span> — {s.nota}</span>}
                    <small> · {s.solicita}, {fecha(s.fecha_solicitud)}{s.atiende ? ` · atendió ${s.atiende}` : ''}</small>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {(datos.cobro || datos.entrega) && (
            <section className="detalle-seccion">
              <h4>Cobro y entrega</h4>
              <dl className="lista-datos">
                {datos.cobro && (
                  <>
                    <div><dt>Nota</dt><dd>{datos.cobro.codigo_nota}</dd></div>
                    <div><dt>Total</dt><dd>{dinero(datos.cobro.total_cobrado)}</dd></div>
                    <div><dt>Descuento</dt><dd>{dinero(datos.cobro.descuento)}</dd></div>
                    <div><dt>Forma de pago</dt><dd>{datos.cobro.forma_pago}</dd></div>
                    <div><dt>Cobró</dt><dd>{datos.cobro.registro} · {fecha(datos.cobro.fecha_cobro)}</dd></div>
                  </>
                )}
                {datos.entrega && (
                  <>
                    <div><dt>Entregó</dt><dd>{datos.entrega.entrego} · {fecha(datos.entrega.fecha_entrega)}</dd></div>
                    <div><dt>Cliente conforme</dt><dd>{Number(datos.entrega.cliente_conforme) ? 'Sí' : 'No'}</dd></div>
                    {datos.entrega.observaciones && (
                      <div className="dato-ancho"><dt>Observaciones</dt><dd>{datos.entrega.observaciones}</dd></div>
                    )}
                  </>
                )}
              </dl>
            </section>
          )}

          <section className="detalle-seccion">
            <h4>Historial de la orden</h4>
            <ol className="linea-tiempo">
              {datos.historial.map((h) => (
                <li key={h.id_historial} style={{ '--color': h.color_hex }}>
                  <div>
                    <Etiqueta texto={h.estatus} color={h.color_hex} />
                    <small>{fecha(h.fecha_hora)} · {h.usuario}</small>
                  </div>
                  {h.comentario && <p>{h.comentario}</p>}
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </Modal>
  );
}

export default DetalleOrden;
