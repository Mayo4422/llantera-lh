export const ESTATUS = {
  RECIBIDO: 1,
  EN_DIAGNOSTICO: 2,
  EN_PROCESO: 3,
  ESPERANDO_REFACCION: 4,
  TERMINADO: 5,
  ENTREGADO: 6,
  CANCELADO: 7
};

export const TRANSICIONES = {
  1: [2, 3, 7],
  2: [3, 4, 7],
  3: [4, 5, 7],
  4: [3, 7],
  5: [3],
  6: [],
  7: []
};

export const ESTADO_SOLICITUD = {
  SOLICITADA: 1,
  PENDIENTE_AUTORIZACION: 2,
  NO_AUTORIZADA: 3,
  ENTREGADA: 4
};

export const folio = (id) => `OS-${String(id).padStart(5, '0')}`;

export function fecha(valor, conHora = true) {
  if (!valor) return '—';

  const d = new Date(String(valor).replace(' ', 'T'));

  if (Number.isNaN(d.getTime())) return valor;

  return d.toLocaleString('es-MX', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    ...(conHora ? { hour: '2-digit', minute: '2-digit' } : {})
  });
}

export const dinero = (valor) =>
  Number(valor || 0).toLocaleString('es-MX', {
    style: 'currency',
    currency: 'MXN'
  });

export const vehiculoTexto = (o) =>
  [o.marca, o.modelo, o.anio].filter(Boolean).join(' ');

export const avisarCambioNotificaciones = () =>
  window.dispatchEvent(new Event('notificaciones-actualizadas'));
