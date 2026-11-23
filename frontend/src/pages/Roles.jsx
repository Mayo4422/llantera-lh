import { useCallback, useEffect, useState } from 'react';
import { Shield, Users } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

function Roles() {
  const { peticion } = useAuth();
  const [roles, setRoles] = useState([]);
  const [error, setError] = useState('');

  const cargar = useCallback(async () => {
    try {
      const datos = await peticion('/usuarios/roles');
      setRoles(datos.roles);
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }, [peticion]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const asignados = roles.reduce((suma, r) => suma + Number(r.total_usuarios), 0);

  return (
    <div className="contenedor">

      <div className="encabezado-pagina">
        <div>
          <h1>Roles</h1>
          <p>
            Roles del sistema y personal asignado a cada uno
          </p>
        </div>
      </div>

      {error && <p role="alert" className="mensaje-error">{error}</p>}

      <div className="estadisticas estadisticas-roles">

        <div className="tarjeta-estadistica">
          <div>
            <p>Roles del sistema</p>
            <h2>{roles.length}</h2>
          </div>
          <Shield size={24} />
        </div>

        <div className="tarjeta-estadistica">
          <div>
            <p>Usuarios asignados</p>
            <h2>{asignados}</h2>
          </div>
          <Users size={24} />
        </div>

      </div>

      <div className="tarjeta-tabla">

        <div className="tabla-encabezado">
          <div>
            <h3>Lista de roles</h3>
            <p>Los roles se asignan al crear o editar un usuario</p>
          </div>
        </div>

        <table className="tabla-roles">

          <thead>
            <tr>
              <th>Rol</th>
              <th>Descripción</th>
              <th>Usuarios asignados</th>
            </tr>
          </thead>

          <tbody>
            {roles.map((r) => (
              <tr key={r.id_rol}>
                <td>
                  <span className="etiqueta-rol">
                    {r.nombre}
                  </span>
                </td>
                <td>{r.descripcion}</td>
                <td>
                  {Number(r.total_usuarios)}
                  {Number(r.total_usuarios) !== Number(r.usuarios_activos) &&
                    ` (${Number(r.usuarios_activos)} activos)`}
                </td>
              </tr>
            ))}
          </tbody>

        </table>

      </div>

    </div>
  );
}

export default Roles;
