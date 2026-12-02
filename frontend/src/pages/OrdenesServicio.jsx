import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ClipboardList,
  Wrench,
  CircleCheck,
  Clock,
  Search,
  Plus,
  Eye,
  Pencil,
  RefreshCw,
  Filter
} from 'lucide-react';

import Modal from '../components/Modal';
import DetalleOrden from '../components/DetalleOrden';
import FormularioOrden from './FormularioOrden';
import { ORDEN_INICIAL } from '../utils/formularios';
import { useAuth } from '../context/AuthContext';
import { useCatalogos } from '../hooks/useCatalogos';
import { Etiqueta, FilaVacia, Mensajes, Tarjeta } from '../components/Comunes';
import { ESTATUS, fecha, folio } from '../utils/formato';

function OrdenesServicio() {
  const { peticion, usuario } = useAuth();
  const { catalogos } = useCatalogos();
  const [parametros, setParametros] = useSearchParams();

  const esRecepcion = usuario?.rol === 'Recepción' || usuario?.rol === 'Administrador';

  const [ordenes, setOrdenes] = useState([]);
  const [vehiculos, setVehiculos] = useState([]);
  const [cargando, setCargando] = useState(true);
  const busquedaUrl = parametros.get('q');
  const [busqueda, setBusqueda] = useState(busquedaUrl || '');
  const [filtro, setFiltro] = useState(busquedaUrl ? 'todas' : 'abiertas');

  useEffect(() => {
    if (busquedaUrl) {
      setBusqueda(busquedaUrl);
      setFiltro('todas');
    }
  }, [busquedaUrl]);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');

  const [mostrarModal, setMostrarModal] = useState(false);
  const [editando, setEditando] = useState(null);
  const [formulario, setFormulario] = useState({ ...ORDEN_INICIAL });
  const [errorFormulario, setErrorFormulario] = useState('');
  const [guardando, setGuardando] = useState(false);

  const ordenAbierta = Number(parametros.get('orden')) || null;

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const datos = await peticion('/ordenes');
      setOrdenes(datos.ordenes);
      setError('');
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }, [peticion]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const estadisticas = useMemo(() => {
    const cuenta = (...ids) => ordenes.filter((o) => ids.includes(Number(o.id_estatus))).length;

    return {
      abiertas: cuenta(1, 2, 3, 4, 5),
      pendientes: cuenta(ESTATUS.RECIBIDO, ESTATUS.EN_DIAGNOSTICO),
      proceso: cuenta(ESTATUS.EN_PROCESO, ESTATUS.ESPERANDO_REFACCION),
      terminadas: cuenta(ESTATUS.TERMINADO, ESTATUS.ENTREGADO)
    };
  }, [ordenes]);

  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();

    return ordenes.filter((o) => {
      const estatus = Number(o.id_estatus);
      const coincideFiltro =
        filtro === 'todas' ||
        (filtro === 'abiertas' && estatus <= ESTATUS.TERMINADO) ||
        (filtro === 'mias' && Number(o.id_mecanico) === Number(usuario?.id_usuario)) ||
        String(estatus) === filtro;

      const coincideTexto = [folio(o.id_orden), o.cliente, o.placas, o.marca, o.modelo, o.categoria, o.mecanico]
        .some((campo) => String(campo || '').toLowerCase().includes(texto));

      return coincideFiltro && coincideTexto;
    });
  }, [ordenes, busqueda, filtro, usuario]);

  const abrirDetalle = (id) => setParametros(id ? { orden: String(id) } : {});

  const abrirNuevo = async () => {
    setEditando(null);
    setFormulario({ ...ORDEN_INICIAL });
    setErrorFormulario('');
    setMostrarModal(true);

    try {
      const datos = await peticion('/vehiculos?activos=1');
      setVehiculos(datos.vehiculos);
    } catch (err) {
      setErrorFormulario(err.message);
    }
  };

  const abrirEditar = (o) => {
    setEditando(o);
    setFormulario({
      ...ORDEN_INICIAL,
      id_categoria: String(o.id_categoria),
      kilometraje_ingreso: String(o.kilometraje_ingreso),
      problema_reportado: o.problema_reportado,
      observaciones: o.observaciones || '',
      requiere_diagnostico: Number(o.requiere_diagnostico) === 1
    });
    setErrorFormulario('');
    setMostrarModal(true);
  };

  const cerrarModal = useCallback(() => setMostrarModal(false), []);

  const guardar = async () => {
    const km = Number(formulario.kilometraje_ingreso);

    if (!editando && !formulario.id_vehiculo) return setErrorFormulario('Selecciona el vehículo.');
    if (!formulario.id_categoria) return setErrorFormulario('Selecciona el servicio.');
    if (formulario.kilometraje_ingreso === '' || !Number.isInteger(km) || km < 0) {
      return setErrorFormulario('Ingresa un kilometraje válido.');
    }
    if (formulario.problema_reportado.trim().length < 5) {
      return setErrorFormulario('Describe el problema reportado (mínimo 5 caracteres).');
    }

    const cuerpo = {
      id_categoria: Number(formulario.id_categoria),
      kilometraje_ingreso: km,
      problema_reportado: formulario.problema_reportado.trim(),
      observaciones: formulario.observaciones.trim(),
      requiere_diagnostico: formulario.requiere_diagnostico
    };

    setGuardando(true);

    try {
      const datos = editando
        ? await peticion(`/ordenes/${editando.id_orden}`, { method: 'PUT', body: cuerpo })
        : await peticion('/ordenes', {
          method: 'POST',
          body: {
            ...cuerpo,
            id_vehiculo: Number(formulario.id_vehiculo),
            id_mecanico: formulario.id_mecanico ? Number(formulario.id_mecanico) : null
          }
        });

      setMensaje(datos.mensaje);
      setMostrarModal(false);
      await cargar();
    } catch (err) {
      setErrorFormulario(err.message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="contenedor">
      <div className="encabezado-pagina">
        <div>
          <h1>Órdenes de servicio</h1>
          <p>
            {usuario?.rol === 'Mecánico'
              ? 'Tus órdenes asignadas y las que esperan mecánico'
              : 'Administración y seguimiento de trabajos'}
          </p>
        </div>

        {esRecepcion && (
          <button type="button" className="boton-nuevo" onClick={abrirNuevo}>
            <Plus size={18} />
            Nueva orden
          </button>
        )}
      </div>

      <div className="estadisticas">
        <Tarjeta titulo="Órdenes abiertas" valor={estadisticas.abiertas} icono={ClipboardList} />
        <Tarjeta titulo="Recibidas / diagnóstico" valor={estadisticas.pendientes} icono={Clock} />
        <Tarjeta titulo="En proceso" valor={estadisticas.proceso} icono={Wrench} />
        <Tarjeta titulo="Terminadas / entregadas" valor={estadisticas.terminadas} icono={CircleCheck} />
      </div>

      <Mensajes error={error} mensaje={mensaje} />

      <div className="tarjeta-tabla">
        <div className="tabla-encabezado">
          <div>
            <h3>Lista de órdenes</h3>
            <p>Selecciona una orden para ver su detalle, cambiar su estatus o pedir piezas</p>
          </div>

          <button
            type="button"
            className="boton-icono"
            onClick={cargar}
            disabled={cargando}
            title="Actualizar lista"
            aria-label="Actualizar lista de órdenes"
          >
            <RefreshCw size={18} />
          </button>
        </div>

        <div className="tabla-filtros">
          <div className="filtro-busqueda">
            <Search size={18} />
            <input
              type="search"
              placeholder="Buscar por folio, cliente, placas o servicio..."
              aria-label="Buscar orden"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>

          <div className="filtro-rol">
            <Filter size={18} />
            <select aria-label="Filtrar por estatus" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
              <option value="abiertas">Abiertas (sin entregar)</option>
              {usuario?.rol === 'Mecánico' && <option value="mias">Asignadas a mí</option>}
              <option value="todas">Todas</option>
              {catalogos.estatus.map((e) => (
                <option key={e.id_estatus} value={e.id_estatus}>{e.nombre}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="tabla-responsive">
          <table className="tabla-datos">
            <thead>
              <tr>
                <th>Folio</th>
                <th>Cliente</th>
                <th>Vehículo</th>
                <th>Servicio</th>
                <th>Mecánico</th>
                <th>Llegada</th>
                <th>Estatus</th>
                <th>Acciones</th>
              </tr>
            </thead>

            <tbody>
              {cargando ? (
                <FilaVacia columnas={8} titulo="Cargando órdenes..." />
              ) : filtradas.length === 0 ? (
                <FilaVacia
                  columnas={8}
                  icono={ClipboardList}
                  titulo="No hay órdenes para mostrar"
                  texto={esRecepcion ? 'Registra una orden con “Nueva orden”.' : 'Cuando recepción registre órdenes aparecerán aquí.'}
                />
              ) : (
                filtradas.map((o) => (
                  <tr key={o.id_orden}>
                    <td><strong>{folio(o.id_orden)}</strong></td>
                    <td>{o.cliente}</td>
                    <td>{o.marca} {o.modelo}<br /><small>{o.placas || 'Sin placas'}</small></td>
                    <td>{o.categoria}</td>
                    <td>{o.mecanico || <em>Sin asignar</em>}</td>
                    <td>{fecha(o.fecha_llegada)}</td>
                    <td>
                      <Etiqueta texto={o.estatus} color={o.color_hex} />
                      {Number(o.solicitudes_pendientes) > 0 && (
                        <small className="aviso-piezas">{o.solicitudes_pendientes} pieza(s) pendiente(s)</small>
                      )}
                    </td>
                    <td>
                      <div className="acciones-tabla">
                        <button
                          type="button"
                          className="boton-icono"
                          title="Ver detalle"
                          aria-label={`Ver orden ${folio(o.id_orden)}`}
                          onClick={() => abrirDetalle(o.id_orden)}
                        >
                          <Eye size={16} />
                        </button>
                        {esRecepcion && Number(o.id_estatus) < ESTATUS.ENTREGADO && (
                          <button
                            type="button"
                            className="boton-icono"
                            title="Editar datos"
                            aria-label={`Editar orden ${folio(o.id_orden)}`}
                            onClick={() => abrirEditar(o)}
                          >
                            <Pencil size={16} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        abierto={mostrarModal}
        titulo={editando ? `Editar orden ${folio(editando.id_orden)}` : 'Nueva orden de servicio'}
        descripcion={editando ? `${editando.cliente} · ${editando.marca} ${editando.modelo}` : 'Registro del vehículo que llega al taller'}
        onCerrar={cerrarModal}
        onGuardar={guardar}
        guardando={guardando}
        textoGuardar={editando ? 'Actualizar' : 'Registrar orden'}
      >
        {errorFormulario && <p role="alert" className="mensaje-error">{errorFormulario}</p>}
        <FormularioOrden
          datos={formulario}
          onChange={(d) => {
            setFormulario(d);
            setErrorFormulario('');
          }}
          vehiculos={vehiculos}
          catalogos={catalogos}
          editando={Boolean(editando)}
        />
      </Modal>

      {ordenAbierta && (
        <DetalleOrden
          idOrden={ordenAbierta}
          onCerrar={() => abrirDetalle(null)}
          onCambio={cargar}
        />
      )}
    </div>
  );
}

export default OrdenesServicio;
