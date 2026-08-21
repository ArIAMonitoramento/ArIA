-- ============================================================
-- ArIA – Seeds: Dados Iniciais
-- Execute após criar o schema: mysql -u root -p aria_db < seeds/dados_iniciais.sql
-- ============================================================

USE aria_db;

-- ============================================================
-- Usuários iniciais do sistema
-- Senha padrão de todos: "Aria2026!" (já com hash bcrypt)
-- ATENÇÃO: Altere as senhas após o primeiro acesso!
-- ============================================================
INSERT INTO usuarios (nome, email, senha_hash, perfil, organizacao, cargo, ativo) VALUES
  ('Camila Paranhos', 'camila@senai.com',
   '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TicxNm5KkJGTnRGGFfY9QxhXPjFu',
   'admin', 'SENAI Camaçari', 'Desenvolvedora', 1),

  ('Juliana Cardoso', 'juliana@senai.com',
   '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TicxNm5KkJGTnRGGFfY9QxhXPjFu',
   'gestor', 'SENAI Camaçari', 'Gestora de Dados', 1),

  ('Maria Zaine', 'maria@senai.com',
   '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TicxNm5KkJGTnRGGFfY9QxhXPjFu',
   'gestor', 'SENAI Camaçari', 'Analista Ambiental', 1),

  ('Sam Rodrigues', 'sam@senai.com',
   '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TicxNm5KkJGTnRGGFfY9QxhXPjFu',
   'usuario', NULL, NULL, 1),

  ('Simeon Gomes', 'simeon@senai.com',
   '$2b$12$LQv3c1yqBWVHxkd0LHAkCOYz6TicxNm5KkJGTnRGGFfY9QxhXPjFu',
   'admin', 'SENAI Camaçari', 'Desenvolvedor', 1);

-- ============================================================
-- Sensores IoT instalados em Camaçari/BA
-- Coordenadas GPS reais dos pontos de monitoramento
-- ============================================================
INSERT INTO sensores (nome, localizacao, latitude, longitude, ativo) VALUES
  ('Sensor Centro',       'Centro, Camaçari/BA',          -12.6978, -38.3100, 1),
  ('Sensor Polo',         'Polo Industrial, Camaçari/BA', -12.6650, -38.3350, 1),
  ('Sensor Abrantes',     'Abrantes, Camaçari/BA',        -12.7200, -38.2800, 1),
  ('Sensor Porto',        'Porto de Camaçari/BA',         -12.6500, -38.3000, 0),
  ('Sensor Bairro Novo',  'Bairro Novo, Camaçari/BA',     -12.7100, -38.3200, 1);

-- ============================================================
-- Configurações padrão do sistema
-- ============================================================
INSERT INTO configuracoes (chave, valor, descricao) VALUES
  ('intervalo_leitura_seg',    '30',     'Intervalo entre leituras dos sensores em segundos'),
  ('limite_alerta_iqa_ruim',   '81',     'IQA mínimo para emitir alerta de qualidade ruim'),
  ('limite_alerta_iqa_critico','121',    'IQA mínimo para alerta crítico'),
  ('retencao_dados_dias',      '365',    'Quantos dias manter dados históricos no banco'),
  ('email_alertas',            'ariamonitoramentointeligente@gmail.com', 'E-mail para notificação de alertas'),
  ('versao_sistema',           '1.0.0',  'Versão atual do sistema ArIA');

