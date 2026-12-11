-- ============================================================
-- ArIA – Schema do Banco de Dados MySQL
-- Sistema de Monitoramento Inteligente do Ar – Camaçari/BA
-- SENAI Camaçari – Equipe ArIA 2026 (Camila Paranhos, Juliana Viana, Maria Zaine, Sam Rodrigues)
-- Dados vindos de órgãos ambientais (CETREL/INEMA) e API de clima: sem sensores próprios, sem IoT, sem CO₂.
-- Instalação nova: execute este arquivo. Banco já existente: use migration_001_fontes_externas.sql.
-- ============================================================

-- Cria e seleciona o banco de dados
CREATE DATABASE IF NOT EXISTS aria_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE aria_db;

-- ============================================================
-- TABELA: usuarios
-- Armazena todos os usuários do sistema (visitante, usuário, gestor, admin)
-- ============================================================
CREATE TABLE IF NOT EXISTS usuarios (
  id             INT          AUTO_INCREMENT PRIMARY KEY,
  nome           VARCHAR(120) NOT NULL,
  email          VARCHAR(150) NOT NULL UNIQUE,
  celular        VARCHAR(20)  NOT NULL COMMENT 'Número de telefone para autenticação OTP',
  senha_hash     VARCHAR(255) NOT NULL,
  perfil         ENUM('usuario','gestor','admin') NOT NULL DEFAULT 'usuario',
  organizacao    VARCHAR(150) NULL COMMENT 'Obrigatório para gestor e admin',
  cargo          VARCHAR(100) NULL,
  ativo          TINYINT(1)   NOT NULL DEFAULT 1,
  ultimo_acesso  DATETIME     NULL,
  created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at     DATETIME     NULL ON UPDATE CURRENT_TIMESTAMP,

  INDEX idx_email    (email),
  INDEX idx_celular  (celular),
  INDEX idx_perfil   (perfil)
) COMMENT 'Usuários do sistema ArIA';

-- ============================================================
-- TABELA: otp_tokens
-- One-Time Passwords para autenticação segura via email ou WhatsApp
-- ============================================================
CREATE TABLE IF NOT EXISTS otp_tokens (
  id            INT          AUTO_INCREMENT PRIMARY KEY,
  usuario_id    INT          NOT NULL,
  codigo_otp    VARCHAR(6)   NOT NULL COMMENT 'Código de 6 dígitos gerado randomicamente',
  tipo          ENUM('email','whatsapp','sms') NOT NULL DEFAULT 'email',
  tentativas    INT          NOT NULL DEFAULT 0,
  max_tentativas INT         NOT NULL DEFAULT 3,
  usado         TINYINT(1)   NOT NULL DEFAULT 0,
  expira_em     DATETIME     NOT NULL,
  created_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  INDEX idx_usuario       (usuario_id),
  INDEX idx_codigo_otp    (codigo_otp),
  INDEX idx_expira_em     (expira_em)
) COMMENT 'Tokens OTP para autenticação de dois fatores';

-- ============================================================
-- TABELA: sensores
-- Estações de monitoramento das entidades (CETREL / INEMA), criadas pela coleta automática
-- ============================================================
CREATE TABLE IF NOT EXISTS sensores (
  id             INT           AUTO_INCREMENT PRIMARY KEY,
  nome           VARCHAR(100)  NOT NULL,
  localizacao    VARCHAR(200)  NOT NULL  COMMENT 'Descrição textual do local',
  latitude       DECIMAL(10,7) NOT NULL,
  longitude      DECIMAL(10,7) NOT NULL,
  ativo          TINYINT(1)    NOT NULL DEFAULT 1,
  fonte          VARCHAR(30)   NULL     COMMENT 'Entidade de origem (cetrel, inema)',
  codigo_externo VARCHAR(50)   NULL     COMMENT 'Código da estação na API da entidade',
  ultima_leitura DATETIME      NULL,
  created_at     DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,

  INDEX idx_ativo (ativo),
  UNIQUE KEY uk_estacao_fonte (fonte, codigo_externo)
) COMMENT 'Estações de monitoramento de Camaçari/BA (dados oficiais)';

