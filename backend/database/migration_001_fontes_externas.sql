-- ============================================================
-- ArIA – Migração 001: integração com fontes ambientais externas
-- ATENÇÃO: só para bancos CRIADOS ANTES desta versão. Instalações novas já usam database/schema.sql atualizado.
-- Execute UMA vez sobre o banco existente (aria_db):
--   mysql -u <usuario> -p aria_db < database/migration_001_fontes_externas.sql
-- ============================================================

-- Estações passam a vir das entidades (CETREL / INEMA)
ALTER TABLE sensores
  ADD COLUMN fonte VARCHAR(30) NULL AFTER ativo,
  ADD COLUMN codigo_externo VARCHAR(50) NULL AFTER fonte,
  ADD UNIQUE KEY uk_estacao_fonte (fonte, codigo_externo);

-- Data/hora em que a entidade mediu (evita leituras duplicadas)
ALTER TABLE medicoes
  ADD COLUMN data_leitura DATETIME NULL AFTER iqa,
  ADD UNIQUE KEY uk_medicao_estacao_data (sensor_id, data_leitura);

-- CO₂ deixa de ser monitorado: a coluna fica opcional (sem NOT NULL)
-- Se desejar remover de vez: ALTER TABLE medicoes DROP COLUMN co2;
ALTER TABLE medicoes MODIFY COLUMN co2 FLOAT NULL;
