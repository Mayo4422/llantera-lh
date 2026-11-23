const pool = require('../db/pool');
const {
  ROLES,
  ESTATUS,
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

const TIPO_CLIENTE_MAYOREO = 2;

const folio = (id) => `OS-${String(id).padStart(5, '0')}`;

const listarEntregas = async (req, res) => {
  const condiciones = ['o.id_estatus IN (5, 6)'];
  const parametros = [];

  if (req.query.estado === 'por_cobrar') {
    condiciones.push('o.id_estatus = 5 AND ce.id_cobro IS NULL');
  } else if (req.query.estado === 'por_entregar') {
    condiciones.push('o.id_estatus = 5 AND ce.id_cobro IS NOT NULL');
  } else if (req.query.estado === 'entregado') {
    condiciones.push('o.id_estatus = 6');
  }

  const busqueda = String(req.query.q || '').trim().slice(0, 100);

  if (busqueda) {
    const patron = `%${busqueda}%`;
    const id = Number(busqueda.replace(/^OS-?/i, ''));
    condiciones.push('(c.nombre_completo LIKE ? OR v.placas LIKE ? OR ce.codigo_nota LIKE ? OR o.id_orden = ?)');
    parametros.push(patron, patron, patron, Number.isSafeInteger(id) ? id : 0);
  }

  const [entregas] = await pool.execute(
    `SELECT o.id_orden, o.id_estatus, e.nombre AS estatus, e.color_hex,
            c.nombre_completo AS cliente, c.telefono AS telefono_cliente,
            c.id_tipo_cliente,
            v.placas, CONCAT(ma.nombre, ' ', mo.nombre, ' ', v.anio) AS vehiculo,
            cs.nombre AS categoria, m.nombre_completo AS mecanico,
            (SELECT MAX(h.fecha_hora) FROM historial_estatus h
             WHERE h.id_orden = o.id_orden AND h.id_estatus = 5) AS fecha_terminado,
            ce.id_cobro, ce.codigo_nota, ce.total_cobrado, ce.descuento,
            ce.fecha_entrega AS fecha_cobro, fp.nombre AS forma_pago,
            uc.nombre_completo AS cobro_registrado_por,
            ev.id_entrega, ev.fecha_entrega, ev.cliente_conforme, ev.observaciones,
            ue.nombre_completo AS entregado_por
     FROM orden_servicio o
     INNER JOIN estatus_orden e ON e.id_estatus = o.id_estatus
     INNER JOIN vehiculo v ON v.id_vehiculo = o.id_vehiculo
     INNER JOIN modelo mo ON mo.id_modelo = v.id_modelo
     INNER JOIN marca ma ON ma.id_marca = mo.id_marca
     INNER JOIN cliente c ON c.id_cliente = v.id_cliente
     INNER JOIN categoria_servicio cs ON cs.id_categoria = o.id_categoria
     LEFT JOIN usuario m ON m.id_usuario = o.id_mecanico
     LEFT JOIN cobro_entrega ce ON ce.id_orden = o.id_orden
     LEFT JOIN forma_pago fp ON fp.id_forma_pago = ce.id_forma_pago
     LEFT JOIN usuario uc ON uc.id_usuario = ce.id_usuario_registro
     LEFT JOIN entrega_vehiculo ev ON ev.id_orden = o.id_orden
     LEFT JOIN usuario ue ON ue.id_usuario = ev.id_usuario_entrega
     WHERE ${condiciones.join(' AND ')}
     ORDER BY o.id_estatus, COALESCE(ev.fecha_entrega, ce.fecha_entrega, o.fecha_llegada) DESC
     LIMIT 500`,
    parametros
  );

  res.json({ ok: true, entregas });
};

const dinero = (valor, campo) => {
  const numero = Number(valor);

  if (!Number.isFinite(numero) || numero < 0 || numero > 99999999.99) {
    throw new ErrorApi(400, `${campo} no es válido`);
  }

  return Math.round(numero * 100) / 100;
};

const registrarCobro = async (req, res) => {
  const idOrden = exigirId(req.params.id, 'La orden');
  const cuerpo = req.body || {};

  const codigoNota = textoObligatorio(cuerpo.codigo_nota, 1, 30, 'El código de la nota');
  const total = dinero(cuerpo.total_cobrado, 'El total cobrado');
  const descuento = dinero(cuerpo.descuento ?? 0, 'El descuento');
  const idFormaPago = exigirId(cuerpo.id_forma_pago, 'La forma de pago');
  const motivo = textoOpcional(cuerpo.motivo_descuento, 200, 'El motivo del descuento');

  if (descuento > total) {
    throw new ErrorApi(400, 'El descuento no puede ser mayor que el total');
  }

  if (descuento > 0 && (!motivo || motivo.length < 3)) {
    throw new ErrorApi(400, 'Indica el motivo del descuento');
  }

  if (descuento > 0 && !esRol(req, 'Administrador')) {
    throw new ErrorApi(403, 'Solo administración puede aplicar descuentos');
  }

  await enTransaccion(pool, async (conexion) => {
    const [ordenes] = await conexion.execute(
      `SELECT o.id_estatus, c.id_tipo_cliente
       FROM orden_servicio o
       INNER JOIN vehiculo v ON v.id_vehiculo = o.id_vehiculo
       INNER JOIN cliente c ON c.id_cliente = v.id_cliente
       WHERE o.id_orden = ? FOR UPDATE`,
      [idOrden]
    );

    if (ordenes.length === 0) {
      throw new ErrorApi(404, 'Orden no encontrada');
    }

    if (Number(ordenes[0].id_estatus) !== ESTATUS.TERMINADO) {
      throw new ErrorApi(409, 'Solo se cobran órdenes con estatus Terminado');
    }

    if (descuento > 0 && Number(ordenes[0].id_tipo_cliente) !== TIPO_CLIENTE_MAYOREO) {
      throw new ErrorApi(409, 'Los descuentos solo aplican a clientes de mayoreo');
    }

    const [forma] = await conexion.execute(
      'SELECT id_forma_pago FROM forma_pago WHERE id_forma_pago = ?',
      [idFormaPago]
    );

    if (forma.length === 0) {
      throw new ErrorApi(400, 'La forma de pago no existe');
    }

    const [existente] = await conexion.execute(
      'SELECT id_cobro FROM cobro_entrega WHERE id_orden = ?',
      [idOrden]
    );

    if (existente.length > 0) {
      throw new ErrorApi(409, 'La orden ya tiene un cobro registrado');
    }

    try {
      await conexion.execute(
        `INSERT INTO cobro_entrega
           (id_orden, codigo_nota, total_cobrado, id_forma_pago, descuento,
            motivo_descuento, id_usuario_descuento, id_usuario_registro)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          idOrden,
          codigoNota,
          total,
          idFormaPago,
          descuento,
          descuento > 0 ? motivo : null,
          descuento > 0 ? req.usuario.id_usuario : null,
          req.usuario.id_usuario
        ]
      );
    } catch (error) {
      if (error.code === 'ER_DUP_ENTRY') {
        throw new ErrorApi(409, 'Ese código de nota ya fue registrado en otra orden');
      }
      throw error;
    }

    await registrarHistorial(conexion, {
      idOrden,
      idEstatus: ESTATUS.TERMINADO,
      idUsuario: req.usuario.id_usuario,
      comentario: `Cobro registrado. Nota ${codigoNota} por $${total.toFixed(2)}`
    });
  });

  res.status(201).json({ ok: true, mensaje: 'Cobro registrado correctamente' });
};

const registrarEntrega = async (req, res) => {
  const idOrden = exigirId(req.params.id, 'La orden');
  const clienteConforme = booleano(req.body?.cliente_conforme ?? 1);
  const observaciones = textoOpcional(req.body?.observaciones, 300, 'Las observaciones');

  if (!clienteConforme && (!observaciones || observaciones.length < 5)) {
    throw new ErrorApi(400, 'Describe en observaciones la inconformidad del cliente');
  }

  await enTransaccion(pool, async (conexion) => {
    const [ordenes] = await conexion.execute(
      'SELECT id_estatus FROM orden_servicio WHERE id_orden = ? FOR UPDATE',
      [idOrden]
    );

    if (ordenes.length === 0) {
      throw new ErrorApi(404, 'Orden no encontrada');
    }

    if (Number(ordenes[0].id_estatus) !== ESTATUS.TERMINADO) {
      throw new ErrorApi(409, 'Solo se entregan órdenes con estatus Terminado');
    }

    const [cobro] = await conexion.execute(
      'SELECT id_cobro FROM cobro_entrega WHERE id_orden = ?',
      [idOrden]
    );

    if (cobro.length === 0) {
      throw new ErrorApi(409, 'Registra el cobro antes de entregar el vehículo');
    }

    await conexion.execute(
      `INSERT INTO entrega_vehiculo
         (id_orden, id_usuario_entrega, cliente_conforme, observaciones)
       VALUES (?, ?, ?, ?)`,
      [idOrden, req.usuario.id_usuario, clienteConforme, observaciones]
    );

    await conexion.execute(
      'UPDATE cobro_entrega SET cliente_conforme = ? WHERE id_orden = ?',
      [clienteConforme, idOrden]
    );

    await conexion.execute(
      'UPDATE orden_servicio SET id_estatus = ? WHERE id_orden = ?',
      [ESTATUS.ENTREGADO, idOrden]
    );

    await registrarHistorial(conexion, {
      idOrden,
      idEstatus: ESTATUS.ENTREGADO,
      idUsuario: req.usuario.id_usuario,
      comentario: clienteConforme
        ? 'Vehículo entregado. Cliente conforme'
        : `Vehículo entregado con inconformidad: ${observaciones}`
    });

    await notificar(conexion, {
      idOrden,
      tipo: 'CAMBIO_ESTATUS',
      mensaje: `El vehículo de la orden ${folio(idOrden)} fue entregado`,
      idRolDestino: ROLES.MECANICO,
      idUsuarioOrigen: req.usuario.id_usuario
    });

    if (!clienteConforme) {
      await notificar(conexion, {
        idOrden,
        tipo: 'CAMBIO_ESTATUS',
        mensaje: `Entrega con inconformidad en la orden ${folio(idOrden)}`,
        idRolDestino: ROLES.ADMINISTRADOR,
        idUsuarioOrigen: req.usuario.id_usuario
      });
    }
  });

  res.status(201).json({ ok: true, mensaje: 'Entrega registrada. La orden quedó como Entregado' });
};

module.exports = {
  listarEntregas,
  registrarCobro,
  registrarEntrega
};
