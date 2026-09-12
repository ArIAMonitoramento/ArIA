# ArIA – Monitoramento Inteligente do Ar 🌿

**Plataforma de monitoramento da qualidade do ar com IA e GPS para Camaçari/BA.**

Desenvolvido por: Camila, Juliana, Maria, Sam, Simeon — SENAI Camaçari

---

## 📁 Estrutura do Projeto

```
aria-project/
├── frontend/           → Interface web (HTML, CSS, JavaScript)
│   ├── index.html      → Página de Login
│   ├── cadastro.html   → Cadastro de usuários
│   ├── dashboard.html  → Painel principal
│   ├── mapa.html       → Mapa interativo de Camaçari
│   ├── historico.html  → Histórico e gráficos
│   ├── sobre.html      → Sobre o projeto
│   ├── contato.html    → Formulário de contato
│   ├── admin.html      → Painel administrativo
│   ├── css/            → Estilos globais e por página
│   ├── js/             → Scripts JavaScript
│   └── assets/         → Logos, ícones e imagens
│
├── backend/            → Servidor Node.js + Java (POO)
│   ├── src/
│   │   ├── controllers/ → Lógica das rotas
│   │   ├── models/      → Modelos do banco de dados
│   │   ├── routes/      → Definição das rotas
│   │   ├── middleware/  → Autenticação, logs
│   │   ├── services/    → Integração IA (Gemini Flash), GPS
│   │   └── config/      → Configurações gerais
│   └── database/
│       ├── migrations/  → Estrutura das tabelas MySQL
│       ├── seeds/       → Dados iniciais
│       └── historico/   → Dados históricos (INEMA, Cetrel, SEDUR)
│
├── arduino/            → Firmware dos sensores IoT (C++)
│   └── sensores/
│
└── docs/               → Diagramas e documentação
```
## 🛠️ Tecnologias
- **Frontend**: HTML5, CSS3, JavaScript
- **Backend**: Node.js (API REST) + Java (POO/Lógica de negócio)
- **Banco de Dados**: MySQL
- **IA**: Gemini Flash API
- **Mapa**: Leaflet.js + OpenStreetMap (Camaçari/BA)

## 🚀 Como executar
1. Configure o banco: `mysql -u root -p < backend/database/migrations/schema.sql`
2. Instale dependências: `cd backend && npm install`
3. Configure `.env` com suas chaves
4. Inicie o servidor: `npm start`
5. Abra `frontend/index.html` no navegador

## 📧 Contato
ariamonitoramentointeligente@gmail.com  
Instagram: [@ariacamacari](https://instagram.com/ariacamacari)
