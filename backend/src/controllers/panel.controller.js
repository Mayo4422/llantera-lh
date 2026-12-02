const pool = require('../db/pool');
const { esRol } = require('../utils/comun');

const resumen = async (req, res) => {
  const esMecanico = esRol(req, 'Mecánico');
  const filtro = esMecanico ? 'WHERE (o.id_mecanico = ? OR o.id_mecanico IS NULL)' : '';
  const parametros = esMecanico ? [req.usuario.id_usuario] : [];

  const [[conteos]] = await pool.execute(
    `SELECT
       COUNT(*) AS total,
       COALESCE(SUM(o.id_estatus IN (1, 2)), 0) AS recibidas,
       COALESCE(SUM(o.id_estatus IN (3, 4)), 0) AS en_proceso,
       COALESCE(SUM(o.id_estatus = 4), 0) AS esperando_refaccion,
       COALESCE(SUM(o.id_estatus = 5), 0) AS terminadas,
       COALESCE(SUM(o.id_estatus = 6), 0) AS entregadas,
       COALESCE(SUM(o.id_estatus = 7), 0) AS canceladas
     FROM orden_servicio o ${filtro}`,
    parametros
  );

  const [[piezas]] = await pool.execute(
    `SELECT COUNT(*) AS pendientes
     FROM solicitud_pieza s
     INNER JOIN orden_servicio o ON o.id_orden = s.id_orden
     WHERE s.id_estado_solicitud IN (1, 2)
     ${esMecanico ? 'AND (s.id_usuario_solicita = ? OR o.id_mecanico = ?)' : ''}`,
    esMecanico ? [req.usuario.id_usuario, req.usuario.id_usuario] : []
  );

  const [[cobros]] = await pool.execute(
    `SELECT COUNT(*) AS cobros_hoy,
            COALESCE(SUM(total_cobrado - descuento), 0) AS ingreso_hoy
     FROM cobro_entrega WHERE DATE(fecha_entrega) = CURDATE()`
  );

  const [[porCobrar]] = await pool.execute(
    `SELECT COUNT(*) AS total FROM orden_servicio o
     LEFT JOIN cobro_entrega ce ON ce.id_orden = o.id_orden
     WHERE o.id_estatus = 5 AND ce.id_cobro IS NULL`
  );

  const [actividad] = await pool.execute(
    `SELECT h.id_historial, h.id_orden, e.nombre AS estatus, e.color_hex,
            h.fecha_hora, h.comentario, u.nombre_completo AS usuario,
            c.nombre_completo AS cliente, v.placas
     FROM historial_estatus h
     INNER JOIN estatus_orden e ON e.id_estatus = h.id_estatus
     INNER JOIN usuario u ON u.id_usuario = h.id_usuario
     INNER JOIN orden_servicio o ON o.id_orden = h.id_orden
     INNER JOIN vehiculo v ON v.id_vehiculo = o.id_vehiculo
     INNER JOIN cliente c ON c.id_cliente = v.id_cliente
     ${filtro}
     ORDER BY h.fecha_hora DESC, h.id_historial DESC
     LIMIT 10`,
    parametros
  );

  const mostrarRecepcion = !esMecanico;

  res.json({
    ok: true,
    ordenes: conteos,
    piezas_pendientes: Number(piezas.pendientes),
    por_cobrar: Number(porCobrar.total),
    cobros_hoy: mostrarRecepcion ? Number(cobros.cobros_hoy) : null,
    ingreso_hoy: mostrarRecepcion ? Number(cobros.ingreso_hoy) : null,
    actividad
  });
};

module.exports = { resumen };
