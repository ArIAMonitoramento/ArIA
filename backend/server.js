// ============================================================
// ArIA – Servidor Principal (Express)
// ============================================================
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const path = require('path');
const cron = require('node-cron');
const swaggerUi = require('swagger-ui-express');

const { validarConfiguracaoJWT } = require('./src/middleware/auth');

// Falha rápida: sem JWT_SECRET forte o servidor não sobe
validarConfiguracaoJWT();

const { testarConexao } = require('./src/config/database');
const swaggerSpec = require('./src/config/swagger');
const { iniciarAgendamento } = require('./src/services/apiService');
const { removerOTPsExpirados } = require('./src/services/otpService');

const rotasAuth = require('./src/routes/auth');
const rotasMedicoes = require('./src/routes/medicoes');
const rotasSensores = require('./src/routes/sensores');
const rotasIA = require('./src/routes/ia');
const rotasContato = require('./src/routes/contato');
const rotasHistorico = require('./src/routes/historico');
const rotasAdmin = require('./src/routes/admin');

const app = express();
const PORT = process.env.PORT || 3001;
const emProducao = process.env.NODE_ENV === 'production';

// Atrás de proxy reverso (Nginx): necessário para o rate limit ver o IP real
app.set('trust proxy', 1);

// ── Segurança: cabeçalhos + Content-Security-Policy ──────────
// Scripts e estilos ficam em arquivos dedicados (frontend/js e frontend/css),
// por isso 'unsafe-inline' NÃO é permitido em script-src.
app.use(
  helmet({
    contentSecurityPolicy: {
      useDefaults: false,
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", 'https://cdn.jsdelivr.net', 'https://unpkg.com'],
        // style-src permite atributos style="" existentes; scripts continuam bloqueados
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com', 'https://unpkg.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com', 'data:'],
        imgSrc: ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org', 'https://unpkg.com', 'https://cdn-icons-png.flaticon.com'],
        connectSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'self'"],
        ...(emProducao ? { upgradeInsecureRequests: [] } : {})
      }
    },
    crossOriginEmbedderPolicy: false
  })
);

// CORS
const origensPermitidas = (process.env.CORS_ORIGINS || 'http://localhost:3001').split(',').map((o) => o.trim());
app.use(cors({
  origin: origensPermitidas,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']
}));

app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));

if (!emProducao) app.use(morgan('dev'));

// Arquivos estáticos do frontend
app.use(express.static(path.join(__dirname, '../frontend')));

// ── Rotas da API ─────────────────────────────────────────────
app.use('/api/auth', rotasAuth);
app.use('/api/medicoes', rotasMedicoes);
app.use('/api/sensores', rotasSensores);
app.use('/api/ia', rotasIA);
app.use('/api/contato', rotasContato);
app.use('/api/historico', rotasHistorico);
app.use('/api/admin', rotasAdmin);

/**
 * @openapi
 * /api/health:
 *   get:
 *     tags:
 *       - Health
 *     summary: Verifica a saúde da API
 *     responses:
 *       200:
 *         description: API disponível
 */
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    sistema: 'ArIA – Monitoramento Inteligente do Ar',
    versao: '1.1.0',
    timestamp: new Date().toISOString()
  });
});

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.get('/swagger', (req, res) => res.redirect('/api-docs'));
app.get('/openapi.json', (req, res) => res.json(swaggerSpec));

// Rotas /api desconhecidas devolvem 404 em JSON (não o HTML do site)
app.use('/api', (req, res) => res.status(404).json({ erro: 'Rota não encontrada.' }));

// Fallback para o frontend
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// Tratamento global de erros
app.use((err, req, res, next) => { // eslint-disable-line no-unused-vars
  console.error('❌ Erro não tratado:', err.stack);
  res.status(500).json({
    erro: 'Erro interno do servidor',
    mensagem: process.env.NODE_ENV === 'development' ? err.message : 'Contate o suporte.'
  });
});

async function iniciarServidor() {
  await testarConexao();

  // Coleta periódica de CETREL / INEMA / clima
  iniciarAgendamento();
  // Limpeza horária de códigos OTP expirados
  cron.schedule('0 * * * *', () => { removerOTPsExpirados(); });

  app.listen(PORT, () => {
    console.log(`\n🌿 ArIA iniciado em http://localhost:${PORT}`);
    console.log(`📘 Swagger UI: /api-docs`);
    console.log(`🗄️  Banco: ${process.env.DB_NAME || 'aria_db'}\n`);
  });
}

if (require.main === module) {
  iniciarServidor().catch((e) => { console.error(e); process.exit(1); });
}

module.exports = app;
