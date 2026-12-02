const express = require('express');
const c = require('../controllers/solicitudes.controller');
const { verificarToken, permitirRoles } = require('../middleware/auth.middleware');
const { manejar } = require('../utils/comun');

const router = express.Router();
router.use(verificarToken);

router.get('/', manejar(c.listarSolicitudes));
router.post('/', permitirRoles('Administrador', 'Mecánico'), manejar(c.crearSolicitud));
router.patch('/:id/estado', permitirRoles('Administrador', 'Recepción'), manejar(c.cambiarEstadoSolicitud));

module.exports = router;
