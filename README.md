# ArIA – Monitoramento Inteligente do Ar

> **A inteligência que sua cidade precisa para respirar melhor.**

Projeto de conclusão de curso (Técnico em Desenvolvimento de Sistemas) – **SENAI Camaçari**
Site: <https://ariamonitoramento.com.br>

---

## 1. O que é o ArIA?

O ArIA é um **site** que mostra, em linguagem simples, **como está a qualidade do ar em Camaçari/BA**. Ele reúne em um só lugar os dados que já são medidos por órgãos oficiais, calcula uma nota de qualidade do ar, avisa quando o ar está ruim e usa Inteligência Artificial para explicar o que isso significa para a saúde.

> **Importante:** o ArIA **não possui sensores próprios**. Ele não mede o ar: ele **busca, organiza, classifica e explica** dados públicos de quem já mede (CETREL e INEMA), além de dados de clima.

## 2. O problema que o ArIA resolve

Camaçari abriga um grande Polo Industrial. Os dados de qualidade do ar existem, mas costumam estar em **relatórios técnicos ou painéis estáticos**, difíceis de entender para quem não é da área. Resultado: a população e até os gestores demoram a perceber os picos de poluição e a tomar cuidados.

Dados que motivaram o projeto (fontes citadas na apresentação do projeto):

- Cerca de **60% das cidades brasileiras** não têm monitoramento contínuo (IQAir, 2023).
- A poluição do ar causa cerca de **7 milhões de mortes prematuras por ano** no mundo (OMS).

**Como o ArIA ajuda:**

| Antes | Com o ArIA |
|---|---|
| Relatórios técnicos e tabelas | Painel visual com mapa e cores |
| Sem aviso automático | Alertas quando o ar fica ruim |
| Linguagem técnica | IA que explica em palavras simples |
| Informação espalhada | Tudo em um só lugar, gratuito |

## 3. O que o ArIA acompanha

| Parâmetro | O que é | Unidade |
|---|---|---|
| **PM2.5** | Partículas muito finas no ar, capazes de chegar aos pulmões | µg/m³ |
| **PM10** | Partículas um pouco maiores (poeira, fuligem) | µg/m³ |
| **CO** | Monóxido de carbono, gás vindo de combustão (veículos, indústrias) | mg/m³ |
| **Temperatura** | Calor do ambiente | °C |
| **Umidade** | Quantidade de vapor de água no ar | % |
| **IQA** | Índice de Qualidade do Ar: uma nota única que resume a situação | 0 a 200+ |

> O ArIA **não** monitora CO₂.

### Como ler o IQA (escala baseada na Resolução CONAMA nº 491/2018)

| IQA | Classificação | Situação | O que significa para a saúde |
|---|---|---|---|
| 0 – 40 | 🟢 **Boa** | Aceitável | Ar limpo. Sem riscos para a população. |
| 41 – 80 | 🟡 **Moderada** | Aceitável | Pessoas muito sensíveis (crianças, idosos, asmáticos) podem sentir leve desconforto. |
| 81 – 120 | 🟠 **Ruim** | Nociva | Pode causar tosse, ardência nos olhos e piora de problemas respiratórios. Sensíveis devem reduzir esforço ao ar livre. |
| 121 – 200 | 🔴 **Muito ruim** | Nociva | Efeitos de saúde mais sérios, mesmo em pessoas saudáveis. Evite atividade física ao ar livre. |
| 201 ou mais | 🟣 **Péssima** | Nociva (crítica) | Risco elevado para toda a população. Evite sair e siga orientações das autoridades. |

O IQA é calculado a partir de **PM2.5, PM10 e CO**. O valor final é o **pior** entre eles: se um poluente está ruim, o ar é considerado ruim.

## 4. Como funciona, passo a passo

1. **Coleta.** Em intervalos regulares, o sistema consulta automaticamente as fontes oficiais (CETREL, INEMA) e um serviço de clima.
2. **Conferência.** Os dados são validados (valores absurdos ou repetidos são descartados). Se uma fonte falhar, o sistema registra o problema e mantém os últimos valores.
3. **Cálculo.** O ArIA calcula o IQA e a classificação (Boa, Moderada, etc.).
4. **Armazenamento.** Tudo é guardado em um banco de dados (MySQL), formando o histórico.
5. **Alerta.** Se o IQA passa de 40 (nível **Moderada**), o painel mostra um alerta de atenção; a partir de 81 (**Ruim**) o ar é considerado **nocivo**. Em nível **crítico (acima de 200)**, também é enviado **e-mail** de aviso. Há um intervalo mínimo de 60 minutos para não repetir avisos iguais; se o ar piora, o alerta é "escalonado" para o nível maior; e quando o IQA volta a **40 ou menos**, o alerta é encerrado automaticamente.
6. **Visualização.** O painel (dashboard) mostra os valores atuais, gráficos das últimas 24 horas e da semana, e um mapa com as estações.
7. **Explicação por IA.** O assistente (Google Gemini) traduz os números em recomendações simples de saúde e responde perguntas sobre a qualidade do ar.

## 5. Quem pode fazer o quê (perfis de acesso)

| Perfil | Precisa de login? | O que pode fazer |
|---|---|---|
| **Visitante** | Não | Ver o painel, o mapa, os alertas ativos e a explicação das faixas de qualidade. |
| **Usuário** | Sim | Tudo do visitante, mais histórico, conversa com o assistente de IA, análise por IA e envio de mensagem de contato. |
| **Gestor** | Sim (com código de autorização) | Tudo do usuário, mais histórico externo e tendências. |
| **Administrador** | Sim (com código de autorização) | Tudo do gestor, mais gerenciar usuários, estações e fontes de dados, resolver alertas, configurar o sistema e consultar registros (logs). |

