const pool = require('../db/pool');
const {
  ROLES,
  ESTATUS,
  ESTADO_SOLICITUD,
  ErrorApi,
  exigirId,
  idValido,
  textoObligatorio,
  textoOpcional,
  booleano,
  enTransaccion,
  notificar,
  registrarHistorial,
  esRol
} = require('../utils/comun');

const TRANSICIONES = {
  [ESTATUS.RECIBIDO]: [ESTATUS.EN_DIAGNOSTICO, ESTATUS.EN_PROCESO, ESTATUS.CANCELADO],
  [ESTATUS.EN_DIAGNOSTICO]: [ESTATUS.EN_PROCESO, ESTATUS.ESPERANDO_REFACCION, ESTATUS.CANCELADO],
  [ESTATUS.EN_PROCESO]: [ESTATUS.ESPERANDO_REFACCION, ESTATUS.TERMINADO, ESTATUS.CANCELADO],
  [ESTATUS.ESPERANDO_REFACCION]: [ESTATUS.EN_PROCESO, ESTATUS.CANCELADO],
  [ESTATUS.TERMINADO]: [ESTATUS.EN_PROCESO],
  [ESTATUS.ENTREGADO]: [],
  [ESTATUS.CANCELADO]: []
};

const ESTATUS_CERRADOS = [ESTATUS.ENTREGADO, ESTATUS.CANCELADO];

const CAMPOS_ORDEN = `
  o.id_orden,
  o.id_vehiculo,
  o.id_categoria,
  cs.nombre AS categoria,
  o.id_estatus,
  e.nombre AS estatus,
  e.color_hex,
  o.id_mecanico,
  m.nombre_completo AS mecanico,
  o.id_usuario_registro,
  ur.nombre_completo AS usuario_registro,
  o.fecha_llegada,
  o.kilometraje_ingreso,
  o.problema_reportado,
  o.requiere_diagnostico,
  o.diagnostico,
  o.observaciones,
  o.motivo_cancelacion,
  v.placas,
  v.anio,
  v.color,
  ma.nombre AS marca,
  mo.nombre AS modelo,
  c.id_cliente,
  c.nombre_completo AS cliente,
  c.telefono AS telefono_cliente,
  (SELECT COUNT(*) FROM solicitud_pieza sp
   WHERE sp.id_orden = o.id_orden
     AND sp.id_estado_solicitud IN (1, 2)) AS solicitudes_pendientes
`;

const FROM_ORDEN = `
  FROM orden_servicio o
  INNER JOIN vehiculo v ON v.id_vehiculo = o.id_vehiculo
  INNER JOIN modelo mo ON mo.id_modelo = v.id_modelo
  INNER JOIN marca ma ON ma.id_marca = mo.id_marca
  INNER JOIN cliente c ON c.id_cliente = v.id_cliente
  INNER JOIN categoria_servicio cs ON cs.id_categoria = o.id_categoria
  INNER JOIN estatus_orden e ON e.id_estatus = o.id_estatus
  INNER JOIN usuario ur ON ur.id_usuario = o.id_usuario_registro
  LEFT JOIN usuario m ON m.id_usuario = o.id_mecanico
`;

const obtenerOrden = async (id, conexion = pool) => {
  const [filas] = await conexion.execute(
    `SELECT ${CAMPOS_ORDEN} ${FROM_ORDEN} WHERE o.id_orden = ?`,
    [id]
  );

  return filas[0] || null;
};

const bloquearOrden = async (conexion, id) => {
  const [filas] = await conexion.execute(
    `SELECT id_orden, id_estatus, id_mecanico
     FROM orden_servicio WHERE id_orden = ? FOR UPDATE`,
    [id]
  );

  if (filas.length === 0) {
    throw new ErrorApi(404, 'Orden no encontrada');
  }

  return filas[0];
};

const validarMecanico = async (idMecanico, conexion = pool) => {
  const [filas] = await conexion.execute(
    'SELECT id_usuario, nombre_completo FROM usuario WHERE id_usuario = ? AND id_rol = ? AND activo = 1',
    [idMecanico, ROLES.MECANICO]
  );

  if (filas.length === 0) {
    throw new ErrorApi(400, 'El mecánico no existe o está inactivo');
  }

  return filas[0];
};