-- ============================================================
-- Medições de exemplo (últimas 24h – dados simulados realistas)
-- ============================================================
-- Sensor 1 – Centro (últimas 6 horas de exemplo)
INSERT INTO medicoes (sensor_id, co2, pm25, pm10, co, temperatura, umidade, latitude, longitude, iqa, created_at) VALUES
  (1, 542.3, 8.2,  15.4, 0.8, 28.5, 72.0, -12.6978, -38.3100, 32, DATE_SUB(NOW(), INTERVAL 6  HOUR)),
  (1, 578.1, 9.1,  17.2, 0.9, 28.8, 70.5, -12.6978, -38.3100, 36, DATE_SUB(NOW(), INTERVAL 5  HOUR)),
  (1, 612.4, 11.5, 22.1, 1.1, 29.2, 68.0, -12.6978, -38.3100, 45, DATE_SUB(NOW(), INTERVAL 4  HOUR)),
  (1, 589.0, 10.2, 19.8, 1.0, 29.5, 67.0, -12.6978, -38.3100, 40, DATE_SUB(NOW(), INTERVAL 3  HOUR)),
  (1, 563.7, 9.8,  18.3, 0.9, 29.1, 69.0, -12.6978, -38.3100, 38, DATE_SUB(NOW(), INTERVAL 2  HOUR)),
  (1, 548.2, 8.9,  16.5, 0.8, 28.9, 70.0, -12.6978, -38.3100, 35, DATE_SUB(NOW(), INTERVAL 1  HOUR)),
  (1, 531.5, 7.8,  14.2, 0.7, 28.6, 71.5, -12.6978, -38.3100, 30, NOW());

-- Sensor 2 – Polo Industrial (valores mais altos por proximidade industrial)
INSERT INTO medicoes (sensor_id, co2, pm25, pm10, co, temperatura, umidade, latitude, longitude, iqa, created_at) VALUES
  (2, 720.5, 22.4, 45.2, 2.8, 30.1, 65.0, -12.6650, -38.3350, 88,  DATE_SUB(NOW(), INTERVAL 6  HOUR)),
  (2, 745.8, 24.1, 48.3, 3.1, 30.4, 63.0, -12.6650, -38.3350, 95,  DATE_SUB(NOW(), INTERVAL 5  HOUR)),
  (2, 810.2, 28.5, 55.1, 3.5, 31.0, 60.0, -12.6650, -38.3350, 112, DATE_SUB(NOW(), INTERVAL 4  HOUR)),
  (2, 785.4, 26.3, 52.4, 3.3, 30.8, 61.0, -12.6650, -38.3350, 105, DATE_SUB(NOW(), INTERVAL 3  HOUR)),
  (2, 756.1, 24.8, 49.8, 3.0, 30.5, 62.5, -12.6650, -38.3350, 98,  DATE_SUB(NOW(), INTERVAL 2  HOUR)),
  (2, 732.3, 23.2, 46.5, 2.9, 30.2, 64.0, -12.6650, -38.3350, 92,  DATE_SUB(NOW(), INTERVAL 1  HOUR)),
  (2, 718.9, 21.8, 44.1, 2.7, 29.9, 65.5, -12.6650, -38.3350, 86,  NOW());

-- Sensor 3 – Abrantes (área residencial, valores mais baixos)
INSERT INTO medicoes (sensor_id, co2, pm25, pm10, co, temperatura, umidade, latitude, longitude, iqa, created_at) VALUES
  (3, 445.2, 5.1, 10.2, 0.4, 27.8, 78.0, -12.7200, -38.2800, 20, DATE_SUB(NOW(), INTERVAL 6  HOUR)),
  (3, 452.8, 5.4, 11.0, 0.4, 28.0, 77.0, -12.7200, -38.2800, 22, DATE_SUB(NOW(), INTERVAL 5  HOUR)),
  (3, 468.3, 6.2, 12.5, 0.5, 28.3, 75.5, -12.7200, -38.2800, 25, DATE_SUB(NOW(), INTERVAL 4  HOUR)),
  (3, 461.5, 5.9, 12.0, 0.5, 28.2, 76.0, -12.7200, -38.2800, 24, DATE_SUB(NOW(), INTERVAL 3  HOUR)),
  (3, 455.0, 5.6, 11.4, 0.4, 28.1, 76.5, -12.7200, -38.2800, 22, DATE_SUB(NOW(), INTERVAL 2  HOUR)),
  (3, 450.1, 5.3, 10.8, 0.4, 27.9, 77.0, -12.7200, -38.2800, 21, DATE_SUB(NOW(), INTERVAL 1  HOUR)),
  (3, 443.7, 5.0, 10.1, 0.4, 27.8, 77.5, -12.7200, -38.2800, 19, NOW());

