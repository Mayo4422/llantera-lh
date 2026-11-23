const pool = require('../db/pool');
const { exigirId, ErrorApi, esRol } = require('../utils/comun');

const filtroDestino = (req) => {
  if (esRol(req, 'Administrador')) {
    return { sql: '1 = 1', parametros: [] };
  }

  if (esRol(req, 'Mecánico')) {
    return {
      sql: `n.id_rol_destino = 1 AND n.id_orden IN (
              SELECT id_orden FROM orden_servicio
              WHERE id_mecanico = ? OR id_mecanico IS NULL)`,
      parametros: [req.usuario.id_usuario]
    };
  }

  return {
    sql: 'n.id_rol_destino = (SELECT id_rol FROM usuario WHERE id_usuario = ?)',
    parametros: [req.usuario.id_usuario]
  };
};

const listarNotificaciones = async (req, res) => {
  const destino = filtroDestino(req);
  const condiciones = [destino.sql];
  const parametros = [req.usuario.id_usuario, ...destino.parametros];

  if (req.query.estado === 'no_leidas') {
    condiciones.push('nl.id_usuario IS NULL');
  } else if (req.query.estado === 'leidas') {
    condiciones.push('nl.id_usuario IS NOT NULL');
  }

  const [notificaciones] = await pool.execute(
    `SELECT n.id_notificacion, n.id_orden, n.tipo, n.mensaje, n.fecha_hora,
            r.nombre AS rol_destino, u.nombre_completo AS origen,
            nl.fecha_lectura,
            (nl.id_usuario IS NOT NULL) AS leida
     FROM notificacion n
     INNER JOIN rol r ON r.id_rol = n.id_rol_destino
     INNER JOIN usuario u ON u.id_usuario = n.id_usuario_origen
     LEFT JOIN notificacion_lectura nl
       ON nl.id_notificacion = n.id_notificacion AND nl.id_usuario = ?
     WHERE ${condiciones.join(' AND ')}
     ORDER BY n.fecha_hora DESC, n.id_notificacion DESC
     LIMIT 300`,
    parametros
  );

  res.json({ ok: true, notificaciones });
};

const contarNoLeidas = async (req, res) => {
  const destino = filtroDestino(req);

  const [filas] = await pool.execute(
    `SELECT COUNT(*) AS total
     FROM notificacion n
     LEFT JOIN notificacion_lectura nl
       ON nl.id_notificacion = n.id_notificacion AND nl.id_usuario = ?
     WHERE ${destino.sql} AND nl.id_usuario IS NULL`,
    [req.usuario.id_usuario, ...destino.parametros]
  );

  res.json({ ok: true, total: Number(filas[0].total) });
};

const marcarLeida = async (req, res) => {
  const id = exigirId(req.params.id, 'La notificación');
  const destino = filtroDestino(req);

  const [existe] = await pool.execute(
    `SELECT n.id_notificacion FROM notificacion n
     WHERE n.id_notificacion = ? AND ${destino.sql}`,
    [id, ...destino.parametros]
  );

  if (existe.length === 0) {
    throw new ErrorApi(404, 'Notificación no encontrada');
  }

  await pool.execute(
    'INSERT IGNORE INTO notificacion_lectura (id_notificacion, id_usuario) VALUES (?, ?)',
    [id, req.usuario.id_usuario]
  );

  res.json({ ok: true, mensaje: 'Notificación marcada como leída' });
};

const marcarTodas = async (req, res) => {
  const destino = filtroDestino(req);

  const [resultado] = await pool.execute(
    `INSERT IGNORE INTO notificacion_lectura (id_notificacion, id_usuario)
     SELECT n.id_notificacion, ? FROM notificacion n WHERE ${destino.sql}`,
    [req.usuario.id_usuario, ...destino.parametros]
  );

  res.json({
    ok: true,
    mensaje: 'Notificaciones marcadas como leídas',
    total: resultado.affectedRows
  });
};

module.exports = {
  listarNotificaciones,
  contarNoLeidas,
  marcarLeida,
  marcarTodas
};
