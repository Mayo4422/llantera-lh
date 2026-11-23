import { folio } from '../utils/formato';

function FormularioSolicitud({ datos, onChange, ordenes = [] }) {
  const actualizar = (event) => {
    const { name, value } = event.target;
    onChange({ ...datos, [name]: value });
  };

  return (
    <>
      <div className="campo-formulario">
        <label htmlFor="solicitud-orden">Orden de servicio</label>
        <select
          id="solicitud-orden"
          name="id_orden"
          value={datos.id_orden}
          onChange={actualizar}
          required
        >
          <option value="">Selecciona la orden</option>
          {ordenes.map((o) => (
            <option key={o.id_orden} value={o.id_orden}>
              {folio(o.id_orden)} — {o.marca} {o.modelo} {o.placas ? `(${o.placas})` : ''} — {o.estatus}
            </option>
          ))}
        </select>
        {ordenes.length === 0 && (
          <small className="ayuda">No tienes órdenes en servicio para solicitar piezas.</small>
        )}
      </div>

      <div className="formulario-columnas columnas-pieza">
        <div className="campo-formulario">
          <label htmlFor="solicitud-pieza">Pieza o material</label>
          <input
            id="solicitud-pieza"
            name="nombre_pieza"
            type="text"
            maxLength={100}
            placeholder="Ej. Balatas delanteras"
            value={datos.nombre_pieza}
            onChange={actualizar}
            required
          />
        </div>

        <div className="campo-formulario">
          <label htmlFor="solicitud-cantidad">Cantidad</label>
          <input
            id="solicitud-cantidad"
            name="cantidad"
            type="number"
            min={1}
            value={datos.cantidad}
            onChange={actualizar}
            required
          />
        </div>
      </div>

      <div className="campo-formulario">
        <label htmlFor="solicitud-nota">Nota (opcional)</label>
        <textarea
          id="solicitud-nota"
          name="nota"
          rows={2}
          maxLength={200}
          placeholder="Medida, marca preferida, urgencia..."
          value={datos.nota}
          onChange={actualizar}
        />
      </div>
    </>
  );
}

export default FormularioSolicitud;
