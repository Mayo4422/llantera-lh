const { Server } = require('socket.io');
const jwt = require('jsonwebtoken');
const pool = require('../db/pool');

const ID_ROL_ADMINISTRADOR = 3;

let io = null;

const autenticarSocket = async (socket, next) => {
  try {
    const token = socket.handshake.auth?.token;
    const datos = jwt.verify(String(token || ''), process.env.JWT_SECRET);

    const [filas] = await pool.execute(
      `SELECT id_usuario, id_rol, activo, debe_cambiar_contrasena, version_token
       FROM usuario WHERE id_usuario = ?`,
      [datos.id_usuario]
    );

    const usuario = filas[0];

    if (
      !usuario ||
      Number(usuario.activo) !== 1 ||
      Number(usuario.debe_cambiar_contrasena) === 1 ||
      datos.version_token !== Number(usuario.version_token)
    ) {
      return next(new Error('Sesión no válida'));
    }

    socket.data.usuario = usuario;
    return next();
  } catch {
    return next(new Error('Sesión no válida'));
  }
};

const iniciarTiempoReal = (servidorHttp, origen) => {
  io = new Server(servidorHttp, { cors: { origin: origen } });

  io.use(autenticarSocket);

  io.on('connection', (socket) => {
    const { id_usuario: idUsuario, id_rol: idRol } = socket.data.usuario;
    socket.join(`usuario:${idUsuario}`);
    socket.join(`rol:${idRol}`);
  });

  return io;
};

const emitirNotificacion = (notificacion) => {
  if (!io) return;

  const destino = notificacion.id_mecanico
    ? `usuario:${notificacion.id_mecanico}`
    : `rol:${notificacion.id_rol_destino}`;

  io.to(destino)
    .to(`rol:${ID_ROL_ADMINISTRADOR}`)
    .emit('notificacion', notificacion);
};

module.exports = {
  iniciarTiempoReal,
  emitirNotificacion
};
