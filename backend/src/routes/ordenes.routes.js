const express = require('express');
const c = require('../controllers/ordenes.controller');
const { verificarToken, permitirRoles } = require('../middleware/auth.middleware');
const { manejar } = require('../utils/comun');

const router = express.Router();
router.use(verificarToken);

const caja = permitirRoles('Administrador', 'Cajero');
const taller = permitirRoles('Administrador', 'Mecánico');

router.get('/', manejar(c.listarOrdenes));
router.get('/:id', manejar(c.consultarOrden));
router.post('/', caja, manejar(c.crearOrden));
router.put('/:id', caja, manejar(c.actualizarOrden));
router.patch('/:id/mecanico', manejar(c.asignarMecanico));
router.patch('/:id/diagnostico', taller, manejar(c.registrarDiagnostico));
router.patch('/:id/estatus', manejar(c.cambiarEstatus));

module.exports = router;
