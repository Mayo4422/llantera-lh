const express = require('express');
const c = require('../controllers/notificaciones.controller');
const { verificarToken } = require('../middleware/auth.middleware');
const { manejar } = require('../utils/comun');

const router = express.Router();
router.use(verificarToken);

router.get('/', manejar(c.listarNotificaciones));
router.get('/no-leidas', manejar(c.contarNoLeidas));
router.patch('/leer-todas', manejar(c.marcarTodas));
router.patch('/:id/leer', manejar(c.marcarLeida));

module.exports = router;
