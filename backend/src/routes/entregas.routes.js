const express = require('express');
const c = require('../controllers/entregas.controller');
const { obtenerComprobante } = require('../controllers/garantias.controller');
const { verificarToken, permitirRoles } = require('../middleware/auth.middleware');
const { manejar } = require('../utils/comun');

const router = express.Router();
router.use(verificarToken);
router.use(permitirRoles('Administrador', 'Recepción'));

router.get('/', manejar(c.listarEntregas));
router.post('/:id/cobro', manejar(c.registrarCobro));
router.post('/:id/entrega', manejar(c.registrarEntrega));
router.get('/:id/comprobante', manejar(obtenerComprobante));

module.exports = router;
