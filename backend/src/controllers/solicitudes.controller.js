const pool = require('../db/pool');
const {
  ROLES,
  ESTATUS,
  ESTADO_SOLICITUD,
  ErrorApi,
  exigirId,
  textoObligatorio,
  textoOpcional,
  booleano,
  enTransaccion,
  notificar,
  registrarHistorial,
  esRol
} = require('../utils/comun');

const folio = (id) => `OS-${String(id).padStart(5, '0')}`;

const TRANSICIONES = {
  [ESTADO_SOLICITUD.SOLICITADA]: [
    ESTADO_SOLICITUD.PENDIENTE_AUTORIZACION,
    ESTADO_SOLICITUD.NO_AUTORIZADA,
    ESTADO_SOLICITUD.ENTREGADA
  ],
  [ESTADO_SOLICITUD.PENDIENTE_AUTORIZACION]: [
    ESTADO_SOLICITUD.NO_AUTORIZADA,
    ESTADO_SOLICITUD.ENTREGADA
  ],
  [ESTADO_SOLICITUD.NO_AUTORIZADA]: [],
  [ESTADO_SOLICITUD.ENTREGADA]: []
};

const CAMPOS = `
  s.id_solicitud,
  s.id_orden,
  s.nombre_pieza,
  s.cantidad,
  s.nota,
  s.id_estado_solicitud,
  es.nombre AS estado,
  s.id_usuario_solicita,
  us.nombre_completo AS solicita,
  s.fecha_solicitud,
  s.id_usuario_atiende,
  ua.nombre_completo AS atiende,
  s.fecha_atencion,
  o.id_estatus AS id_estatus_orden,
  c.nombre_completo AS cliente,
  v.placas,
  CONCAT(ma.nombre, ' ', mo.nombre) AS vehiculo
`;

const FROM = `
  FROM solicitud_pieza s
  INNER JOIN estado_solicitud es ON es.id_estado_solicitud = s.id_estado_solicitud
  INNER JOIN usuario us ON us.id_usuario = s.id_usuario_solicita
  LEFT JOIN usuario ua ON ua.id_usuario = s.id_usuario_atiende
  INNER JOIN orden_servicio o ON o.id_orden = s.id_orden
  INNER JOIN vehiculo v ON v.id_vehiculo = o.id_vehiculo
  INNER JOIN modelo mo ON mo.id_modelo = v.id_modelo
  INNER JOIN marca ma ON ma.id_marca = mo.id_marca
  INNER JOIN cliente c ON c.id_cliente = v.id_cliente
`;

const obtenerSolicitud = async (id) => {
  const [filas] = await pool.execute(
    `SELECT ${CAMPOS} ${FROM} WHERE s.id_solicitud = ?`,
    [id]
  );

  return filas[0] || null;
};

const listarSolicitudes = async (req, res) => {
  const condiciones = [];
  const parametros = [];

  if (req.query.id_estado_solicitud) {
    condiciones.push('s.id_estado_solicitud = ?');
    parametros.push(exigirId(req.query.id_estado_solicitud, 'El estado'));
  }

  if (req.query.pendientes === '1') {
    condiciones.push('s.id_estado_solicitud IN (1, 2)');
  }

  if (req.query.id_orden) {
    condiciones.push('s.id_orden = ?');
    parametros.push(exigirId(req.query.id_orden, 'La orden'));
  }

  const busqueda = String(req.query.q || '').trim().slice(0, 100);

  if (busqueda) {
    const patron = `%${busqueda}%`;
    condiciones.push('(s.nombre_pieza LIKE ? OR c.nombre_completo LIKE ? OR v.placas LIKE ? OR us.nombre_completo LIKE ?)');
    parametros.push(patron, patron, patron, patron);
  }

  if (esRol(req, 'Mecánico')) {
    condiciones.push('(s.id_usuario_solicita = ? OR o.id_mecanico = ?)');
    parametros.push(req.usuario.id_usuario, req.usuario.id_usuario);
  }

  const where = condiciones.length ? `WHERE ${condiciones.join(' AND ')}` : '';

  const [solicitudes] = await pool.execute(
    `SELECT ${CAMPOS} ${FROM} ${where}
     ORDER BY s.fecha_solicitud DESC
     LIMIT 500`,
    parametros
  );

  res.json({ ok: true, solicitudes });
};

