// ============================================================
// ArIA – Rota: Medições
// ============================================================
const express = require('express');
const router  = express.Router();
const { autenticar } = require('../middleware/auth');
const {
  listar,
  leituraAtual,
  registrar,
  historico24h,
  historicoSemana,
  alertasRecentes
} = require('../controllers/medicaoController');

// Rotas de leitura analítica do Dashboard (acesso público para visitantes e autenticados)
router.get('/atual',        leituraAtual);
router.get('/historico24h', historico24h);
router.get('/semana',       historicoSemana);
router.get('/alertas',      alertasRecentes);

// Listagem completa paginada com filtros avançados (requer autenticação)
router.get('/',             autenticar, listar);

// Ingestão REST oficial de medições ambientais
router.post('/',            registrar);

module.exports = router;
