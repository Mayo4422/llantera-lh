function FormularioOrden({
  datos,
  onChange,
  vehiculos = [],
  catalogos,
  editando = false
}) {
  const actualizar = (event) => {
    const { name, value, type, checked } = event.target;
    onChange({ ...datos, [name]: type === 'checkbox' ? checked : value });
  };

  return (
    <>
      {!editando && (
        <div className="campo-formulario">
          <label htmlFor="orden-vehiculo">Vehículo</label>
          <select
            id="orden-vehiculo"
            name="id_vehiculo"
            value={datos.id_vehiculo}
            onChange={actualizar}
            required
          >
            <option value="">Selecciona un vehículo</option>
            {vehiculos.map((v) => (
              <option key={v.id_vehiculo} value={v.id_vehiculo}>
                {v.placas || 'Sin placas'} — {v.marca} {v.modelo} {v.anio} — {v.cliente}
              </option>
            ))}
          </select>
          {vehiculos.length === 0 && (
            <small className="ayuda">Primero registra el cliente y su vehículo.</small>
          )}
        </div>
      )}

      <div className="campo-formulario">
        <label htmlFor="orden-categoria">Servicio</label>
        <select
          id="orden-categoria"
          name="id_categoria"
          value={datos.id_categoria}
          onChange={actualizar}
          required
        >
          <option value="">Selecciona el servicio</option>
          {catalogos.categorias
            .filter((c) => Number(c.activa) === 1)
            .map((c) => (
              <option key={c.id_categoria} value={c.id_categoria}>
                {c.nombre} (garantía {c.garantia_dias} días)
              </option>
            ))}
        </select>
      </div>

      <div className="formulario-columnas">
        <div className="campo-formulario">
          <label htmlFor="orden-km">Kilometraje de ingreso</label>
          <input
            id="orden-km"
            name="kilometraje_ingreso"
            type="number"
            min={0}
            placeholder="45000"
            value={datos.kilometraje_ingreso}
            onChange={actualizar}
            required
          />
        </div>

        {!editando && (
          <div className="campo-formulario">
            <label htmlFor="orden-mecanico">Mecánico (opcional)</label>
            <select
              id="orden-mecanico"
              name="id_mecanico"
              value={datos.id_mecanico}
              onChange={actualizar}
            >
              <option value="">Sin asignar</option>
              {catalogos.mecanicos.map((m) => (
                <option key={m.id_usuario} value={m.id_usuario}>{m.nombre_completo}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="campo-formulario">
        <label htmlFor="orden-problema">Problema reportado por el cliente</label>
        <textarea
          id="orden-problema"
          name="problema_reportado"
          rows={3}
          maxLength={500}
          placeholder="Describe lo que reporta el cliente"
          value={datos.problema_reportado}
          onChange={actualizar}
          required
        />
      </div>

      <div className="campo-formulario">
        <label htmlFor="orden-observaciones">Observaciones (opcional)</label>
        <textarea
          id="orden-observaciones"
          name="observaciones"
          rows={2}
          maxLength={300}
          placeholder="Estado del vehículo al recibirlo, pertenencias, etc."
          value={datos.observaciones}
          onChange={actualizar}
        />
      </div>

      <label className="campo-casilla">
        <input
          type="checkbox"
          name="requiere_diagnostico"
          checked={datos.requiere_diagnostico}
          onChange={actualizar}
        />
        Requiere diagnóstico antes de trabajar
      </label>
    </>
  );
}

export default FormularioOrden;
