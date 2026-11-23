const express = require('express');
const { listarHistorial } = require('../controllers/ordenes.controller');
const { verificarToken } = require('../middleware/auth.middleware');
const { manejar } = require('../utils/comun');

const router = express.Router();
router.use(verificarToken);

router.get('/', manejar(listarHistorial));

module.exports = router;
