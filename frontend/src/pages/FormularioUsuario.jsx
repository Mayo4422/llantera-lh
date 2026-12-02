
function FormularioUsuario({
  valores,
  onChange,
  editando = false,
  rolOriginal = '',
  error = ''
}) {
  // Se pide la contraseña al crear un Administrador o al cambiar a alguien a Administrador
  const pedirConfirmacion =
    valores.id_rol === '3' && (!editando || rolOriginal !== '3');

  function actualizar(event) {
    const { name, value } = event.target;

    onChange({
      ...valores,
      [name]: value
    });
  }

  return (
    <>
      {error && (
        <p role="alert" style={{ color: '#dc2626' }}>
          {error}
        </p>
      )}

      <div className="campo-formulario">
        <label htmlFor="usuario-nombre">
          Nombre completo
        </label>

        <input
          id="usuario-nombre"
          name="nombre_completo"
          type="text"
          maxLength={100}
          autoComplete="name"
          placeholder="Nombre del empleado"
          value={valores.nombre_completo}
          onChange={actualizar}
          required
        />
      </div>

      <div className="campo-formulario">
        <label htmlFor="usuario-login">
          Nombre de usuario
        </label>

        <input
          id="usuario-login"
          name="usuario"
          type="text"
          maxLength={30}
          autoComplete="off"
          placeholder="Usuario para iniciar sesión"
          value={valores.usuario}
          onChange={actualizar}
          required
        />
      </div>

      {!editando && (
        <div className="campo-formulario">
          <label htmlFor="usuario-contrasena">
            Contraseña temporal
          </label>

          <input
            id="usuario-contrasena"
            name="contrasena"
            type="password"
            minLength={12}
            autoComplete="new-password"
            placeholder="Mínimo 12 caracteres"
            value={valores.contrasena}
            onChange={actualizar}
            required
          />

          <small>
            El empleado deberá cambiarla al iniciar sesión.
          </small>
        </div>
      )}

      <div className="campo-formulario">
        <label htmlFor="usuario-rol">
          Rol
        </label>

        <select
          id="usuario-rol"
          name="id_rol"
          value={valores.id_rol}
          onChange={actualizar}
          required
        >
          <option value="">
            Seleccionar rol
          </option>

          <option value="1">Mecánico</option>
          <option value="2">Recepción</option>
          <option value="3">Administrador</option>
        </select>
      </div>

      {pedirConfirmacion && (
        <div className="campo-formulario">
          <label htmlFor="usuario-confirmacion-admin">
            Tu contraseña
          </label>

          <input
            id="usuario-confirmacion-admin"
            name="contrasena_administrador"
            type="password"
            autoComplete="current-password"
            placeholder="Escribe tu contraseña para confirmar"
            value={valores.contrasena_administrador || ''}
            onChange={actualizar}
            required
          />

          <small>
            {editando
              ? 'Para cambiar a este usuario a administrador debes confirmar con tu contraseña.'
              : 'Para agregar un administrador debes confirmar con tu contraseña.'}
          </small>
        </div>
      )}
    </>
  );
}

export default FormularioUsuario;