-- Sensor 5 – Bairro Novo
INSERT INTO medicoes (sensor_id, co2, pm25, pm10, co, temperatura, umidade, latitude, longitude, iqa, created_at) VALUES
  (5, 498.1, 7.2, 14.1, 0.6, 28.2, 74.0, -12.7100, -38.3200, 28, DATE_SUB(NOW(), INTERVAL 3  HOUR)),
  (5, 512.4, 7.8, 15.2, 0.7, 28.5, 73.0, -12.7100, -38.3200, 31, DATE_SUB(NOW(), INTERVAL 2  HOUR)),
  (5, 505.3, 7.5, 14.8, 0.6, 28.4, 73.5, -12.7100, -38.3200, 30, DATE_SUB(NOW(), INTERVAL 1  HOUR)),
  (5, 495.8, 7.1, 14.0, 0.6, 28.2, 74.0, -12.7100, -38.3200, 28, NOW());

-- ============================================================
-- Dados históricos externos (fontes anônimas – sem nomear entidades)
-- Representa aproximadamente 6 meses de dados históricos
-- fonte_id: 1=fonte_a, 2=fonte_b, 3=fonte_c (média geral)
-- ============================================================
INSERT INTO historico_externo (fonte_id, data_referencia, pm25, pm10, co2, co, iqa) VALUES
-- Fonte A – últimos 30 dias (exemplo resumido)
  (1, DATE_SUB(CURDATE(), INTERVAL 30 DAY), 18.5, 36.2, 620.0, 2.1, 74),
  (1, DATE_SUB(CURDATE(), INTERVAL 25 DAY), 16.8, 33.5, 605.0, 1.9, 67),
  (1, DATE_SUB(CURDATE(), INTERVAL 20 DAY), 22.3, 44.1, 650.0, 2.5, 89),
  (1, DATE_SUB(CURDATE(), INTERVAL 15 DAY), 14.2, 28.6, 590.0, 1.7, 57),
  (1, DATE_SUB(CURDATE(), INTERVAL 10 DAY), 19.8, 39.4, 632.0, 2.3, 79),
  (1, DATE_SUB(CURDATE(), INTERVAL  5 DAY), 12.5, 25.1, 572.0, 1.5, 50),
  (1, CURDATE(),                            15.3, 30.8, 598.0, 1.8, 61),
-- Fonte B – últimos 30 dias
  (2, DATE_SUB(CURDATE(), INTERVAL 30 DAY), 20.1, 40.5, 635.0, 2.4, 80),
  (2, DATE_SUB(CURDATE(), INTERVAL 20 DAY), 17.6, 35.2, 615.0, 2.0, 70),
  (2, DATE_SUB(CURDATE(), INTERVAL 10 DAY), 23.8, 47.6, 665.0, 2.7, 95),
  (2, CURDATE(),                            16.4, 32.9, 608.0, 1.9, 66),
-- Fonte C (média geral de referência)
  (3, DATE_SUB(CURDATE(), INTERVAL 30 DAY), 19.3, 38.4, 628.0, 2.3, 77),
  (3, DATE_SUB(CURDATE(), INTERVAL 20 DAY), 16.2, 32.8, 608.0, 1.9, 65),
  (3, DATE_SUB(CURDATE(), INTERVAL 10 DAY), 21.4, 42.8, 648.0, 2.6, 86),
  (3, CURDATE(),                            15.9, 31.8, 603.0, 1.9, 64);

-- ============================================================
-- Alerta de exemplo (sensor do Polo Industrial)
-- ============================================================
INSERT INTO alertas (sensor_id, nivel, mensagem, iqa, ativo) VALUES
  (2, 'ruim',
   'IQA 112 no Sensor Polo Industrial. PM2.5: 28.5 μg/m³, CO₂: 810.2 ppm. Atenção à população da região.',
   112, 1);

SELECT 'ArIA – Banco de dados inicializado com sucesso!' AS status;
