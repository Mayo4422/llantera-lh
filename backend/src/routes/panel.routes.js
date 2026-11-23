const express = require('express');
const { resumen } = require('../controllers/panel.controller');
const { verificarToken } = require('../middleware/auth.middleware');
const { manejar } = require('../utils/comun');

const router = express.Router();
router.use(verificarToken);

router.get('/resumen', manejar(resumen));

module.exports = router;