-- ============================================================
-- TABELA: medicoes
-- Leituras replicadas das APIs oficiais (principal tabela de dados)
-- Coletadas periodicamente pelo apiService (node-cron)
-- ============================================================
CREATE TABLE IF NOT EXISTS medicoes (
  id          BIGINT        AUTO_INCREMENT PRIMARY KEY,
  sensor_id   INT           NOT NULL,
  pm25        FLOAT         NULL COMMENT 'PM2.5 em μg/m³',
  pm10        FLOAT         NULL COMMENT 'PM10 em μg/m³',
  co          FLOAT         NULL COMMENT 'CO em mg/m³',
  temperatura FLOAT         NULL COMMENT 'Temperatura em °C (API de clima)',
  umidade     FLOAT         NULL COMMENT 'Umidade relativa em % (API de clima)',
  iqa         INT           NULL COMMENT 'Índice de Qualidade do Ar (calculado pelo backend)',
  data_leitura DATETIME     NULL COMMENT 'Momento da medição informado pela entidade',
  created_at  DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (sensor_id) REFERENCES sensores(id) ON DELETE CASCADE,
  INDEX idx_sensor_data    (sensor_id, created_at),
  INDEX idx_data           (created_at),
  INDEX idx_iqa            (iqa),
  UNIQUE KEY uk_medicao_estacao_data (sensor_id, data_leitura)
) COMMENT 'Leituras replicadas das entidades ambientais';
-- Nota: particionamento omitido para compatibilidade com MariaDB (FK + PARTITION não suportados juntos).

-- ============================================================
-- TABELA: alertas
-- Alertas gerados quando o IQA ultrapassa limites configurados
-- ============================================================
CREATE TABLE IF NOT EXISTS alertas (
  id           INT          AUTO_INCREMENT PRIMARY KEY,
  sensor_id    INT          NOT NULL,
  nivel        ENUM('moderado','ruim','muito_ruim','critico') NOT NULL,
  mensagem     TEXT         NOT NULL,
  iqa          INT          NOT NULL,
  ativo        TINYINT(1)   NOT NULL DEFAULT 1,
  resolvido_em DATETIME     NULL,
  created_at   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  FOREIGN KEY (sensor_id) REFERENCES sensores(id) ON DELETE CASCADE,
  INDEX idx_ativo      (ativo),
  INDEX idx_sensor     (sensor_id),
  INDEX idx_created_at (created_at)
) COMMENT 'Alertas de qualidade do ar emitidos pelo sistema';

-- ============================================================
-- TABELA: historico_externo
-- Dados históricos de entidades parceiras (INEMA, Cetrel, SEDUR, etc.)
-- As fontes são identificadas por fonte_id (1, 2, 3...) internamente,
-- mas NÃO são identificadas pelo nome na interface do sistema.
-- Exibidos apenas como "Dados históricos" / "Referência histórica".
-- ============================================================
CREATE TABLE IF NOT EXISTS historico_externo (
  id              BIGINT        AUTO_INCREMENT PRIMARY KEY,
  fonte_id        TINYINT       NOT NULL COMMENT '1=fonte_a, 2=fonte_b, 3=fonte_c (sem nome da entidade)',
  data_referencia DATE          NOT NULL COMMENT 'Data a que o dado se refere',
  pm25            FLOAT         NULL COMMENT 'PM2.5 médio diário em μg/m³',
  pm10            FLOAT         NULL COMMENT 'PM10 médio diário em μg/m³',
  co              FLOAT         NULL COMMENT 'CO médio diário em mg/m³',
  iqa             INT           NULL COMMENT 'IQA médio diário',
  observacao      VARCHAR(255)  NULL COMMENT 'Nota técnica sem identificar a fonte',
  created_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,

  INDEX idx_fonte_data (fonte_id, data_referencia),
  INDEX idx_data_ref   (data_referencia)
) COMMENT 'Histórico de dados de fontes externas (sem identificação de entidade)';

