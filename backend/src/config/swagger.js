const path = require('path');
const swaggerJSDoc = require('swagger-jsdoc');

// URL relativa por padrão; em produção pode ser definida em API_PUBLIC_URL.
const servidor = process.env.API_PUBLIC_URL || '/';

const options = {
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'ArIA API',
      version: '1.1.0',
      description: 'Documentação da API do ArIA – Monitoramento Inteligente do Ar (dados públicos de CETREL, INEMA e clima).'
    },
    servers: [{ url: servidor, description: 'Servidor da aplicação' }],
    tags: [
      { name: 'Health', description: 'Verificação de saúde da API' },
      { name: 'Auth', description: 'Autenticação (JWT + 2FA OTP) e perfil' },
      { name: 'Medições', description: 'Leituras e histórico de medições' },
      { name: 'Sensores', description: 'Estações de monitoramento' },
      { name: 'IA', description: 'Análises com IA (Gemini)' },
      { name: 'Contato', description: 'Formulário de contato' },
      { name: 'Histórico', description: 'Consultas históricas' },
      { name: 'Admin', description: 'Recursos administrativos (somente admin)' }
    ],
    components: {
      securitySchemes: {
        BearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'Formato: Bearer <token>' }
      }
    }
  },
  apis: [
    path.resolve(__dirname, '../routes/*.js').replace(/\\/g, '/'),
    path.resolve(__dirname, '../../server.js').replace(/\\/g, '/')
  ]
};

module.exports = swaggerJSDoc(options);
