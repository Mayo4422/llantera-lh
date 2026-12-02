import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Package,
  Clock,
  ShieldQuestion,
  PackageCheck,
  Search,
  Plus,
  RefreshCw,
  Filter
} from 'lucide-react';

import Modal from '../components/Modal';
import FormularioSolicitud from './FormularioSolicitud';
import { SOLICITUD_INICIAL } from '../utils/formularios';
import { useAuth } from '../context/AuthContext';
import { useCatalogos } from '../hooks/useCatalogos';
import { EtiquetaSolicitud, FilaVacia, Mensajes, Tarjeta } from '../components/Comunes';
import { ESTADO_SOLICITUD, ESTATUS, fecha, folio } from '../utils/formato';

function SolicitudesPiezas() {
  const { peticion, usuario } = useAuth();
  const { catalogos } = useCatalogos();

  const rol = usuario?.rol;
  const esRecepcion = rol === 'Recepción' || rol === 'Administrador';
  const esTaller = rol === 'Mecánico' || rol === 'Administrador';

  const [solicitudes, setSolicitudes] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('pendientes');
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [ocupado, setOcupado] = useState(null);

  const [mostrarModal, setMostrarModal] = useState(false);
  const [ordenes, setOrdenes] = useState([]);
  const [formulario, setFormulario] = useState({ ...SOLICITUD_INICIAL });
  const [errorFormulario, setErrorFormulario] = useState('');
  const [guardando, setGuardando] = useState(false);

  const cargar = useCallback(async () => {
    setCargando(true);
    try {
      const datos = await peticion('/solicitudes');
      setSolicitudes(datos.solicitudes);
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

  const cuenta = (id) => solicitudes.filter((s) => Number(s.id_estado_solicitud) === id).length;

  const filtradas = useMemo(() => {
    const texto = busqueda.trim().toLowerCase();

    return solicitudes.filter((s) => {
      const estado = Number(s.id_estado_solicitud);
      const coincideFiltro =
        filtro === 'todas' ||
        (filtro === 'pendientes' && estado <= ESTADO_SOLICITUD.PENDIENTE_AUTORIZACION) ||
        String(estado) === filtro;

      const coincideTexto = [s.nombre_pieza, s.cliente, s.placas, s.solicita, folio(s.id_orden)]
        .some((campo) => String(campo || '').toLowerCase().includes(texto));

      return coincideFiltro && coincideTexto;
    });
  }, [solicitudes, busqueda, filtro]);

  const cambiarEstado = async (s, nuevo, confirmacion) => {
    if (confirmacion && !window.confirm(confirmacion)) return;

    setOcupado(s.id_solicitud);
    setError('');
    setMensaje('');

    try {
      const datos = await peticion(`/solicitudes/${s.id_solicitud}/estado`, {
        method: 'PATCH',
        body: { id_estado_solicitud: nuevo }
      });
      setMensaje(datos.mensaje);
      await cargar();
    } catch (err) {
      setError(err.message);
    } finally {
      setOcupado(null);
    }
  };

  const abrirNueva = async () => {
    setFormulario({ ...SOLICITUD_INICIAL });
    setErrorFormulario('');
    setMostrarModal(true);

    try {
      const datos = await peticion('/ordenes?abiertas=1');
      setOrdenes(datos.ordenes.filter((o) => Number(o.id_estatus) <= ESTATUS.ESPERANDO_REFACCION));
    } catch (err) {
      setErrorFormulario(err.message);
    }
  };

  const cerrarModal = useCallback(() => setMostrarModal(false), []);

  const guardar = async () => {
    const cantidad = Number(formulario.cantidad);

    if (!formulario.id_orden) return setErrorFormulario('Selecciona la orden.');
    if (formulario.nombre_pieza.trim().length < 2) return setErrorFormulario('Escribe el nombre de la pieza.');
    if (!Number.isInteger(cantidad) || cantidad < 1) return setErrorFormulario('La cantidad debe ser mayor que cero.');

    setGuardando(true);

    try {
      const datos = await peticion('/solicitudes', {
        method: 'POST',
        body: {
          id_orden: Number(formulario.id_orden),
          nombre_pieza: formulario.nombre_pieza.trim(),
          cantidad,
          nota: formulario.nota.trim()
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

  const acciones = (s) => {
    const estado = Number(s.id_estado_solicitud);
    const pieza = `${s.cantidad} × ${s.nombre_pieza}`;
    const deshabilitado = ocupado === s.id_solicitud;

    if (estado === ESTADO_SOLICITUD.SOLICITADA && esRecepcion) {
      return (
        <>
          <button type="button" className="boton-texto boton-exito" disabled={deshabilitado}
            onClick={() => cambiarEstado(s, ESTADO_SOLICITUD.ENTREGADA, `¿Confirmas que entregaste ${pieza} al mecánico?`)}>
            Entregar
          </button>
          <button type="button" className="boton-texto" disabled={deshabilitado}
            onClick={() => cambiarEstado(s, ESTADO_SOLICITUD.PENDIENTE_AUTORIZACION)}>
            Pedir autorización
          </button>
          <button type="button" className="boton-peligro" disabled={deshabilitado}
            onClick={() => cambiarEstado(s, ESTADO_SOLICITUD.NO_AUTORIZADA, `¿Rechazar la solicitud de ${pieza}?`)}>
            No autorizar
          </button>
        </>
      );
    }

    if (estado === ESTADO_SOLICITUD.PENDIENTE_AUTORIZACION) {
      if (rol !== 'Administrador') return <small className="ayuda">Esperando a administración</small>;

      return (
        <>
          <button type="button" className="boton-texto boton-exito" disabled={deshabilitado}
            onClick={() => cambiarEstado(s, ESTADO_SOLICITUD.ENTREGADA, `¿Autorizar y marcar como entregada ${pieza}?`)}>
            Autorizar y entregar
          </button>
          <button type="button" className="boton-peligro" disabled={deshabilitado}
            onClick={() => cambiarEstado(s, ESTADO_SOLICITUD.NO_AUTORIZADA, `¿Rechazar ${pieza}?`)}>
            Rechazar
          </button>
        </>
      );
    }

    return s.atiende ? <small>{s.atiende} · {fecha(s.fecha_atencion)}</small> : '—';
  };

  return (
    <div className="contenedor">
      <div className="encabezado-pagina">
        <div>
          <h1>Solicitudes de piezas</h1>
          <p>Comunicación entre taller y recepción para el suministro de materiales</p>
        </div>

        {esTaller && (
          <button type="button" className="boton-nuevo" onClick={abrirNueva}>
            <Plus size={18} />
            Nueva solicitud
          </button>
        )}
      </div>

      <div className="estadisticas">
        <Tarjeta titulo="Solicitadas" valor={cuenta(ESTADO_SOLICITUD.SOLICITADA)} icono={Clock} />
        <Tarjeta titulo="Pendientes de autorización" valor={cuenta(ESTADO_SOLICITUD.PENDIENTE_AUTORIZACION)} icono={ShieldQuestion} />
        <Tarjeta titulo="Entregadas" valor={cuenta(ESTADO_SOLICITUD.ENTREGADA)} icono={PackageCheck} />
        <Tarjeta titulo="Total" valor={solicitudes.length} icono={Package} />
      </div>

      <Mensajes error={error} mensaje={mensaje} />

      <div className="tarjeta-tabla">
        <div className="tabla-encabezado">
          <div>
            <h3>Registro de solicitudes</h3>
            <p>{esRecepcion ? 'Atiende las piezas que solicita el taller' : 'Seguimiento de tus solicitudes'}</p>
          </div>

          <button type="button" className="boton-icono" onClick={cargar} disabled={cargando}
            title="Actualizar lista" aria-label="Actualizar solicitudes">
            <RefreshCw size={18} />
          </button>
        </div>

        <div className="tabla-filtros">
          <div className="filtro-busqueda">
            <Search size={18} />
            <input
              type="search"
              placeholder="Buscar por pieza, folio, cliente o placas..."
              aria-label="Buscar solicitud"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>

          <div className="filtro-rol">
            <Filter size={18} />
            <select aria-label="Filtrar por estado" value={filtro} onChange={(e) => setFiltro(e.target.value)}>
              <option value="pendientes">Pendientes de atender</option>
              <option value="todas">Todas</option>
              {catalogos.estadosSolicitud.map((e) => (
                <option key={e.id_estado_solicitud} value={e.id_estado_solicitud}>{e.nombre}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="tabla-responsive">
          <table className="tabla-datos">
            <thead>
              <tr>
                <th>Orden</th>
                <th>Pieza</th>
                <th>Cant.</th>
                <th>Vehículo</th>
                <th>Solicitó</th>
                <th>Fecha</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {cargando ? (
                <FilaVacia columnas={8} titulo="Cargando solicitudes..." />
              ) : filtradas.length === 0 ? (
                <FilaVacia columnas={8} icono={Package} titulo="No hay solicitudes para mostrar" />
              ) : (
                filtradas.map((s) => (
                  <tr key={s.id_solicitud}>
                    <td><Link to={`/ordenes?orden=${s.id_orden}`}>{folio(s.id_orden)}</Link></td>
                    <td>
                      <strong>{s.nombre_pieza}</strong>
                      {s.nota && <><br /><small>{s.nota}</small></>}
                    </td>
                    <td>{s.cantidad}</td>
                    <td>{s.vehiculo}<br /><small>{s.placas || 'Sin placas'} · {s.cliente}</small></td>
                    <td>{s.solicita}</td>
                    <td>{fecha(s.fecha_solicitud)}</td>
                    <td><EtiquetaSolicitud id={s.id_estado_solicitud} texto={s.estado} /></td>
                    <td><div className="acciones-tabla">{acciones(s)}</div></td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <Modal
        abierto={mostrarModal}
        titulo="Nueva solicitud de pieza"
        descripcion="Recepción recibirá una notificación con tu solicitud"
        onCerrar={cerrarModal}
        onGuardar={guardar}
        guardando={guardando}
        textoGuardar="Enviar solicitud"
      >
        {errorFormulario && <p role="alert" className="mensaje-error">{errorFormulario}</p>}
        <FormularioSolicitud
          datos={formulario}
          onChange={(d) => {
            setFormulario(d);
            setErrorFormulario('');
          }}
          ordenes={ordenes}
        />
      </Modal>
    </div>
  );
}

export default SolicitudesPiezas;