-- ============================================================
-- TABELA: contatos
-- Mensagens enviadas pelo formulário de contato
-- ============================================================
CREATE TABLE IF NOT EXISTS contatos (
  id         INT          AUTO_INCREMENT PRIMARY KEY,
  nome       VARCHAR(120) NOT NULL,
  email      VARCHAR(150) NOT NULL,
  assunto    VARCHAR(100) NULL,
  mensagem   TEXT         NOT NULL,
  lido       TINYINT(1)   NOT NULL DEFAULT 0,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  INDEX idx_lido  (lido),
  INDEX idx_email (email)
) COMMENT 'Mensagens recebidas pelo formulário de contato';

-- ============================================================
-- TABELA: logs_sistema
-- Registro de ações importantes no sistema
-- ============================================================
CREATE TABLE IF NOT EXISTS logs_sistema (
  id         BIGINT       AUTO_INCREMENT PRIMARY KEY,
  usuario_id INT          NULL COMMENT 'NULL para ações do sistema',
  tipo       ENUM('info','ok','warn','error') NOT NULL DEFAULT 'info',
  acao       VARCHAR(200) NOT NULL,
  detalhes   TEXT         NULL,
  ip         VARCHAR(45)  NULL,
  created_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,

  INDEX idx_tipo       (tipo),
  INDEX idx_created_at (created_at),
  INDEX idx_usuario    (usuario_id)
) COMMENT 'Log de ações e eventos do sistema';

-- ============================================================
-- TABELA: configuracoes
-- Configurações dinâmicas do sistema (sem necessidade de reiniciar)
-- ============================================================
CREATE TABLE IF NOT EXISTS configuracoes (
  chave      VARCHAR(100) PRIMARY KEY,
  valor      TEXT         NOT NULL,
  descricao  VARCHAR(255) NULL,
  updated_at DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) COMMENT 'Configurações do sistema ArIA';

-- ============================================================
-- VIEWS úteis
-- ============================================================

-- View: último IQA de cada estação ativa
CREATE OR REPLACE VIEW vw_iqa_atual AS
SELECT
  s.id          AS sensor_id,
  s.nome        AS sensor_nome,
  s.localizacao,
  s.latitude,
  s.longitude,
  m.pm25, m.pm10, m.co,
  m.temperatura, m.umidade,
  m.iqa,
  m.created_at  AS ultima_leitura,
  CASE
    WHEN m.iqa <= 40  THEN 'Boa'
    WHEN m.iqa <= 80  THEN 'Moderada'
    WHEN m.iqa <= 120 THEN 'Ruim'
    WHEN m.iqa <= 200 THEN 'Muito Ruim'
    ELSE 'Péssima'
  END AS classificacao
FROM sensores s
LEFT JOIN medicoes m ON m.id = (
  SELECT id FROM medicoes
  WHERE sensor_id = s.id
  ORDER BY created_at DESC LIMIT 1
)
WHERE s.ativo = 1;

-- View: resumo diário de qualidade do ar
CREATE OR REPLACE VIEW vw_resumo_diario AS
SELECT
  DATE(created_at)          AS data,
  sensor_id,
  ROUND(AVG(pm25), 2)       AS pm25_medio,
  ROUND(AVG(pm10), 2)       AS pm10_medio,
  ROUND(AVG(co),   2)       AS co_medio,
  ROUND(AVG(temperatura), 1) AS temp_media,
  ROUND(AVG(umidade), 1)    AS umidade_media,
  ROUND(AVG(iqa), 0)        AS iqa_medio,
  MIN(iqa)                  AS iqa_minimo,
  MAX(iqa)                  AS iqa_maximo,
  COUNT(*)                  AS total_leituras
FROM medicoes
GROUP BY DATE(created_at), sensor_id;