## 6. Segurança

- **Senhas protegidas:** nunca são guardadas como texto; usamos criptografia de via única (*bcrypt*).
- **Login em duas etapas (2FA):** depois de e-mail e senha, o sistema envia um **código de 6 dígitos por e-mail**. O código expira em poucos minutos, é bloqueado após 3 tentativas erradas e um novo código invalida o anterior.
- **Sessão segura:** após o código, o sistema libera um token (JWT) com validade limitada.
- **Proteção contra abuso:** limite de tentativas nas rotas de login, cadastro, código e contato.
- **Cabeçalhos de segurança** (Helmet e Content-Security-Policy, sem scripts inline) e **páginas restritas** (admin, filtros avançados, IA) que verificam o login antes de abrir.
- **Segredos fora do código:** chaves e senhas ficam em variáveis de ambiente (arquivo `.env`, que nunca é enviado ao repositório).

## 7. O papel da Inteligência Artificial

O **Google Gemini** não decide nada sobre o ar: ele **explica**. Recebe as médias recentes (PM2.5, PM10, CO, temperatura, umidade, IQA) e responde em linguagem acessível, com orientações de saúde. Ele só responde sobre meio ambiente e saúde, e se um modelo falhar, o sistema tenta outro automaticamente.

## 8. Tecnologias

- **Frontend:** HTML5, CSS3 e JavaScript modular; mapas com Leaflet; gráficos com Chart.js.
- **Backend:** Node.js + Express, MySQL (`mysql2`), JWT, bcrypt, Nodemailer, `node-cron`.
- **Qualidade:** testes automatizados com Jest; documentação da API com Swagger.

## 9. Como instalar e executar

### Requisitos

- Node.js 18 ou superior
- MySQL 8 (ou MariaDB)
- Conta Google AI (chave Gemini) e uma conta de e-mail com senha de aplicativo (SMTP)

### Execução local

```bash
# 1. Baixar o projeto
git clone <URL_DO_REPOSITORIO>
cd aria-monitoramento/backend

# 2. Instalar dependências
npm install

# 3. Criar o banco de dados e as configurações iniciais
npm run db:setup          # executa database/schema.sql e database/dados_iniciais.sql

# 3.1 Criar o primeiro administrador (a senha é informada só na hora)
ADMIN_NOME="Seu Nome" ADMIN_EMAIL=voce@dominio.com ADMIN_CELULAR=71999999999 ADMIN_SENHA='senha-forte-aqui' npm run db:admin

# 4. Configurar variáveis de ambiente
cp .env.example .env
# edite o .env com seus valores (veja a tabela abaixo)

# 5. Iniciar
npm start
```

Acesse `http://localhost:3001`. Para conferir se tudo está conectado (banco, e-mail, Gemini e dados ambientais): `npm run verify`.

### Variáveis de ambiente (`backend/.env`)

| Variável | Para que serve |
|---|---|
| `PORT` | Porta do servidor (padrão 3001) |
| `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` | Conexão com o MySQL |
| `JWT_SECRET` | Segredo do login. **Obrigatório**: o sistema não inicia sem ele |
| `CODIGO_AUTORIZACAO_GESTOR` | Código exigido para criar contas de gestor/admin |
| `GEMINI_API_KEY` | Chave da IA |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS` | Envio de e-mail (código de login e alerta crítico) |
| `CETREL_API_URL`, `INEMA_API_URL` | Endereços dos dados ambientais |
| `CLIMATE_API_KEY` | Chave do serviço de clima |
| `API_PUBLIC_URL` | URL pública (ex.: `https://ariamonitoramento.com.br`) |

### Testes

```bash
cd backend
npm test
```

### Produção

Veja o passo a passo em [`DEPLOY.md`](DEPLOY.md) (domínio, HTTPS, proxy reverso e variáveis).

## 10. Estrutura do projeto

```
aria-monitoramento/
├── backend/            API Node.js/Express, serviços, testes (Jest) e scripts de banco
│   ├── src/            controllers, routes, services, middleware, config, tests
│   └── database/       schema.sql, dados_iniciais.sql, criar_admin.js, migração
├── frontend/           Páginas HTML, js/ e css/ por página, assets/
├── e2e/                Testes de ponta a ponta (Cypress)
├── deploy/             Exemplos de Nginx e PM2 para produção
└── DEPLOY.md           Passo a passo para publicar em ariamonitoramento.com.br
```

## 11. Documentação acadêmica e modelagem

Material completo do trabalho:

- [📄 Acessar Documento Completo do TCC (PDF)](https://drive.google.com/drive/folders/1SBbO_d3LdcarD0x8R-7hMjexNDAGH5HK)
- [📐 Acessar Diagramas UML do Sistema](https://drive.google.com/drive/folders/1SBbO_d3LdcarD0x8R-7hMjexNDAGH5HK)

Diagramas disponíveis: Casos de Uso, Classes, Objetos, Sequência, Estados (Alerta, Processamento, Estação e Leitura), Componentes, Implantação e Modelo Entidade-Relacionamento.

## 12. Equipe

Desenvolvido por estudantes do curso Técnico em Desenvolvimento de Sistemas do **SENAI Camaçari**:

- **Camila Paranhos**
- **Juliana Viana**
- **Maria Zaine**
- **Sam Rodrigues**

## 13. Contato

- E-mail: ariamonitoramentointeligente@gmail.com
- Instagram: [@ariacamacari](https://instagram.com/ariacamacari)
- Site: <https://ariamonitoramento.com.br>
