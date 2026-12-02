const { emitirNotificacion } = require('../sockets/tiempoReal');

const ROLES = {
  MECANICO: 1,
  RECEPCION: 2,
  ADMINISTRADOR: 3
};

const ESTATUS = {
  RECIBIDO: 1,
  EN_DIAGNOSTICO: 2,
  EN_PROCESO: 3,
  ESPERANDO_REFACCION: 4,
  TERMINADO: 5,
  ENTREGADO: 6,
  CANCELADO: 7
};

const ESTADO_SOLICITUD = {
  SOLICITADA: 1,
  PENDIENTE_AUTORIZACION: 2,
  NO_AUTORIZADA: 3,
  ENTREGADA: 4
};

class ErrorApi extends Error {
  constructor(status, mensaje) {
    super(mensaje);
    this.status = status;
  }
}

const idValido = (valor) => {
  const numero = Number(valor);

  return (
    Number.isSafeInteger(numero) &&
    numero > 0 &&
    numero <= 4294967295
  );
};

const exigirId = (valor, campo = 'ID') => {
  if (!idValido(valor)) {
    throw new ErrorApi(400, `${campo} no es válido`);
  }

  return Number(valor);
};

const textoOpcional = (valor, max, campo) => {
  if (valor === undefined || valor === null) return null;

  if (typeof valor !== 'string') {
    throw new ErrorApi(400, `${campo} no es válido`);
  }

  const limpio = valor.trim();

  if (limpio.length > max) {
    throw new ErrorApi(
      400,
      `${campo} no debe superar ${max} caracteres`
    );
  }

  return limpio || null;
};

const textoObligatorio = (valor, min, max, campo) => {
  if (typeof valor !== 'string') {
    throw new ErrorApi(400, `${campo} es obligatorio`);
  }

  const limpio = valor.trim();

  if (limpio.length < min || limpio.length > max) {
    throw new ErrorApi(
      400,
      `${campo} debe tener entre ${min} y ${max} caracteres`
    );
  }

  return limpio;
};

const booleano = (valor) =>
  valor === true || valor === 1 || valor === '1' ? 1 : 0;

const booleanoEstricto = (valor, campo = 'El estado') => {
  if (typeof valor !== 'boolean') {
    throw new ErrorApi(400, `${campo} debe ser true o false`);
  }

  return valor ? 1 : 0;
};

const manejar = (controlador) => async (req, res) => {
  try {
    await controlador(req, res);
  } catch (error) {
    if (error instanceof ErrorApi) {
      return res.status(error.status).json({
        ok: false,
        mensaje: error.message
      });
    }

    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({
        ok: false,
        mensaje: 'Ya existe un registro con esos datos'
      });
    }

    if (error.code === 'ER_CHECK_CONSTRAINT_VIOLATED') {
      return res.status(400).json({
        ok: false,
        mensaje: 'Los datos no cumplen las reglas de la base de datos'
      });
    }

    if (error.code === 'ER_NO_REFERENCED_ROW_2') {
      return res.status(400).json({
        ok: false,
        mensaje: 'Uno de los registros relacionados no existe'
      });
    }

    console.error(`Error en ${req.method} ${req.originalUrl}:`, error);

    return res.status(500).json({
      ok: false,
      mensaje: 'Error interno del servidor'
    });
  }
};

const enTransaccion = async (pool, fn) => {
  const conexion = await pool.getConnection();
  conexion.notificacionesPendientes = [];

  try {
    await conexion.beginTransaction();
    const resultado = await fn(conexion);
    await conexion.commit();
    conexion.notificacionesPendientes.forEach(emitirNotificacion);
    return resultado;
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
};

const notificar = async (
  conexion,
  { idOrden, tipo, mensaje, idRolDestino, idUsuarioOrigen }
) => {
  const texto = String(mensaje).slice(0, 200);

  const [resultado] = await conexion.execute(
    `INSERT INTO notificacion
       (id_orden, tipo, mensaje, id_rol_destino, id_usuario_origen)
     VALUES (?, ?, ?, ?, ?)`,
    [idOrden, tipo, texto, idRolDestino, idUsuarioOrigen]
  );

  let idMecanico = null;

  if (idRolDestino === ROLES.MECANICO) {
    const [filas] = await conexion.execute(
      'SELECT id_mecanico FROM orden_servicio WHERE id_orden = ?',
      [idOrden]
    );
    idMecanico = filas[0]?.id_mecanico ?? null;
  }

  const notificacion = {
    id_notificacion: resultado.insertId,
    id_orden: idOrden,
    tipo,
    mensaje: texto,
    id_rol_destino: idRolDestino,
    id_mecanico: idMecanico,
    id_usuario_origen: idUsuarioOrigen
  };

  if (Array.isArray(conexion.notificacionesPendientes)) {
    conexion.notificacionesPendientes.push(notificacion);
  } else {
    emitirNotificacion(notificacion);
  }
};

const registrarHistorial = async (
  conexion,
  { idOrden, idEstatus, idUsuario, comentario }
) => {
  await conexion.execute(
    `INSERT INTO historial_estatus
       (id_orden, id_estatus, id_usuario, comentario)
     VALUES (?, ?, ?, ?)`,
    [
      idOrden,
      idEstatus,
      idUsuario,
      comentario ? String(comentario).slice(0, 200) : null
    ]
  );
};

const esRol = (req, ...nombres) =>
  nombres.includes(req.usuario?.rol);

module.exports = {
  ROLES,
  ESTATUS,
  ESTADO_SOLICITUD,
  ErrorApi,
  idValido,
  exigirId,
  textoOpcional,
  textoObligatorio,
  booleano,
  booleanoEstricto,
  manejar,
  enTransaccion,
  notificar,
  registrarHistorial,
  esRol
};
