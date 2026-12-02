import { useCallback, useState } from 'react';

import Modal from './Modal';

// Confirmación de eliminación: el administrador debe escribir su contraseña.
// Se monta solo mientras está abierto, así cada apertura empieza con el campo vacío.
function ModalEliminar({ abierto, titulo, aviso, onCerrar, onConfirmar }) {
  const [contrasena, setContrasena] = useState('');
  const [error, setError] = useState('');
  const [eliminando, setEliminando] = useState(false);

  const cerrar = useCallback(() => {
    if (!eliminando) onCerrar();
  }, [eliminando, onCerrar]);

  const confirmar = async () => {
    if (!contrasena) {
      setError('Escribe tu contraseña para confirmar la eliminación');
      return;
    }

    setEliminando(true);

    try {
      await onConfirmar(contrasena);
    } catch (err) {
      setError(err.message);
    } finally {
      setEliminando(false);
    }
  };

  return (
    <Modal
      abierto={abierto}
      titulo={titulo}
      descripcion="Esta acción no se puede deshacer"
      onCerrar={cerrar}
      onGuardar={confirmar}
      guardando={eliminando}
      textoGuardar="Eliminar"
    >
      {error && <p role="alert" className="mensaje-error">{error}</p>}

      <p>{aviso}</p>

      <div className="campo-formulario">
        <label htmlFor="eliminar-confirmacion-admin">Tu contraseña</label>
        <input
          id="eliminar-confirmacion-admin"
          name="contrasena_administrador"
          type="password"
          autoComplete="current-password"
          placeholder="Escribe tu contraseña para confirmar"
          value={contrasena}
          onChange={(e) => {
            setContrasena(e.target.value);
            setError('');
          }}
          required
        />
        <small>Para eliminar debes confirmar con tu contraseña de administrador.</small>
      </div>
    </Modal>
  );
}

export default ModalEliminar;
