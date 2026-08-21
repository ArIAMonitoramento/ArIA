// ============================================================
// ArIA – Serviço MQTT
// Recebe dados dos sensores ESP32 via protocolo MQTT
// ============================================================

const mqtt = require('mqtt');
const { pool } = require('../config/database');
const { calcularIQA } = require('../controllers/medicaoController');

let client = null;
let conectado = false;

/**
 * Inicia a conexão com o broker MQTT e se inscreve nos tópicos
 */
function iniciar() {
  const brokerUrl = process.env.MQTT_BROKER_URL || 'mqtt://localhost:1883';

  const opcoes = {
    clientId: 'aria_backend_' + Math.random().toString(16).substring(2, 8),
    username:  process.env.MQTT_USERNAME || '',
    password:  process.env.MQTT_PASSWORD || '',
    reconnectPeriod: 5000, // tenta reconectar a cada 5 segundos
    connectTimeout: 30000
  };

  console.log(`📡 Conectando ao broker MQTT: ${brokerUrl}`);
  client = mqtt.connect(brokerUrl, opcoes);

  // Evento: conectado ao broker
  client.on('connect', () => {
    conectado = true;
    console.log('✅ MQTT conectado! Inscrito nos tópicos dos sensores ArIA.');

    // Inscreve no tópico de todas as medições dos sensores
    // Formato do tópico: aria/sensores/<sensor_id>/dados
    client.subscribe('aria/sensores/#', (err) => {
      if (err) console.error('❌ Erro ao se inscrever no tópico MQTT:', err);
    });
  });

  // Evento: mensagem recebida de um sensor
  client.on('message', async (topico, payload) => {
    try {
      // Extrai o ID do sensor do tópico: aria/sensores/<id>/dados
      const partes = topico.split('/');
      if (partes.length < 3 || partes[0] !== 'aria' || partes[1] !== 'sensores') return;

      const sensorId = partes[2];
      const dados = JSON.parse(payload.toString());

      // Calcula IQA com os dados recebidos
      const iqa = calcularIQA(
        parseFloat(dados.pm25) || 0,
        parseFloat(dados.pm10) || 0,
        parseFloat(dados.co2)  || 0,
        parseFloat(dados.co)   || 0
      );

      // Salva a leitura no banco de dados
      await pool.execute(
        `INSERT INTO medicoes (sensor_id, co2, pm25, pm10, co, temperatura, umidade, latitude, longitude, iqa, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
        [
          sensorId,
          dados.co2   || null,
          dados.pm25  || null,
          dados.pm10  || null,
          dados.co    || null,
          dados.temp  || null,
          dados.umidade || null,
          dados.lat   || null,
          dados.lng   || null,
          iqa
        ]
      );

      // Atualiza última leitura do sensor
      await pool.execute(
        'UPDATE sensores SET ultima_leitura = NOW() WHERE id = ?',
        [sensorId]
      );

      // Verifica se deve emitir alerta (IQA > limite configurado)
      const limiteAlerta = parseInt(process.env.ALERTA_IQA_RUIM) || 81;
      if (iqa >= limiteAlerta) {
        await criarAlerta(sensorId, iqa, dados);
      }

      console.log(`📥 Sensor #${sensorId}: CO2=${dados.co2}ppm PM2.5=${dados.pm25}μg/m³ IQA=${iqa}`);

    } catch (err) {
      console.error('❌ Erro ao processar mensagem MQTT:', err.message);
    }
  });

  // Evento: erro de conexão
  client.on('error', (err) => {
    console.error('❌ Erro MQTT:', err.message);
    conectado = false;
  });

  // Evento: desconectado
  client.on('offline', () => {
    conectado = false;
    console.warn('⚠️ MQTT desconectado. Tentando reconectar...');
  });
}

/**
 * Cria um alerta no banco de dados quando o IQA está ruim
 */
async function criarAlerta(sensorId, iqa, dados) {
  try {
    // Evita alertas duplicados (máximo 1 por hora por sensor)
    const [existente] = await pool.execute(
      `SELECT id FROM alertas
       WHERE sensor_id = ? AND created_at >= NOW() - INTERVAL 1 HOUR AND ativo = 1`,
      [sensorId]
    );
    if (existente.length > 0) return;

    const nivel = iqa >= 201 ? 'critico' : iqa >= 121 ? 'muito_ruim' : 'ruim';
    const mensagem = `IQA ${iqa} no sensor #${sensorId}. PM2.5: ${dados.pm25}μg/m³, CO₂: ${dados.co2}ppm.`;

    await pool.execute(
      `INSERT INTO alertas (sensor_id, nivel, mensagem, iqa, ativo, created_at)
       VALUES (?, ?, ?, ?, 1, NOW())`,
      [sensorId, nivel, mensagem, iqa]
    );

    console.log(`🚨 Alerta criado: sensor #${sensorId} IQA=${iqa}`);
  } catch (err) {
    console.error('Erro ao criar alerta:', err.message);
  }
}

/**
 * Publica uma mensagem em um tópico MQTT (ex: para comandar sensores)
 */
function publicar(topico, payload) {
  if (!client || !conectado) {
    console.warn('MQTT não conectado. Mensagem não enviada.');
    return false;
  }
  client.publish(topico, JSON.stringify(payload));
  return true;
}

module.exports = { iniciar, publicar, estaConectado: () => conectado };
