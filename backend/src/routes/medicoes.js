// ============================================================
// ArIA – Rota: Medições
// ============================================================
const express = require('express');
const router  = express.Router();
const { autenticar }      = require('../middleware/auth');
const { listar, leituraAtual, registrar, historico24h } = require('../controllers/medicaoController');

router.get('/',           autenticar, listar);
router.get('/atual',      leituraAtual);
router.get('/historico24h', autenticar, historico24h);
router.post('/',          registrar); // chamado pelo serviço MQTT ou sensores

module.exports = router;
