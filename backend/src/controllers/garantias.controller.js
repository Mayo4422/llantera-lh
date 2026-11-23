const pool = require('../db/pool');
const { ErrorApi, exigirId, idValido } = require('../utils/comun');

const CAMPOS_GARANTIA = `
  o.id_orden,
  o.kilometraje_ingreso,
  o.problema_reportado,
  o.diagnostico,
  cs.nombre AS categoria,
  g.nombre AS tipo_garantia,
  g.dias AS dias_garantia,
  ev.id_entrega,
  ev.fecha_entrega,
  ev.cliente_conforme,
  ev.observaciones AS observaciones_entrega,
  ue.nombre_completo AS entregado_por,
  DATE_FORMAT(DATE_ADD(ev.fecha_entrega, INTERVAL g.dias DAY), '%Y-%m-%d %H:%i:%s') AS garantia_hasta,
  (DATE_ADD(ev.fecha_entrega, INTERVAL g.dias DAY) >= NOW()) AS vigente,
  GREATEST(DATEDIFF(DATE_ADD(ev.fecha_entrega, INTERVAL g.dias DAY), NOW()), 0) AS dias_restantes,
  c.id_cliente,
  c.nombre_completo AS cliente,
  c.telefono AS telefono_cliente,
  c.correo AS correo_cliente,
  v.id_vehiculo,
  v.placas,
  v.anio,
  v.color,
  ma.nombre AS marca,
  mo.nombre AS modelo,
  m.nombre_completo AS mecanico
`;

const FROM_GARANTIA = `
  FROM orden_servicio o
  INNER JOIN entrega_vehiculo ev ON ev.id_orden = o.id_orden
  INNER JOIN usuario ue ON ue.id_usuario = ev.id_usuario_entrega
  INNER JOIN categoria_servicio cs ON cs.id_categoria = o.id_categoria
  INNER JOIN tipo_garantia g ON g.id_tipo_garantia = cs.id_tipo_garantia
  INNER JOIN vehiculo v ON v.id_vehiculo = o.id_vehiculo
  INNER JOIN modelo mo ON mo.id_modelo = v.id_modelo
  INNER JOIN marca ma ON ma.id_marca = mo.id_marca
  INNER JOIN cliente c ON c.id_cliente = v.id_cliente
  LEFT JOIN usuario m ON m.id_usuario = o.id_mecanico
`;

const listarGarantias = async (req, res) => {
  const condiciones = [];
  const parametros = [];
  const busqueda = String(req.query.q || '').trim().slice(0, 100);

  if (busqueda) {
    const patron = `%${busqueda}%`;
    const idBuscado = Number(busqueda.replace(/^OS-?/i, ''));
    const placas = `%${busqueda.toUpperCase().replace(/[^A-Z0-9]/g, '')}%`;

    condiciones.push(
      `(c.nombre_completo LIKE ? OR c.telefono LIKE ? OR v.placas LIKE ? OR o.id_orden = ?)`
    );
    parametros.push(patron, patron, placas, idValido(idBuscado) ? idBuscado : 0);
  }

  if (req.query.estado === 'vigentes') {
    condiciones.push('DATE_ADD(ev.fecha_entrega, INTERVAL g.dias DAY) >= NOW()');
  } else if (req.query.estado === 'vencidas') {
    condiciones.push('DATE_ADD(ev.fecha_entrega, INTERVAL g.dias DAY) < NOW()');
  }

  if (req.query.id_vehiculo) {
    condiciones.push('o.id_vehiculo = ?');
    parametros.push(exigirId(req.query.id_vehiculo, 'El vehículo'));
  }

  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

  const [garantias] = await pool.execute(
    `SELECT ${CAMPOS_GARANTIA} ${FROM_GARANTIA} ${where}
     ORDER BY ev.fecha_entrega DESC
     LIMIT 300`,
    parametros
  );

  res.json({ ok: true, garantias });
};

const obtenerComprobante = async (req, res) => {
  const idOrden = exigirId(req.params.id, 'La orden');

  const [filas] = await pool.execute(
    `SELECT ${CAMPOS_GARANTIA},
            ce.codigo_nota, ce.total_cobrado, ce.descuento, ce.motivo_descuento,
            fp.nombre AS forma_pago, uc.nombre_completo AS cobro_registrado_por
     ${FROM_GARANTIA}
     LEFT JOIN cobro_entrega ce ON ce.id_orden = o.id_orden
     LEFT JOIN forma_pago fp ON fp.id_forma_pago = ce.id_forma_pago
     LEFT JOIN usuario uc ON uc.id_usuario = ce.id_usuario_registro
     WHERE o.id_orden = ?`,
    [idOrden]
  );

  if (filas.length === 0) {
    throw new ErrorApi(404, 'La orden no existe o todavía no se entrega');
  }

  res.json({ ok: true, comprobante: filas[0] });
};

module.exports = {
  listarGarantias,
  obtenerComprobante
};
