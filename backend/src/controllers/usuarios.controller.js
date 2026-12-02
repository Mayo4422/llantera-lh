const pool = require('../db/pool');
const bcrypt = require('bcrypt');
const { confirmarContrasenaSesion } = require('../utils/eliminacion');

const ID_ROL_ADMINISTRADOR = 3;

const CAMPOS_USUARIO = `
  u.id_usuario,
  u.nombre_completo,
  u.usuario,
  u.id_rol,
  r.nombre AS rol,
  u.activo,
  u.debe_cambiar_contrasena,
  u.ultimo_acceso,
  u.fecha_creacion
`;

const responderError = (res, error) => {
  console.error('Error en usuarios:', error);

  if (error.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({
      ok: false,
      mensaje: 'El nombre de usuario ya está registrado'
    });
  }

  return res.status(500).json({
    ok: false,
    mensaje: 'Error interno del servidor'
  });
};

const idValido = (valor) => {
  const numero = Number(valor);

  return (
    Number.isSafeInteger(numero) &&
    numero > 0 &&
    numero <= 4294967295
  );
};

const validarNombre = (nombre) =>
  typeof nombre === 'string' &&
  nombre.trim().length >= 3 &&
  nombre.trim().length <= 100;

const validarUsuario = (usuario) =>
  typeof usuario === 'string' &&
  /^[a-zA-Z0-9._-]{3,30}$/.test(usuario);

const validarContrasena = (contrasena) =>
  typeof contrasena === 'string' &&
  contrasena.length >= 12 &&
  Buffer.byteLength(contrasena, 'utf8') <= 72;

const obtenerUsuario = async (id) => {
  const [filas] = await pool.execute(
    `SELECT ${CAMPOS_USUARIO}
     FROM usuario u
     INNER JOIN rol r ON r.id_rol = u.id_rol
     WHERE u.id_usuario = ?`,
    [id]
  );

  return filas[0] || null;
};

const rolExistente = async (idRol) => {
  const [filas] = await pool.execute(
    'SELECT id_rol FROM rol WHERE id_rol = ?',
    [idRol]
  );

  return filas.length > 0;
};

const listarUsuarios = async (req, res) => {
  try {
    const [usuarios] = await pool.execute(
      `SELECT ${CAMPOS_USUARIO}
       FROM usuario u
       INNER JOIN rol r ON r.id_rol = u.id_rol
       ORDER BY u.id_usuario ASC`
    );

    return res.json({
      ok: true,
      total: usuarios.length,
      usuarios
    });

  } catch (error) {
    return responderError(res, error);
  }
};

const consultarUsuario = async (req, res) => {
  try {
    if (!idValido(req.params.id)) {
      return res.status(400).json({
        ok: false,
        mensaje: 'ID de usuario inválido'
      });
    }

    const usuario = await obtenerUsuario(
      Number(req.params.id)
    );

    if (!usuario) {
      return res.status(404).json({
        ok: false,
        mensaje: 'Usuario no encontrado'
      });
    }

    return res.json({
      ok: true,
      usuario
    });

  } catch (error) {
    return responderError(res, error);
  }
};

const crearUsuario = async (req, res) => {
  try {
    const {
      nombre_completo,
      usuario,
      contrasena,
      id_rol
    } = req.body || {};

    const nombre =
      typeof nombre_completo === 'string'
        ? nombre_completo.trim()
        : '';

    const nombreUsuario =
      typeof usuario === 'string'
        ? usuario.trim()
        : '';

    const rol = Number(id_rol);

    if (
      !validarNombre(nombre) ||
      !validarUsuario(nombreUsuario) ||
      !validarContrasena(contrasena) ||
      !Number.isInteger(rol) ||
      rol < 1 ||
      rol > 255
    ) {
      return res.status(400).json({
        ok: false,
        mensaje:
          'Datos inválidos. Verifica el nombre, usuario, rol y contraseña de al menos 12 caracteres y máximo 72 bytes'
      });
    }

    if (!(await rolExistente(rol))) {
      return res.status(400).json({
        ok: false,
        mensaje: 'El rol seleccionado no existe'
      });
    }

    // Para crear un Administrador se pide otra vez la contraseña de quien tiene la sesión
    if (
      rol === ID_ROL_ADMINISTRADOR &&
      !(await confirmarContrasenaSesion(req))
    ) {
      return res.status(403).json({
        ok: false,
        mensaje: 'Tu contraseña es incorrecta. Escríbela para confirmar la creación del administrador'
      });
    }

    const hash = await bcrypt.hash(contrasena, 12);

    const [resultado] = await pool.execute(
      `INSERT INTO usuario (
         nombre_completo,
         usuario,
         contrasena_hash,
         id_rol,
         activo,
         debe_cambiar_contrasena
       )
       VALUES (?, ?, ?, ?, 1, 1)`,
      [nombre, nombreUsuario, hash, rol]
    );

    const nuevoUsuario = await obtenerUsuario(
      resultado.insertId
    );

    return res.status(201).json({
      ok: true,
      mensaje: 'Usuario creado correctamente',
      usuario: nuevoUsuario
    });

  } catch (error) {
    return responderError(res, error);
  }
};

