-- ============================================================
-- ArIA – Dados iniciais (PRODUÇÃO)
-- Apenas configurações do sistema. NÃO há usuários, estações nem leituras de
-- exemplo: as estações e leituras vêm da coleta automática (CETREL/INEMA/clima).
-- O primeiro administrador é criado com:  npm run db:admin
-- ============================================================
USE aria_db;

INSERT INTO configuracoes (chave, valor, descricao) VALUES
  ('intervalo_coleta_min',     '10',     'Intervalo da coleta das APIs ambientais em minutos (ver COLETA_CRON)'),
  ('limite_alerta_iqa_ruim',   '81',     'IQA mínimo para qualidade nociva (Ruim)'),
  ('limite_alerta_iqa_critico','201',    'IQA mínimo para alerta crítico (envia e-mail)'),
  ('retencao_dados_dias',      '365',    'Quantos dias manter dados históricos no banco'),
  ('email_alertas',            'ariamonitoramentointeligente@gmail.com', 'E-mail para notificação de alertas críticos'),
  ('versao_sistema',           '1.1.0',  'Versão atual do sistema ArIA')
ON DUPLICATE KEY UPDATE valor = VALUES(valor);
