// ============================================================
// ArIA – Servidor Principal (Express)
// Ponto de entrada da aplicação backend
// ============================================================

require('dotenv').config();
const express  = require('express');
const cors     = require('cors');
const helmet   = require('helmet');
const morgan   = require('morgan');
const path     = require('path');

const { testarConexao } = require('./src/config/database');
const mqttService       = require('./src/services/mqttService');

// Importação das rotas
const rotasAuth      = require('./src/routes/auth');
const rotasMedicoes  = require('./src/routes/medicoes');
const rotasSensores  = require('./src/routes/sensores');
const rotasIA        = require('./src/routes/ia');
const rotasContato   = require('./src/routes/contato');
const rotasHistorico = require('./src/routes/historico');
const rotasAdmin     = require('./src/routes/admin');

const app  = express();
const PORT = process.env.PORT || 3001;

// ============================================================
// MIDDLEWARES GLOBAIS
// ============================================================

// Bloqueia envio de Content-Security-Policy na resposta. O frontend usa <script> inline e
// atributos onclick/onsubmit; qualquer CSP restritiva (ex.: padrão do Helmet) quebra a UI.
// Deve rodar ANTES do Helmet para impedir que setHeader injete CSP mesmo com contentSecurityPolicy: false
// em versões/cache divergentes, ou política vinda de outro middleware.
app.use((req, res, next) => {
  const original = res.setHeader.bind(res);
  res.setHeader = function (name, value) {
    const n = typeof name === 'string' ? name.toLowerCase() : '';
    if (n === 'content-security-policy' || n === 'content-security-policy-report-only') {
      return;
    }
    return original(name, value);
  };
  if (typeof res.appendHeader === 'function') {
    const origAppend = res.appendHeader.bind(res);
    res.appendHeader = function (name, value) {
      const n = String(name).toLowerCase();
      if (n === 'content-security-policy' || n === 'content-security-policy-report-only') return;
      return origAppend(name, value);
    };
  }
  next();
});

app.use(
  helmet({
    contentSecurityPolicy: false
  })
);

// CORS – permite requisições do frontend
const origensPermitidas = (process.env.CORS_ORIGINS || 'http://localhost:5500').split(',');
app.use(cors({
  origin: origensPermitidas,
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS']
}));

// Parse de JSON e URL-encoded
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

// Log de requisições HTTP
if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

// Serve os arquivos estáticos do frontend
app.use(express.static(path.join(__dirname, '../frontend')));

// ============================================================
// ROTAS DA API
// ============================================================
app.use('/api/auth',      rotasAuth);
app.use('/api/medicoes',  rotasMedicoes);
app.use('/api/sensores',  rotasSensores);
app.use('/api/ia',        rotasIA);
app.use('/api/contato',   rotasContato);
app.use('/api/historico', rotasHistorico);
app.use('/api/admin',     rotasAdmin);

// Rota de verificação de saúde da API
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    sistema: 'ArIA – Monitoramento Inteligente do Ar',
    versao: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// SPA fallback – redireciona rotas desconhecidas para o index do frontend
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

// ============================================================
// TRATAMENTO DE ERROS GLOBAIS
// ============================================================
app.use((err, req, res, next) => {
  console.error('❌ Erro não tratado:', err.stack);
  res.status(500).json({
    erro: 'Erro interno do servidor',
    mensagem: process.env.NODE_ENV === 'development' ? err.message : 'Contate o suporte.'
  });
});

// ============================================================
// INICIALIZAÇÃO DO SERVIDOR
// ============================================================
async function iniciarServidor() {
  // Testa conexão com o banco
  await testarConexao();

  // Inicia MQTT apenas se explicitamente habilitado nas variáveis de ambiente (legado)
  if (process.env.ENABLE_MQTT === 'true') {
    mqttService.iniciar();
  } else {
    console.log('📡 Ingestão oficial via API REST ativa (MQTT desabilitado por padrão)');
  }

  // Inicia servidor HTTP
  app.listen(PORT, () => {
    console.log(`\n🌿 ArIA Backend iniciado!`);
    console.log(`📡 Servidor rodando em http://localhost:${PORT}`);
    console.log(`🗄️  Banco de dados: ${process.env.DB_NAME || 'aria_db'}`);
    console.log(`🤖 IA: Gemini Flash integrado\n`);
  });
}

iniciarServidor().catch(console.error);
