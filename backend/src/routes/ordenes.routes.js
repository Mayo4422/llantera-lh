const express = require('express');
const c = require('../controllers/ordenes.controller');
const { verificarToken, permitirRoles } = require('../middleware/auth.middleware');
const { manejar } = require('../utils/comun');

const router = express.Router();
router.use(verificarToken);

const recepcion = permitirRoles('Administrador', 'Recepción');
const taller = permitirRoles('Administrador', 'Mecánico');

router.get('/', manejar(c.listarOrdenes));
router.get('/:id', manejar(c.consultarOrden));
router.post('/', recepcion, manejar(c.crearOrden));
router.put('/:id', recepcion, manejar(c.actualizarOrden));
router.patch('/:id/mecanico', manejar(c.asignarMecanico));
router.patch('/:id/diagnostico', taller, manejar(c.registrarDiagnostico));
router.patch('/:id/estatus', manejar(c.cambiarEstatus));

module.exports = router;
