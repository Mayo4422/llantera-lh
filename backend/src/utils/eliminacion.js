const pool = require('../db/pool');
const bcrypt = require('bcrypt');

// Compara la contraseña enviada en contrasena_administrador con la del usuario en sesión
const confirmarContrasenaSesion = async (req) => {
  const confirmacion = req.body?.contrasena_administrador;

  if (
    typeof confirmacion !== 'string' ||
    confirmacion.length === 0 ||
    Buffer.byteLength(confirmacion, 'utf8') > 72
  ) {
    return false;
  }

  const [filas] = await pool.execute(
    'SELECT contrasena_hash FROM usuario WHERE id_usuario = ?',
    [req.usuario.id_usuario]
  );

  return (
    filas.length > 0 &&
    bcrypt.compare(confirmacion, filas[0].contrasena_hash)
  );
};

// Borra las órdenes de los vehículos indicados junto con todo lo que depende de ellas
const eliminarOrdenesDeVehiculos = async (conexion, idsVehiculo) => {
  if (idsVehiculo.length === 0) return 0;

  const marcas = idsVehiculo.map(() => '?').join(', ');
  const [ordenes] = await conexion.query(
    `SELECT id_orden FROM orden_servicio WHERE id_vehiculo IN (${marcas})`,
    idsVehiculo
  );

  const idsOrden = ordenes.map((o) => o.id_orden);
  if (idsOrden.length === 0) return 0;

  const marcasOrden = idsOrden.map(() => '?').join(', ');

  await conexion.query(
    `DELETE nl FROM notificacion_lectura nl
     INNER JOIN notificacion n ON n.id_notificacion = nl.id_notificacion
     WHERE n.id_orden IN (${marcasOrden})`,
    idsOrden
  );

  for (const tabla of [
    'notificacion',
    'entrega_vehiculo',
    'cobro_entrega',
    'solicitud_pieza',
    'historial_estatus',
    'orden_servicio'
  ]) {
    await conexion.query(`DELETE FROM ${tabla} WHERE id_orden IN (${marcasOrden})`, idsOrden);
  }

  return idsOrden.length;
};

// Ejecuta la función dentro de una transacción
const enTransaccion = async (funcion) => {
  const conexion = await pool.getConnection();

  try {
    await conexion.beginTransaction();
    const resultado = await funcion(conexion);
    await conexion.commit();
    return resultado;
  } catch (error) {
    await conexion.rollback();
    throw error;
  } finally {
    conexion.release();
  }
};

module.exports = {
  confirmarContrasenaSesion,
  eliminarOrdenesDeVehiculos,
  enTransaccion
};
