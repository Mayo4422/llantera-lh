import { useEffect, useState } from 'react';
import Modal from './Modal';
import { Etiqueta } from './Comunes';
import { useAuth } from '../context/AuthContext';
import { dinero, fecha, folio } from '../utils/formato';

const folioEntrega = (id) => `ENT-${String(id).padStart(5, '0')}`;

function Comprobante({ idOrden, onCerrar }) {
  const { peticion } = useAuth();
  const [comprobante, setComprobante] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!idOrden) return;

    peticion(`/entregas/${idOrden}/comprobante`)
      .then((datos) => {
        setComprobante(datos.comprobante);
        setError('');
      })
      .catch((err) => setError(err.message));
  }, [idOrden, peticion]);

  const c = comprobante && Number(comprobante.id_orden) === Number(idOrden) ? comprobante : null;
  const pagado = c ? Number(c.total_cobrado) - Number(c.descuento) : 0;

  return (
    <Modal
      abierto={Boolean(idOrden)}
      titulo="Comprobante de entrega"
      descripcion={idOrden ? `Orden ${folio(idOrden)}` : ''}
      onCerrar={onCerrar}
    >
      {error && <p role="alert" className="mensaje-error">{error}</p>}

      {!c && !error && <p>Cargando comprobante...</p>}

      {c && (
        <div className="comprobante">
          <div className="comprobante-encabezado">
            <div>
              <strong>Llantas y Servicios La Huerta</strong>
              <br />
              <small>Folio de entrega {folioEntrega(c.id_entrega)}</small>
            </div>
            <div style={{ textAlign: 'right' }}>
              <strong>{folio(c.id_orden)}</strong>
              <br />
              <small>{fecha(c.fecha_entrega)}</small>
            </div>
          </div>

          <div className="formulario-columnas">
            <div className="comprobante-seccion">
              <h4>Cliente</h4>
              <p>{c.cliente}</p>
              <p><small>{c.telefono_cliente}</small></p>
            </div>
            <div className="comprobante-seccion">
              <h4>Vehículo</h4>
              <p>{c.marca} {c.modelo} {c.anio} · {c.color}</p>
              <p><small>{c.placas || 'Sin placas'} · {Number(c.kilometraje_ingreso).toLocaleString('es-MX')} km</small></p>
            </div>
          </div>

          <div className="comprobante-seccion">
            <h4>Servicio realizado</h4>
            <p><strong>{c.categoria}</strong></p>
            <p><small>Mecánico: {c.mecanico || '—'}</small></p>
            {c.diagnostico && <p><small>Diagnóstico: {c.diagnostico}</small></p>}
          </div>

          <div className="comprobante-seccion">
            <h4>Cobro</h4>
            {c.codigo_nota ? (
              <>
                <p>Nota {c.codigo_nota} · {c.forma_pago}</p>
                {Number(c.descuento) > 0 && (
                  <p><small>Total {dinero(c.total_cobrado)} − descuento {dinero(c.descuento)} ({c.motivo_descuento})</small></p>
                )}
                <p><strong>Pagado: {dinero(pagado)}</strong></p>
              </>
            ) : (
              <p>Sin cobro registrado</p>
            )}
          </div>

          <div className="comprobante-garantia">
            <h4 style={{ margin: '0 0 6px' }}>Garantía: {c.tipo_garantia} ({c.dias_garantia} días)</h4>
            <p style={{ margin: 0 }}>
              Vence el <strong>{fecha(c.garantia_hasta, false)}</strong>{' '}
              {Number(c.vigente) === 1
                ? <Etiqueta texto={`Vigente · ${c.dias_restantes} días`} color="#16A34A" />
                : <Etiqueta texto="Vencida" color="#DC2626" />}
            </p>
          </div>

          <p style={{ margin: 0 }}>
            <small>
              Entregó: {c.entregado_por} ·{' '}
              {Number(c.cliente_conforme) === 1 ? 'Cliente conforme' : `Cliente inconforme: ${c.observaciones_entrega}`}
            </small>
          </p>
        </div>
      )}
    </Modal>
  );
}

export default Comprobante;
