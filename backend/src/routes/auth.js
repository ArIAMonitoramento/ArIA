// ============================================================
// ArIA – Rotas de Autenticação
// ============================================================
const express = require('express');
const router  = express.Router();
const { login, cadastro, perfil } = require('../controllers/authController');
const { autenticar } = require('../middleware/auth');

router.post('/login',    login);
router.post('/cadastro', cadastro);
router.get('/me',        autenticar, perfil);

module.exports = router;
