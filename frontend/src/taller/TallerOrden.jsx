import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  Hand,
  Search,
  Play,
  Clock,
  CircleCheck,
  RotateCcw,
  Package,
  Stethoscope,
  Minus,
  Plus,
  Send
} from 'lucide-react';

import { useAuth } from '../context/AuthContext';
import { EtiquetaSolicitud } from '../components/Comunes';
import { ESTATUS, TRANSICIONES, folio, vehiculoTexto } from '../utils/formato';

const ESTATUS_CON_PIEZAS = [
  ESTATUS.RECIBIDO,
  ESTATUS.EN_DIAGNOSTICO,
  ESTATUS.EN_PROCESO,
  ESTATUS.ESPERANDO_REFACCION
];

function botonEstatus(destino, actual) {
  if (destino === ESTATUS.EN_DIAGNOSTICO) {
    return { texto: 'Revisar el vehículo', icono: Search, clase: 'azul' };
  }
  if (destino === ESTATUS.EN_PROCESO && actual === ESTATUS.ESPERANDO_REFACCION) {
    return { texto: 'Ya tengo la pieza, continuar', icono: Play, clase: 'azul' };
  }
  if (destino === ESTATUS.EN_PROCESO && actual === ESTATUS.TERMINADO) {
    return { texto: 'Reabrir el trabajo', icono: RotateCcw, clase: 'gris', confirmar: '¿Seguro que quieres reabrir este trabajo?' };
  }
  if (destino === ESTATUS.EN_PROCESO) {
    return { texto: 'Empezar el trabajo', icono: Play, clase: 'azul' };
  }
  if (destino === ESTATUS.ESPERANDO_REFACCION) {
    return { texto: 'Estoy esperando una pieza', icono: Clock, clase: 'naranja' };
  }
  if (destino === ESTATUS.TERMINADO) {
    return { texto: 'Trabajo terminado', icono: CircleCheck, clase: 'verde', confirmar: '¿Terminaste el trabajo? Se avisará a recepción para entregar el vehículo.' };
  }
  return null;
}