const verificarAccesoMecanico = (req, orden) => {
  if (!esRol(req, 'Mecánico')) return;

  const asignado = orden.id_mecanico;

  if (asignado !== null && Number(asignado) !== Number(req.usuario.id_usuario)) {
    throw new ErrorApi(403, 'Esta orden está asignada a otro mecánico');
  }
};

const folio = (id) => `OS-${String(id).padStart(5, '0')}`;

const listarOrdenes = async (req, res) => {
  const condiciones = [];
  const parametros = [];

  const busqueda = String(req.query.q || '').trim().slice(0, 100);

  if (busqueda) {
    const patron = `%${busqueda}%`;
    const idBuscado = Number(busqueda.replace(/^OS-?/i, ''));

    condiciones.push(
      `(c.nombre_completo LIKE ? OR v.placas LIKE ? OR ma.nombre LIKE ?
        OR mo.nombre LIKE ? OR cs.nombre LIKE ? OR o.id_orden = ?)`
    );
    parametros.push(patron, patron, patron, patron, patron,
      idValido(idBuscado) ? idBuscado : 0);
  }

  if (req.query.id_estatus) {
    condiciones.push('o.id_estatus = ?');
    parametros.push(exigirId(req.query.id_estatus, 'El estatus'));
  }

  if (req.query.abiertas === '1') {
    condiciones.push('o.id_estatus NOT IN (6, 7)');
  }

  if (req.query.id_vehiculo) {
    condiciones.push('o.id_vehiculo = ?');
    parametros.push(exigirId(req.query.id_vehiculo, 'El vehículo'));
  }

  if (esRol(req, 'Mecánico')) {
    condiciones.push('(o.id_mecanico = ? OR o.id_mecanico IS NULL)');
    parametros.push(req.usuario.id_usuario);
  } else if (req.query.id_mecanico) {
    condiciones.push('o.id_mecanico = ?');
    parametros.push(exigirId(req.query.id_mecanico, 'El mecánico'));
  }

  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

  const [ordenes] = await pool.execute(
    `SELECT ${CAMPOS_ORDEN} ${FROM_ORDEN} ${where}
     ORDER BY o.fecha_llegada DESC
     LIMIT 500`,
    parametros
  );

  res.json({ ok: true, ordenes });
};

const consultarOrden = async (req, res) => {
  const id = exigirId(req.params.id, 'La orden');
  const orden = await obtenerOrden(id);

  if (!orden) {
    throw new ErrorApi(404, 'Orden no encontrada');
  }

  verificarAccesoMecanico(req, orden);

  const [[historial], [solicitudes], [cobro], [entrega]] = await Promise.all([
    pool.execute(
      `SELECT h.id_historial, h.id_estatus, e.nombre AS estatus, e.color_hex,
              h.fecha_hora, h.comentario, u.nombre_completo AS usuario
       FROM historial_estatus h
       INNER JOIN estatus_orden e ON e.id_estatus = h.id_estatus
       INNER JOIN usuario u ON u.id_usuario = h.id_usuario
       WHERE h.id_orden = ?
       ORDER BY h.fecha_hora, h.id_historial`,
      [id]
    ),
    pool.execute(
      `SELECT s.id_solicitud, s.nombre_pieza, s.cantidad, s.nota,
              s.id_estado_solicitud, es.nombre AS estado,
              s.fecha_solicitud, s.fecha_atencion,
              us.nombre_completo AS solicita, ua.nombre_completo AS atiende
       FROM solicitud_pieza s
       INNER JOIN estado_solicitud es ON es.id_estado_solicitud = s.id_estado_solicitud
       INNER JOIN usuario us ON us.id_usuario = s.id_usuario_solicita
       LEFT JOIN usuario ua ON ua.id_usuario = s.id_usuario_atiende
       WHERE s.id_orden = ?
       ORDER BY s.fecha_solicitud DESC`,
      [id]
    ),
    pool.execute(
      `SELECT ce.id_cobro, ce.codigo_nota, ce.total_cobrado, ce.descuento,
              ce.motivo_descuento, ce.fecha_entrega AS fecha_cobro,
              fp.nombre AS forma_pago, u.nombre_completo AS registro
       FROM cobro_entrega ce
       INNER JOIN forma_pago fp ON fp.id_forma_pago = ce.id_forma_pago
       INNER JOIN usuario u ON u.id_usuario = ce.id_usuario_registro
       WHERE ce.id_orden = ?`,
      [id]
    ),
    pool.execute(
      `SELECT ev.id_entrega, ev.fecha_entrega, ev.cliente_conforme,
              ev.observaciones, u.nombre_completo AS entrego
       FROM entrega_vehiculo ev
       INNER JOIN usuario u ON u.id_usuario = ev.id_usuario_entrega
       WHERE ev.id_orden = ?`,
      [id]
    )
  ]);

  res.json({
    ok: true,
    orden,
    historial,
    solicitudes,
    cobro: cobro[0] || null,
    entrega: entrega[0] || null
  });
};