const crearSolicitud = async (req, res) => {
  const cuerpo = req.body || {};
  const idOrden = exigirId(cuerpo.id_orden, 'La orden');
  const nombrePieza = textoObligatorio(cuerpo.nombre_pieza, 2, 100, 'El nombre de la pieza');
  const cantidad = Number(cuerpo.cantidad);

  if (!Number.isInteger(cantidad) || cantidad < 1 || cantidad > 9999) {
    throw new ErrorApi(400, 'La cantidad debe ser un número entero entre 1 y 9999');
  }

  const nota = textoOpcional(cuerpo.nota, 200, 'La nota');

  const pausarOrden = cuerpo.pausar_orden === undefined ? 1 : booleano(cuerpo.pausar_orden);

  const idSolicitud = await enTransaccion(pool, async (conexion) => {
    const [filas] = await conexion.execute(
      'SELECT id_orden, id_estatus, id_mecanico FROM orden_servicio WHERE id_orden = ? FOR UPDATE',
      [idOrden]
    );

    if (filas.length === 0) {
      throw new ErrorApi(404, 'La orden no existe');
    }

    const orden = filas[0];
    const estatus = Number(orden.id_estatus);

    if (
      esRol(req, 'Mecánico') &&
      orden.id_mecanico !== null &&
      Number(orden.id_mecanico) !== Number(req.usuario.id_usuario)
    ) {
      throw new ErrorApi(403, 'Esta orden está asignada a otro mecánico');
    }

    if (![ESTATUS.RECIBIDO, ESTATUS.EN_DIAGNOSTICO, ESTATUS.EN_PROCESO, ESTATUS.ESPERANDO_REFACCION].includes(estatus)) {
      throw new ErrorApi(409, 'Solo se piden piezas para órdenes en servicio');
    }

    const [resultado] = await conexion.execute(
      `INSERT INTO solicitud_pieza
         (id_orden, nombre_pieza, cantidad, nota, id_estado_solicitud, id_usuario_solicita)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [idOrden, nombrePieza, cantidad, nota, ESTADO_SOLICITUD.SOLICITADA, req.usuario.id_usuario]
    );

    let idMecanico = orden.id_mecanico;

    if (idMecanico === null && esRol(req, 'Mecánico')) {
      idMecanico = req.usuario.id_usuario;
    }

    if (
      pausarOrden &&
      [ESTATUS.EN_DIAGNOSTICO, ESTATUS.EN_PROCESO].includes(estatus)
    ) {
      await conexion.execute(
        'UPDATE orden_servicio SET id_estatus = ?, id_mecanico = ? WHERE id_orden = ?',
        [ESTATUS.ESPERANDO_REFACCION, idMecanico, idOrden]
      );

      await registrarHistorial(conexion, {
        idOrden,
        idEstatus: ESTATUS.ESPERANDO_REFACCION,
        idUsuario: req.usuario.id_usuario,
        comentario: `Solicitud de pieza: ${nombrePieza} (x${cantidad})`
      });
    } else if (idMecanico !== orden.id_mecanico) {
      await conexion.execute(
        'UPDATE orden_servicio SET id_mecanico = ? WHERE id_orden = ?',
        [idMecanico, idOrden]
      );
    }

    await notificar(conexion, {
      idOrden,
      tipo: 'PIEZA_SOLICITADA',
      mensaje: `Se solicitó ${cantidad} x ${nombrePieza} para la orden ${folio(idOrden)}`,
      idRolDestino: ROLES.RECEPCION,
      idUsuarioOrigen: req.usuario.id_usuario
    });

    return resultado.insertId;
  });

  res.status(201).json({
    ok: true,
    mensaje: 'Solicitud de pieza registrada',
    solicitud: await obtenerSolicitud(idSolicitud)
  });
};

const cambiarEstadoSolicitud = async (req, res) => {
  const id = exigirId(req.params.id, 'La solicitud');
  const nuevo = exigirId(req.body?.id_estado_solicitud, 'El estado');

  await enTransaccion(pool, async (conexion) => {
    const [filas] = await conexion.execute(
      `SELECT s.id_solicitud, s.id_orden, s.id_estado_solicitud, s.nombre_pieza, s.cantidad,
              o.id_estatus
       FROM solicitud_pieza s
       INNER JOIN orden_servicio o ON o.id_orden = s.id_orden
       WHERE s.id_solicitud = ? FOR UPDATE`,
      [id]
    );

    if (filas.length === 0) {
      throw new ErrorApi(404, 'Solicitud no encontrada');
    }

    const solicitud = filas[0];
    const actual = Number(solicitud.id_estado_solicitud);

    if (!TRANSICIONES[actual]?.includes(nuevo)) {
      throw new ErrorApi(409, 'Ese cambio de estado no está permitido');
    }

    if (
      actual === ESTADO_SOLICITUD.PENDIENTE_AUTORIZACION &&
      !esRol(req, 'Administrador')
    ) {
      throw new ErrorApi(403, 'Solo administración puede autorizar o rechazar esta pieza');
    }

    await conexion.execute(
      `UPDATE solicitud_pieza
       SET id_estado_solicitud = ?, id_usuario_atiende = ?, fecha_atencion = NOW()
       WHERE id_solicitud = ?`,
      [nuevo, req.usuario.id_usuario, id]
    );

    const pieza = `${solicitud.cantidad} x ${solicitud.nombre_pieza}`;
    const orden = folio(solicitud.id_orden);

    if (nuevo === ESTADO_SOLICITUD.PENDIENTE_AUTORIZACION) {
      await notificar(conexion, {
        idOrden: solicitud.id_orden,
        tipo: 'AUTORIZACION',
        mensaje: `La pieza ${pieza} de la orden ${orden} requiere autorización`,
        idRolDestino: ROLES.ADMINISTRADOR,
        idUsuarioOrigen: req.usuario.id_usuario
      });
    } else {
      await notificar(conexion, {
        idOrden: solicitud.id_orden,
        tipo: nuevo === ESTADO_SOLICITUD.ENTREGADA ? 'PIEZA_SOLICITADA' : 'AUTORIZACION',
        mensaje:
          nuevo === ESTADO_SOLICITUD.ENTREGADA
            ? `Pieza entregada: ${pieza} (orden ${orden})`
            : `Pieza no autorizada: ${pieza} (orden ${orden})`,
        idRolDestino: ROLES.MECANICO,
        idUsuarioOrigen: req.usuario.id_usuario
      });
    }
  });

  res.json({
    ok: true,
    mensaje: 'Estado de la solicitud actualizado',
    solicitud: await obtenerSolicitud(id)
  });
};

module.exports = {
  listarSolicitudes,
  crearSolicitud,
  cambiarEstadoSolicitud
};
