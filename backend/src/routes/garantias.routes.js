const express = require('express');
const { listarGarantias } = require('../controllers/garantias.controller');
const { verificarToken } = require('../middleware/auth.middleware');
const { manejar } = require('../utils/comun');

const router = express.Router();
router.use(verificarToken);

router.get('/', manejar(listarGarantias));

module.exports = router;