const crearOrden = async (req, res) => {
  const cuerpo = req.body || {};

  const idVehiculo = exigirId(cuerpo.id_vehiculo, 'El vehículo');
  const idCategoria = exigirId(cuerpo.id_categoria, 'La categoría de servicio');
  const kilometraje = Number(cuerpo.kilometraje_ingreso);

  if (!Number.isInteger(kilometraje) || kilometraje < 0 || kilometraje > 9999999) {
    throw new ErrorApi(400, 'El kilometraje no es válido');
  }

  const problema = textoObligatorio(cuerpo.problema_reportado, 5, 500, 'El problema reportado');
  const observaciones = textoOpcional(cuerpo.observaciones, 300, 'Las observaciones');
  const requiereDiagnostico = booleano(cuerpo.requiere_diagnostico);

  const idMecanico =
    cuerpo.id_mecanico === undefined || cuerpo.id_mecanico === null || cuerpo.id_mecanico === ''
      ? null
      : exigirId(cuerpo.id_mecanico, 'El mecánico');

  const idOrden = await enTransaccion(pool, async (conexion) => {
    const [vehiculo] = await conexion.execute(
      `SELECT v.id_vehiculo, v.activo, c.activo AS cliente_activo
       FROM vehiculo v INNER JOIN cliente c ON c.id_cliente = v.id_cliente
       WHERE v.id_vehiculo = ?`,
      [idVehiculo]
    );

    if (vehiculo.length === 0) {
      throw new ErrorApi(400, 'El vehículo no existe');
    }

    if (Number(vehiculo[0].activo) !== 1 || Number(vehiculo[0].cliente_activo) !== 1) {
      throw new ErrorApi(400, 'El vehículo o su cliente están desactivados');
    }

    const [abiertas] = await conexion.execute(
      'SELECT id_orden FROM orden_servicio WHERE id_vehiculo = ? AND id_estatus NOT IN (6, 7) LIMIT 1',
      [idVehiculo]
    );

    if (abiertas.length > 0) {
      throw new ErrorApi(
        409,
        `El vehículo ya tiene una orden abierta (${folio(abiertas[0].id_orden)})`
      );
    }

    const [categoria] = await conexion.execute(
      'SELECT id_categoria FROM categoria_servicio WHERE id_categoria = ? AND activa = 1',
      [idCategoria]
    );

    if (categoria.length === 0) {
      throw new ErrorApi(400, 'La categoría de servicio no existe o está inactiva');
    }

    if (idMecanico) {
      await validarMecanico(idMecanico, conexion);
    }

    const [resultado] = await conexion.execute(
      `INSERT INTO orden_servicio
         (id_vehiculo, id_categoria, id_estatus, id_mecanico, id_usuario_registro,
          kilometraje_ingreso, problema_reportado, requiere_diagnostico, observaciones)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        idVehiculo,
        idCategoria,
        ESTATUS.RECIBIDO,
        idMecanico,
        req.usuario.id_usuario,
        kilometraje,
        problema,
        requiereDiagnostico,
        observaciones
      ]
    );

    const id = resultado.insertId;

    await registrarHistorial(conexion, {
      idOrden: id,
      idEstatus: ESTATUS.RECIBIDO,
      idUsuario: req.usuario.id_usuario,
      comentario: 'Orden registrada'
    });

    await notificar(conexion, {
      idOrden: id,
      tipo: 'ORDEN_ASIGNADA',
      mensaje: idMecanico
        ? `Nueva orden ${folio(id)} asignada a un mecánico`
        : `Nueva orden ${folio(id)} sin mecánico asignado`,
      idRolDestino: ROLES.MECANICO,
      idUsuarioOrigen: req.usuario.id_usuario
    });

    return id;
  });

  res.status(201).json({
    ok: true,
    mensaje: `Orden ${folio(idOrden)} registrada correctamente`,
    orden: await obtenerOrden(idOrden)
  });
};

const actualizarOrden = async (req, res) => {
  const id = exigirId(req.params.id, 'La orden');
  const cuerpo = req.body || {};

  const idCategoria = exigirId(cuerpo.id_categoria, 'La categoría de servicio');
  const kilometraje = Number(cuerpo.kilometraje_ingreso);

  if (!Number.isInteger(kilometraje) || kilometraje < 0 || kilometraje > 9999999) {
    throw new ErrorApi(400, 'El kilometraje no es válido');
  }

  const problema = textoObligatorio(cuerpo.problema_reportado, 5, 500, 'El problema reportado');
  const observaciones = textoOpcional(cuerpo.observaciones, 300, 'Las observaciones');
  const requiereDiagnostico = booleano(cuerpo.requiere_diagnostico);

  await enTransaccion(pool, async (conexion) => {
    const orden = await bloquearOrden(conexion, id);

    if (ESTATUS_CERRADOS.includes(Number(orden.id_estatus))) {
      throw new ErrorApi(409, 'La orden está cerrada y no se puede modificar');
    }

    const [categoria] = await conexion.execute(
      'SELECT id_categoria FROM categoria_servicio WHERE id_categoria = ?',
      [idCategoria]
    );

    if (categoria.length === 0) {
      throw new ErrorApi(400, 'La categoría de servicio no existe');
    }

    await conexion.execute(
      `UPDATE orden_servicio
       SET id_categoria = ?, kilometraje_ingreso = ?, problema_reportado = ?,
           requiere_diagnostico = ?, observaciones = ?
       WHERE id_orden = ?`,
      [idCategoria, kilometraje, problema, requiereDiagnostico, observaciones, id]
    );
  });

  res.json({
    ok: true,
    mensaje: 'Orden actualizada correctamente',
    orden: await obtenerOrden(id)
  });
};

const asignarMecanico = async (req, res) => {
  const id = exigirId(req.params.id, 'La orden');
  const mecanicoSolicitado = req.body?.id_mecanico;

  let idMecanico;

  if (esRol(req, 'Mecánico')) {
    idMecanico = req.usuario.id_usuario;
  } else if (mecanicoSolicitado === null || mecanicoSolicitado === '') {
    idMecanico = null;
  } else {
    idMecanico = exigirId(mecanicoSolicitado, 'El mecánico');
  }

  await enTransaccion(pool, async (conexion) => {
    const orden = await bloquearOrden(conexion, id);

    if (ESTATUS_CERRADOS.includes(Number(orden.id_estatus))) {
      throw new ErrorApi(409, 'La orden está cerrada');
    }

    if (esRol(req, 'Mecánico') && orden.id_mecanico !== null) {
      throw new ErrorApi(409, 'La orden ya tiene un mecánico asignado');
    }

    let nombre = 'sin mecánico';

    if (idMecanico) {
      nombre = (await validarMecanico(idMecanico, conexion)).nombre_completo;
    }

    await conexion.execute(
      'UPDATE orden_servicio SET id_mecanico = ? WHERE id_orden = ?',
      [idMecanico, id]
    );

    await registrarHistorial(conexion, {
      idOrden: id,
      idEstatus: orden.id_estatus,
      idUsuario: req.usuario.id_usuario,
      comentario: idMecanico ? `Asignada a ${nombre}` : 'Mecánico retirado'
    });

    if (idMecanico && !esRol(req, 'Mecánico')) {
      await notificar(conexion, {
        idOrden: id,
        tipo: 'ORDEN_ASIGNADA',
        mensaje: `Orden ${folio(id)} asignada a ${nombre}`,
        idRolDestino: ROLES.MECANICO,
        idUsuarioOrigen: req.usuario.id_usuario
      });
    }
  });

  res.json({
    ok: true,
    mensaje: idMecanico ? 'Mecánico asignado' : 'Mecánico retirado',
    orden: await obtenerOrden(id)
  });
};

const registrarDiagnostico = async (req, res) => {
  const id = exigirId(req.params.id, 'La orden');
  const diagnostico = textoObligatorio(req.body?.diagnostico, 5, 5000, 'El diagnóstico');

  await enTransaccion(pool, async (conexion) => {
    const orden = await bloquearOrden(conexion, id);

    verificarAccesoMecanico(req, orden);

    if (ESTATUS_CERRADOS.includes(Number(orden.id_estatus))) {
      throw new ErrorApi(409, 'La orden está cerrada');
    }

    const idMecanico =
      orden.id_mecanico ?? (esRol(req, 'Mecánico') ? req.usuario.id_usuario : null);

    await conexion.execute(
      'UPDATE orden_servicio SET diagnostico = ?, id_mecanico = ? WHERE id_orden = ?',
      [diagnostico, idMecanico, id]
    );

    await registrarHistorial(conexion, {
      idOrden: id,
      idEstatus: orden.id_estatus,
      idUsuario: req.usuario.id_usuario,
      comentario: 'Diagnóstico registrado'
    });

    await notificar(conexion, {
      idOrden: id,
      tipo: 'CAMBIO_ESTATUS',
      mensaje: `Diagnóstico registrado en la orden ${folio(id)}`,
      idRolDestino: ROLES.RECEPCION,
      idUsuarioOrigen: req.usuario.id_usuario
    });
  });

  res.json({
    ok: true,
    mensaje: 'Diagnóstico registrado',
    orden: await obtenerOrden(id)
  });
};

const cambiarEstatus = async (req, res) => {
  const id = exigirId(req.params.id, 'La orden');
  const nuevo = exigirId(req.body?.id_estatus, 'El estatus');
  const comentario = textoOpcional(req.body?.comentario, 200, 'El comentario');

  if (nuevo === ESTATUS.ENTREGADO) {
    throw new ErrorApi(400, 'La entrega se confirma desde Control de entregas');
  }

  if (nuevo === ESTATUS.CANCELADO) {
    if (!esRol(req, 'Administrador', 'Recepción')) {
      throw new ErrorApi(403, 'Solo recepción o administración pueden cancelar órdenes');
    }

    if (!comentario || comentario.length < 5) {
      throw new ErrorApi(400, 'Indica el motivo de la cancelación');
    }
  }

  await enTransaccion(pool, async (conexion) => {
    const orden = await bloquearOrden(conexion, id);
    const actual = Number(orden.id_estatus);

    verificarAccesoMecanico(req, orden);

    if (!TRANSICIONES[actual]?.includes(nuevo)) {
      throw new ErrorApi(409, 'Ese cambio de estatus no está permitido');
    }

    if (actual === ESTATUS.TERMINADO) {

      const [cobro] = await conexion.execute(
        'SELECT id_cobro FROM cobro_entrega WHERE id_orden = ?',
        [id]
      );

      if (cobro.length > 0) {
        throw new ErrorApi(409, 'La orden ya tiene un cobro registrado');
      }
    }

    if (nuevo === ESTATUS.TERMINADO) {
      const [pendientes] = await conexion.execute(
        'SELECT COUNT(*) AS total FROM solicitud_pieza WHERE id_orden = ? AND id_estado_solicitud IN (?, ?)',
        [id, ESTADO_SOLICITUD.SOLICITADA, ESTADO_SOLICITUD.PENDIENTE_AUTORIZACION]
      );

      if (pendientes[0].total > 0) {
        throw new ErrorApi(409, 'Hay solicitudes de piezas sin atender en esta orden');
      }
    }

    let idMecanico = orden.id_mecanico;

    if (idMecanico === null && esRol(req, 'Mecánico')) {
      idMecanico = req.usuario.id_usuario;
    }

    if (
      idMecanico === null &&
      [ESTATUS.EN_PROCESO, ESTATUS.TERMINADO].includes(nuevo)
    ) {
      throw new ErrorApi(409, 'Asigna un mecánico antes de avanzar la orden');
    }

    await conexion.execute(
      `UPDATE orden_servicio
       SET id_estatus = ?, id_mecanico = ?,
           motivo_cancelacion = IF(? = ${ESTATUS.CANCELADO}, ?, motivo_cancelacion)
       WHERE id_orden = ?`,
      [nuevo, idMecanico, nuevo, comentario, id]
    );

    await registrarHistorial(conexion, {
      idOrden: id,
      idEstatus: nuevo,
      idUsuario: req.usuario.id_usuario,
      comentario
    });

    const [[estatus]] = await conexion.execute(
      'SELECT nombre FROM estatus_orden WHERE id_estatus = ?',
      [nuevo]
    );

    if (nuevo === ESTATUS.TERMINADO) {
      await notificar(conexion, {
        idOrden: id,
        tipo: 'VEHICULO_TERMINADO',
        mensaje: `El vehículo de la orden ${folio(id)} está listo para cobro y entrega`,
        idRolDestino: ROLES.RECEPCION,
        idUsuarioOrigen: req.usuario.id_usuario
      });
    } else {
      const destino = esRol(req, 'Mecánico') ? ROLES.RECEPCION : ROLES.MECANICO;

      await notificar(conexion, {
        idOrden: id,
        tipo: 'CAMBIO_ESTATUS',
        mensaje: `Orden ${folio(id)} cambió a ${estatus.nombre}`,
        idRolDestino: destino,
        idUsuarioOrigen: req.usuario.id_usuario
      });
    }
  });

  res.json({
    ok: true,
    mensaje: 'Estatus actualizado',
    orden: await obtenerOrden(id)
  });
};

const listarHistorial = async (req, res) => {
  const condiciones = [];
  const parametros = [];

  if (req.query.id_orden) {
    condiciones.push('h.id_orden = ?');
    parametros.push(exigirId(req.query.id_orden, 'La orden'));
  }

  if (req.query.id_estatus) {
    condiciones.push('h.id_estatus = ?');
    parametros.push(exigirId(req.query.id_estatus, 'El estatus'));
  }

  const fechaValida = (f) => /^\d{4}-\d{2}-\d{2}$/.test(String(f));

  if (req.query.desde && fechaValida(req.query.desde)) {
    condiciones.push('h.fecha_hora >= ?');
    parametros.push(`${req.query.desde} 00:00:00`);
  }

  if (req.query.hasta && fechaValida(req.query.hasta)) {
    condiciones.push('h.fecha_hora <= ?');
    parametros.push(`${req.query.hasta} 23:59:59`);
  }

  const busqueda = String(req.query.q || '').trim().slice(0, 100);

  if (busqueda) {
    const patron = `%${busqueda}%`;
    condiciones.push('(c.nombre_completo LIKE ? OR v.placas LIKE ? OR u.nombre_completo LIKE ? OR h.comentario LIKE ?)');
    parametros.push(patron, patron, patron, patron);
  }

  if (esRol(req, 'Mecánico')) {
    condiciones.push('(o.id_mecanico = ? OR h.id_usuario = ?)');
    parametros.push(req.usuario.id_usuario, req.usuario.id_usuario);
  }

  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

  const [historial] = await pool.execute(
    `SELECT h.id_historial, h.id_orden, h.id_estatus, e.nombre AS estatus, e.color_hex,
            h.fecha_hora, h.comentario, u.nombre_completo AS usuario,
            c.nombre_completo AS cliente, v.placas,
            CONCAT(ma.nombre, ' ', mo.nombre) AS vehiculo
     FROM historial_estatus h
     INNER JOIN estatus_orden e ON e.id_estatus = h.id_estatus
     INNER JOIN usuario u ON u.id_usuario = h.id_usuario
     INNER JOIN orden_servicio o ON o.id_orden = h.id_orden
     INNER JOIN vehiculo v ON v.id_vehiculo = o.id_vehiculo
     INNER JOIN modelo mo ON mo.id_modelo = v.id_modelo
     INNER JOIN marca ma ON ma.id_marca = mo.id_marca
     INNER JOIN cliente c ON c.id_cliente = v.id_cliente
     ${where}
     ORDER BY h.fecha_hora DESC, h.id_historial DESC
     LIMIT 500`,
    parametros
  );

  res.json({ ok: true, historial });
};

module.exports = {
  listarOrdenes,
  consultarOrden,
  crearOrden,
  actualizarOrden,
  asignarMecanico,
  registrarDiagnostico,
  cambiarEstatus,
  listarHistorial,
  obtenerOrden,
  folio
};
