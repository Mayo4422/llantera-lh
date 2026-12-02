import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ClipboardList,
  Wrench,
  CircleCheck,
  CarFront,
  Package,
  Bell,
  ArrowRight,
  Wallet,
  Clock
} from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import { Etiqueta, Mensajes, Tarjeta } from '../components/Comunes';
import { dinero, fecha, folio } from '../utils/formato';

const accesos = [
  {
    titulo: 'Órdenes de servicio',
    descripcion: 'Consultar los trabajos del taller',
    ruta: '/ordenes',
    icono: ClipboardList
  },
  {
    titulo: 'Solicitudes de piezas',
    descripcion: 'Consultar materiales solicitados',
    ruta: '/solicitudes',
    icono: Package
  },
  {
    titulo: 'Control de entregas',
    descripcion: 'Cobrar y entregar vehículos terminados',
    ruta: '/entregas',
    icono: CarFront,
    roles: ['Administrador', 'Recepción']
  },
  {
    titulo: 'Notificaciones',
    descripcion: 'Consultar los avisos operativos',
    ruta: '/notificaciones',
    icono: Bell
  }
];

function PanelPrincipal() {
  const { peticion, usuario } = useAuth();
  const [resumen, setResumen] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    peticion('/panel/resumen')
      .then(setResumen)
      .catch((err) => setError(err.message));
  }, [peticion]);

  const o = resumen?.ordenes || {};
  const esRecepcion = usuario?.rol !== 'Mecánico';

  return (
    <div className="contenedor">
      <div className="encabezado-pagina">
        <div>
          <h1>Hola, {usuario?.nombre_completo?.split(' ')[0]}</h1>
          <p>Resumen operativo de Llantas y Servicios La Huerta</p>
        </div>
      </div>

      <Mensajes error={error} />

      <div className="estadisticas">
        <Tarjeta titulo="Recibidas / en diagnóstico" valor={o.recibidas ?? '—'} icono={Clock} />
        <Tarjeta titulo="En proceso" valor={o.en_proceso ?? '—'} icono={Wrench} />
        <Tarjeta titulo="Terminadas sin entregar" valor={o.terminadas ?? '—'} icono={CircleCheck} />
        <Tarjeta titulo="Vehículos entregados" valor={o.entregadas ?? '—'} icono={CarFront} />
      </div>

      <div className="estadisticas">
        <Tarjeta titulo="Piezas por atender" valor={resumen?.piezas_pendientes ?? '—'} icono={Package} />
        <Tarjeta titulo="Esperando refacción" valor={o.esperando_refaccion ?? '—'} icono={Clock} />
        {esRecepcion && <Tarjeta titulo="Órdenes por cobrar" valor={resumen?.por_cobrar ?? '—'} icono={Wallet} />}
        {esRecepcion && (
          <Tarjeta
            titulo={`Cobrado hoy (${resumen?.cobros_hoy ?? 0})`}
            valor={resumen ? dinero(resumen.ingreso_hoy) : '—'}
            icono={Wallet}
          />
        )}
      </div>

      <div className="tarjeta-tabla">
        <div className="tabla-encabezado">
          <div>
            <h3>Accesos rápidos</h3>
            <p>Secciones principales del sistema</p>
          </div>
        </div>

        <div className="panel-accesos">
          {accesos
            .filter((a) => !a.roles || a.roles.includes(usuario?.rol))
            .map(({ titulo, descripcion, ruta, icono: Icono }) => (
              <Link className="panel-acceso" to={ruta} key={ruta}>
                <div className="panel-acceso-icono">
                  <Icono size={23} />
                </div>
                <div className="panel-acceso-texto">
                  <strong>{titulo}</strong>
                  <p>{descripcion}</p>
                </div>
                <ArrowRight size={18} />
              </Link>
            ))}
        </div>
      </div>

      <div className="tarjeta-tabla panel-actividad">
        <div className="tabla-encabezado">
          <div>
            <h3>Actividad reciente</h3>
            <p>Últimos movimientos de las órdenes de servicio</p>
          </div>
          <Link to="/historial" className="boton-texto">Ver historial</Link>
        </div>

        {!resumen || resumen.actividad.length === 0 ? (
          <div className="tabla-sin-datos">
            <ClipboardList size={38} />
            <h4>{resumen ? 'No hay actividad registrada' : 'Cargando...'}</h4>
            <p>Los movimientos aparecerán cuando se registren órdenes.</p>
          </div>
        ) : (
          <ol className="linea-tiempo">
            {resumen.actividad.map((h) => (
              <li key={h.id_historial} style={{ '--color': h.color_hex }}>
                <div>
                  <Link to={`/ordenes?orden=${h.id_orden}`}><strong>{folio(h.id_orden)}</strong></Link>
                  <Etiqueta texto={h.estatus} color={h.color_hex} />
                  <small>{h.cliente} · {h.placas || 'Sin placas'} · {fecha(h.fecha_hora)} · {h.usuario}</small>
                </div>
                {h.comentario && <p>{h.comentario}</p>}
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}

export default PanelPrincipal;