function TallerOrden({ idOrden, onRegresar }) {
  const { peticion, usuario } = useAuth();

  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [mensaje, setMensaje] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const [verDiagnostico, setVerDiagnostico] = useState(false);
  const [diagnostico, setDiagnostico] = useState('');
  const [verPieza, setVerPieza] = useState(false);
  const [pieza, setPieza] = useState('');
  const [cantidad, setCantidad] = useState(1);
  const [nota, setNota] = useState('');

  const cargar = useCallback(async () => {
    try {
      const respuesta = await peticion(`/ordenes/${idOrden}`);
      setDatos(respuesta);
      setDiagnostico(respuesta.orden.diagnostico || '');
    } catch (err) {
      setError(err.message);
    }
  }, [peticion, idOrden]);

  useEffect(() => {
    cargar();
    window.addEventListener('notificacion-recibida', cargar);
    return () => window.removeEventListener('notificacion-recibida', cargar);
  }, [cargar]);

  const ejecutar = async (ruta, opciones, textoExito) => {
    setOcupado(true);
    setError('');
    setMensaje('');

    try {
      await peticion(ruta, opciones);
      setMensaje(textoExito);
      await cargar();
      return true;
    } catch (err) {
      setError(err.message);
      return false;
    } finally {
      setOcupado(false);
    }
  };

  const tomar = () =>
    ejecutar(`/ordenes/${idOrden}/mecanico`, { method: 'PATCH', body: {} }, 'Listo, este trabajo ya es tuyo.');

  const cambiarEstatus = (destino, boton) => {
    if (boton.confirmar && !window.confirm(boton.confirmar)) return;

    ejecutar(
      `/ordenes/${idOrden}/estatus`,
      { method: 'PATCH', body: { id_estatus: destino } },
      `Listo: ${boton.texto.toLowerCase()}.`
    );
  };

  const guardarDiagnostico = async () => {
    if (diagnostico.trim().length < 5) {
      setError('Escribe un poco más en el diagnóstico.');
      return;
    }

    const listo = await ejecutar(
      `/ordenes/${idOrden}/diagnostico`,
      { method: 'PATCH', body: { diagnostico: diagnostico.trim() } },
      'Diagnóstico guardado. Recepción ya fue avisada.'
    );

    if (listo) setVerDiagnostico(false);
  };

  const pedirPieza = async () => {
    if (pieza.trim().length < 2) {
      setError('Escribe qué pieza necesitas.');
      return;
    }

    const listo = await ejecutar(
      '/solicitudes',
      {
        method: 'POST',
        body: { id_orden: idOrden, nombre_pieza: pieza.trim(), cantidad, nota: nota.trim() }
      },
      'Pieza pedida. Recepción ya fue avisada.'
    );

    if (listo) {
      setPieza('');
      setCantidad(1);
      setNota('');
      setVerPieza(false);
    }
  };

  const orden = datos?.orden;

  if (!orden) {
    return (
      <div>
        <button type="button" className="taller-boton-volver" onClick={onRegresar}>
          <ArrowLeft size={24} /> Volver a mis trabajos
        </button>
        {error ? <p role="alert" className="taller-error">{error}</p> : <p className="taller-vacio">Cargando...</p>}
      </div>
    );
  }

  const actual = Number(orden.id_estatus);
  const esMia = Number(orden.id_mecanico) === Number(usuario?.id_usuario);
  const libre = !orden.id_mecanico;
  const botones = (TRANSICIONES[actual] || [])
    .map((destino) => ({ destino, boton: botonEstatus(destino, actual) }))
    .filter((b) => b.boton);
  const puedePedir = esMia && ESTATUS_CON_PIEZAS.includes(actual);
  const puedeDiagnosticar = esMia && actual !== ESTATUS.TERMINADO;

  return (
    <div className="taller-orden">
      <button type="button" className="taller-boton-volver" onClick={onRegresar}>
        <ArrowLeft size={24} /> Volver a mis trabajos
      </button>

      <section className="taller-ficha" style={{ '--color': orden.color_hex }}>
        <span className="taller-tarjeta-estatus">{orden.estatus}</span>
        <h1>{vehiculoTexto(orden)}</h1>
        <p className="taller-ficha-placas">{orden.placas || 'Sin placas'} · {orden.color} · {Number(orden.kilometraje_ingreso).toLocaleString('es-MX')} km</p>
        <dl>
          <div><dt>Servicio</dt><dd>{orden.categoria}</dd></div>
          <div><dt>Cliente</dt><dd>{orden.cliente}</dd></div>
          <div className="ancho"><dt>Qué dice el cliente</dt><dd>{orden.problema_reportado}</dd></div>
          {orden.observaciones && <div className="ancho"><dt>Observaciones de recepción</dt><dd>{orden.observaciones}</dd></div>}
          {orden.diagnostico && <div className="ancho"><dt>Diagnóstico</dt><dd>{orden.diagnostico}</dd></div>}
        </dl>
        <small>{folio(orden.id_orden)}</small>
      </section>

      {error && <p role="alert" className="taller-error">{error}</p>}
      {mensaje && <p role="status" className="taller-exito">{mensaje}</p>}

      {libre && (
        <button type="button" className="taller-boton-grande azul" disabled={ocupado} onClick={tomar}>
          <Hand size={30} />
          Tomar este trabajo
        </button>
      )}

      {esMia && botones.length > 0 && (
        <section className="taller-acciones">
          <h2>¿Qué sigue?</h2>
          <div className="taller-botones">
            {botones.map(({ destino, boton }) => {
              const Icono = boton.icono;
              return (
                <button
                  key={destino}
                  type="button"
                  className={`taller-boton-grande ${boton.clase}`}
                  disabled={ocupado}
                  onClick={() => cambiarEstatus(destino, boton)}
                >
                  <Icono size={30} />
                  {boton.texto}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {esMia && actual === ESTATUS.TERMINADO && (
        <p className="taller-exito">Este trabajo está terminado. Recepción se encarga del cobro y la entrega.</p>
      )}

      {(puedePedir || puedeDiagnosticar) && (
        <section className="taller-acciones">
          <div className="taller-botones">
            {puedePedir && (
              <button type="button" className="taller-boton-grande blanco" onClick={() => setVerPieza(!verPieza)}>
                <Package size={30} />
                Pedir una pieza
              </button>
            )}
            {puedeDiagnosticar && (
              <button type="button" className="taller-boton-grande blanco" onClick={() => setVerDiagnostico(!verDiagnostico)}>
                <Stethoscope size={30} />
                {orden.diagnostico ? 'Cambiar diagnóstico' : 'Escribir diagnóstico'}
              </button>
            )}
          </div>
        </section>
      )}

      {verPieza && (
        <section className="taller-formulario">
          <h2>Pedir una pieza a recepción</h2>
          <label htmlFor="taller-pieza">¿Qué pieza necesitas?</label>
          <input
            id="taller-pieza"
            type="text"
            maxLength={100}
            placeholder="Ej. Balatas delanteras"
            value={pieza}
            onChange={(e) => setPieza(e.target.value)}
          />

          <label>¿Cuántas?</label>
          <div className="taller-cantidad">
            <button type="button" aria-label="Menos" onClick={() => setCantidad(Math.max(1, cantidad - 1))}>
              <Minus size={28} />
            </button>
            <span>{cantidad}</span>
            <button type="button" aria-label="Más" onClick={() => setCantidad(Math.min(99, cantidad + 1))}>
              <Plus size={28} />
            </button>
          </div>

          <label htmlFor="taller-nota">Nota (opcional)</label>
          <input
            id="taller-nota"
            type="text"
            maxLength={200}
            placeholder="Medida, marca..."
            value={nota}
            onChange={(e) => setNota(e.target.value)}
          />

          <button type="button" className="taller-boton-grande verde" disabled={ocupado} onClick={pedirPieza}>
            <Send size={28} />
            Enviar a recepción
          </button>
        </section>
      )}

      {verDiagnostico && (
        <section className="taller-formulario">
          <h2>Diagnóstico</h2>
          <label htmlFor="taller-diagnostico">¿Qué falla encontraste y qué hay que hacer?</label>
          <textarea
            id="taller-diagnostico"
            rows={4}
            maxLength={5000}
            value={diagnostico}
            onChange={(e) => setDiagnostico(e.target.value)}
          />
          <button type="button" className="taller-boton-grande verde" disabled={ocupado} onClick={guardarDiagnostico}>
            <Send size={28} />
            Guardar diagnóstico
          </button>
        </section>
      )}

      <section className="taller-piezas">
        <h2>Piezas pedidas</h2>
        {datos.solicitudes.length === 0 ? (
          <p className="taller-vacio">Todavía no se han pedido piezas.</p>
        ) : (
          <ul>
            {datos.solicitudes.map((s) => (
              <li key={s.id_solicitud}>
                <strong>{s.cantidad} × {s.nombre_pieza}</strong>
                <EtiquetaSolicitud id={s.id_estado_solicitud} texto={s.estado} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default TallerOrden;