const actualizarUsuario = async (req, res) => {
  try {
    if (!idValido(req.params.id)) {
      return res.status(400).json({
        ok: false,
        mensaje: 'ID de usuario inválido'
      });
    }

    const id = Number(req.params.id);
    const actual = await obtenerUsuario(id);

    if (!actual) {
      return res.status(404).json({
        ok: false,
        mensaje: 'Usuario no encontrado'
      });
    }

    const {
      nombre_completo,
      usuario,
      id_rol
    } = req.body || {};

    const nombre =
      typeof nombre_completo === 'string'
        ? nombre_completo.trim()
        : '';

    const nombreUsuario =
      typeof usuario === 'string'
        ? usuario.trim()
        : '';

    const rol = Number(id_rol);

    if (
      !validarNombre(nombre) ||
      !validarUsuario(nombreUsuario) ||
      !Number.isInteger(rol) ||
      rol < 1 ||
      rol > 255
    ) {
      return res.status(400).json({
        ok: false,
        mensaje: 'Los datos del usuario son inválidos'
      });
    }

    if (!(await rolExistente(rol))) {
      return res.status(400).json({
        ok: false,
        mensaje: 'El rol seleccionado no existe'
      });
    }

    if (
      id === Number(req.usuario.id_usuario) &&
      rol !== Number(actual.id_rol)
    ) {
      return res.status(403).json({
        ok: false,
        mensaje: 'No puedes cambiar tu propio rol'
      });
    }

    // Convertir a un usuario en Administrador también exige la contraseña de quien tiene la sesión
    if (
      rol === ID_ROL_ADMINISTRADOR &&
      Number(actual.id_rol) !== ID_ROL_ADMINISTRADOR &&
      !(await confirmarContrasenaSesion(req))
    ) {
      return res.status(403).json({
        ok: false,
        mensaje: 'Tu contraseña es incorrecta. Escríbela para confirmar el cambio a administrador'
      });
    }

    await pool.execute(
      `UPDATE usuario
       SET nombre_completo = ?,
           usuario = ?,
           version_token = version_token +
             IF(id_rol <> ?, 1, 0),
           id_rol = ?
       WHERE id_usuario = ?`,
      [
        nombre,
        nombreUsuario,
        rol,
        rol,
        id
      ]
    );

    return res.json({
      ok: true,
      mensaje: 'Usuario actualizado correctamente',
      usuario: await obtenerUsuario(id)
    });

  } catch (error) {
    return responderError(res, error);
  }
};

const cambiarEstado = async (req, res) => {
  try {
    if (!idValido(req.params.id)) {
      return res.status(400).json({
        ok: false,
        mensaje: 'ID de usuario inválido'
      });
    }

    const id = Number(req.params.id);
    const { activo } = req.body || {};

    if (typeof activo !== 'boolean') {
      return res.status(400).json({
        ok: false,
        mensaje: 'El estado debe ser true o false'
      });
    }

    const actual = await obtenerUsuario(id);

    if (!actual) {
      return res.status(404).json({
        ok: false,
        mensaje: 'Usuario no encontrado'
      });
    }

    if (
      id === Number(req.usuario.id_usuario) &&
      activo === false
    ) {
      return res.status(403).json({
        ok: false,
        mensaje: 'No puedes desactivar tu propia cuenta'
      });
    }

    await pool.execute(
      `UPDATE usuario
       SET version_token = version_token +
             IF(activo <> ?, 1, 0),
           activo = ?
       WHERE id_usuario = ?`,
      [
        activo ? 1 : 0,
        activo ? 1 : 0,
        id
      ]
    );

    return res.json({
      ok: true,
      mensaje: activo
        ? 'Usuario activado correctamente'
        : 'Usuario desactivado correctamente',
      usuario: await obtenerUsuario(id)
    });

  } catch (error) {
    return responderError(res, error);
  }
};

const restablecerContrasena = async (req, res) => {
  try {
    if (!idValido(req.params.id)) {
      return res.status(400).json({
        ok: false,
        mensaje: 'ID de usuario inválido'
      });
    }

    const id = Number(req.params.id);
    const { contrasena } = req.body || {};

    if (!validarContrasena(contrasena)) {
      return res.status(400).json({
        ok: false,
        mensaje:
          'La contraseña debe tener al menos 12 caracteres y no superar 72 bytes'
      });
    }

    if (id === Number(req.usuario.id_usuario)) {
      return res.status(403).json({
        ok: false,
        mensaje:
          'Utiliza el cambio de contraseña personal para tu propia cuenta'
      });
    }

    const actual = await obtenerUsuario(id);

    if (!actual) {
      return res.status(404).json({
        ok: false,
        mensaje: 'Usuario no encontrado'
      });
    }

    const hash = await bcrypt.hash(contrasena, 12);

    await pool.execute(
      `UPDATE usuario
       SET contrasena_hash = ?,
           debe_cambiar_contrasena = 1,
           version_token = version_token + 1
       WHERE id_usuario = ?`,
      [hash, id]
    );

    return res.json({
      ok: true,
      mensaje:
        'Contraseña restablecida. El usuario deberá cambiarla al iniciar sesión'
    });

  } catch (error) {
    return responderError(res, error);
  }
};

const listarRoles = async (req, res) => {
  try {
    const [roles] = await pool.execute(
      `SELECT r.id_rol, r.nombre, r.descripcion,
              COUNT(u.id_usuario) AS total_usuarios,
              COALESCE(SUM(u.activo = 1), 0) AS usuarios_activos
       FROM rol r
       LEFT JOIN usuario u ON u.id_rol = r.id_rol
       GROUP BY r.id_rol, r.nombre, r.descripcion
       ORDER BY r.id_rol DESC`
    );

    return res.json({ ok: true, roles });
  } catch (error) {
    return responderError(res, error);
  }
};

module.exports = {
  listarRoles,
  listarUsuarios,
  consultarUsuario,
  crearUsuario,
  actualizarUsuario,
  cambiarEstado,
  restablecerContrasena
};
