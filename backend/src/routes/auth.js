// ============================================================
// ArIA – Rotas de autenticação (JWT + 2FA OTP)
// ============================================================
const express = require('express');
const { body, validationResult } = require('express-validator');
const router = express.Router();
const { autenticar } = require('../middleware/auth');
const { limiteLogin, limiteCadastro, limiteOtp } = require('../middleware/rateLimit');
const ctrl = require('../controllers/authController');

function validar(req, res, next) {
  const erros = validationResult(req);
  if (!erros.isEmpty()) return res.status(400).json({ erro: erros.array()[0].msg });
  next();
}

/**
 * @openapi
 * /api/auth/canais:
 *   get:
 *     tags: [Auth]
 *     summary: Canais disponíveis para envio do código OTP
 *     responses:
 *       200:
 *         description: "{ canais: { email: true, whatsapp: false } }"
 */
router.get('/canais', ctrl.canais);

/**
 * @openapi
 * /api/auth/login:
 *   post:
 *     tags: [Auth]
 *     summary: Etapa 1 – valida e-mail/senha e envia o código OTP
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [email, senha]
 *             properties:
 *               email: { type: string }
 *               senha: { type: string }
 *               canal: { type: string, enum: [email, whatsapp], default: email }
 *     responses:
 *       200:
 *         description: Código enviado. Retorna `desafio` para a etapa 2.
 *       401:
 *         description: Credenciais inválidas
 *       429:
 *         description: Muitas tentativas
 */
router.post('/login', limiteLogin,
  body('email').isEmail().withMessage('E-mail inválido.'),
  body('senha').isString().notEmpty().withMessage('Senha obrigatória.'),
  body('canal').optional().isIn(['email', 'whatsapp']).withMessage('Canal inválido.'),
  validar, ctrl.login);

/**
 * @openapi
 * /api/auth/otp/validar:
 *   post:
 *     tags: [Auth]
 *     summary: Etapa 2 – valida o código OTP e devolve o JWT final
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [desafio, codigo_otp]
 *             properties:
 *               desafio: { type: string }
 *               codigo_otp: { type: string, example: "123456" }
 *     responses:
 *       200:
 *         description: Login concluído (token JWT)
 *       400:
 *         description: Código incorreto/expirado
 */
router.post('/otp/validar', limiteOtp,
  body('desafio').isString().notEmpty().withMessage('Sessão de verificação ausente.'),
  body('codigo_otp').matches(/^\d{6}$/).withMessage('O código deve ter 6 dígitos.'),
  validar, ctrl.validarOtpLogin);

/**
 * @openapi
 * /api/auth/otp/reenviar:
 *   post:
 *     tags: [Auth]
 *     summary: Reenvia o código OTP para um desafio válido
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [desafio]
 *             properties:
 *               desafio: { type: string }
 *     responses:
 *       200:
 *         description: Novo código enviado
 */
router.post('/otp/reenviar', limiteOtp,
  body('desafio').isString().notEmpty().withMessage('Sessão de verificação ausente.'),
  validar, ctrl.reenviarOtp);

/**
 * @openapi
 * /api/auth/cadastro:
 *   post:
 *     tags: [Auth]
 *     summary: Cria uma conta (login exige 2FA em seguida)
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [nome, email, celular, senha]
 *             properties:
 *               nome: { type: string }
 *               email: { type: string }
 *               celular: { type: string }
 *               senha: { type: string }
 *               perfil: { type: string, enum: [usuario, gestor, admin] }
 *               codigoAutorizacao: { type: string }
 *     responses:
 *       201:
 *         description: Conta criada
 *       409:
 *         description: E-mail ou celular já cadastrado
 */
router.post('/cadastro', limiteCadastro,
  body('nome').trim().isLength({ min: 2, max: 120 }).withMessage('Nome inválido.'),
  body('email').isEmail().withMessage('E-mail inválido.'),
  body('senha').isLength({ min: 6, max: 128 }).withMessage('A senha deve ter no mínimo 6 caracteres.'),
  validar, ctrl.cadastro);

/**
 * @openapi
 * /api/auth/me:
 *   get:
 *     tags: [Auth]
 *     summary: Dados do usuário autenticado (valida o token)
 *     security:
 *       - BearerAuth: []
 *     responses:
 *       200:
 *         description: Usuário autenticado
 *       401:
 *         description: Token ausente ou expirado
 */
router.get('/me', autenticar, ctrl.perfil);

module.exports = router;
