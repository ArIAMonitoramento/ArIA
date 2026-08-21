// ============================================================
// ArIA – Firmware Principal do Sensor ESP32
// Monitoramento Inteligente do Ar – Camaçari/BA
// SENAI Camaçari – Equipe ArIA 2026
//
// Sensores utilizados:
//   MQ-135  → CO₂ (ppm)
//   PMS5003 → PM2.5 e PM10 (μg/m³)
//   DHT22   → Temperatura (°C) e Umidade (%)
//   MQ-7    → CO (mg/m³)
//   GPS NEO-6M → Latitude e Longitude
//
// Protocolo de transmissão: MQTT via Wi-Fi
// Tópico: aria/sensores/<ID_SENSOR>/dados
// ============================================================

#include <WiFi.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <DHT.h>
#include <TinyGPSPlus.h>
#include <HardwareSerial.h>
#include "config.h"   // Credenciais Wi-Fi, MQTT e ID do sensor

// ============================================================
// DEFINIÇÕES DE PINOS
// ============================================================
#define PINO_MQ135      34    // Pino analógico (ADC) para o sensor MQ-135 (CO₂)
#define PINO_MQ7        35    // Pino analógico (ADC) para o sensor MQ-7 (CO)
#define PINO_DHT        4     // Pino digital para o DHT22
#define TIPO_DHT        DHT22 // Modelo do sensor DHT

// PMS5003 – comunicação serial UART1
#define PINO_PMS_RX     16    // Pino RX do ESP32 → TX do PMS5003
#define PINO_PMS_TX     17    // Pino TX do ESP32 → RX do PMS5003

// GPS NEO-6M – comunicação serial UART2
#define PINO_GPS_RX     18    // Pino RX do ESP32 → TX do GPS
#define PINO_GPS_TX     19    // Pino TX do ESP32 → RX do GPS

// LED indicador de status
#define PINO_LED_STATUS  2    // LED embutido do ESP32

// ============================================================
// OBJETOS DOS SENSORES E COMUNICAÇÃO
// ============================================================
DHT           dht(PINO_DHT, TIPO_DHT);
TinyGPSPlus   gps;
HardwareSerial serialPMS(1);   // UART1 para PMS5003
HardwareSerial serialGPS(2);   // UART2 para GPS NEO-6M

WiFiClient    clienteWiFi;
PubSubClient  clienteMQTT(clienteWiFi);

// ============================================================
// VARIÁVEIS DE LEITURA DOS SENSORES
// ============================================================
float co2      = 0.0;
float pm25     = 0.0;
float pm10     = 0.0;
float co       = 0.0;
float temp     = 0.0;
float umidade  = 0.0;
double lat     = 0.0;
double lng     = 0.0;
bool   gpsFixado = false;

// Controle de tempo (evita uso do delay())
unsigned long ultimaLeitura     = 0;
unsigned long ultimaPublicacao  = 0;

// ============================================================
// ESTRUTURA DOS DADOS DO PMS5003
// ============================================================
struct DadosPMS {
  uint16_t pm10_std;   // PM1.0 padrão
  uint16_t pm25_std;   // PM2.5 padrão
  uint16_t pm100_std;  // PM10 padrão
  uint16_t pm10_atm;   // PM1.0 atmosférico
  uint16_t pm25_atm;   // PM2.5 atmosférico (usado no ArIA)
  uint16_t pm100_atm;  // PM10 atmosférico (usado no ArIA)
};

// ============================================================
// SETUP – Executado uma vez ao ligar o ESP32
// ============================================================
void setup() {
  Serial.begin(115200);
  Serial.println("\n🌿 ArIA – Sensor IoT iniciando...");
  Serial.println("   SENAI Camaçari – Monitoramento do Ar");

  // Configura LED de status
  pinMode(PINO_LED_STATUS, OUTPUT);
  digitalWrite(PINO_LED_STATUS, LOW);

  // Inicia sensores
  dht.begin();
  serialPMS.begin(9600, SERIAL_8N1, PINO_PMS_RX, PINO_PMS_TX);
  serialGPS.begin(9600, SERIAL_8N1, PINO_GPS_RX, PINO_GPS_TX);

  // Conecta ao Wi-Fi
  conectarWiFi();

  // Configura MQTT
  clienteMQTT.setServer(MQTT_BROKER, MQTT_PORTA);
  clienteMQTT.setCallback(callbackMQTT);
  clienteMQTT.setBufferSize(512);

  // Conecta ao broker MQTT
  conectarMQTT();

  Serial.println("✅ Sensor pronto! Iniciando coleta de dados...\n");
}

// ============================================================
// LOOP – Executado continuamente
// ============================================================
void loop() {
  unsigned long agora = millis();

  // Mantém conexão Wi-Fi e MQTT ativas
  if (WiFi.status() != WL_CONNECTED) conectarWiFi();
  if (!clienteMQTT.connected())       conectarMQTT();
  clienteMQTT.loop();

  // Lê GPS continuamente (processa cada byte disponível)
  while (serialGPS.available()) {
    gps.encode(serialGPS.read());
  }

  // Atualiza localização GPS quando há fix válido
  if (gps.location.isUpdated() && gps.location.isValid()) {
    lat      = gps.location.lat();
    lng      = gps.location.lng();
    gpsFixado = true;
  }

  // Realiza leitura dos sensores no intervalo configurado
  if (agora - ultimaLeitura >= (unsigned long)INTERVALO_LEITURA_MS) {
    ultimaLeitura = agora;

    lerSensores();

    // Publica dados no MQTT no intervalo configurado
    if (agora - ultimaPublicacao >= (unsigned long)INTERVALO_PUBLICACAO_MS) {
      ultimaPublicacao = agora;
      publicarDados();
    }
  }
}

// ============================================================
// CONECTAR WI-FI
// ============================================================
void conectarWiFi() {
  Serial.print("📶 Conectando ao Wi-Fi: ");
  Serial.print(WIFI_SSID);

  WiFi.begin(WIFI_SSID, WIFI_SENHA);
  int tentativas = 0;

  while (WiFi.status() != WL_CONNECTED && tentativas < 20) {
    delay(500);
    Serial.print(".");
    tentativas++;
  }

  if (WiFi.status() == WL_CONNECTED) {
    Serial.println("\n✅ Wi-Fi conectado! IP: " + WiFi.localIP().toString());
    digitalWrite(PINO_LED_STATUS, HIGH); // LED aceso = conectado
  } else {
    Serial.println("\n❌ Falha no Wi-Fi. Tentando novamente em 10s...");
    delay(10000);
  }
}

// ============================================================
// CONECTAR MQTT
// ============================================================
void conectarMQTT() {
  Serial.print("📡 Conectando ao broker MQTT...");
  String clientId = "aria_sensor_" + String(SENSOR_ID) + "_" + String(random(0xffff), HEX);

  int tentativas = 0;
  while (!clienteMQTT.connected() && tentativas < 5) {
    if (clienteMQTT.connect(clientId.c_str(), MQTT_USUARIO, MQTT_SENHA)) {
      Serial.println(" ✅ MQTT conectado!");

      // Se inscreve no tópico de comandos (para receber configurações remotas)
      String topicoCmds = "aria/sensores/" + String(SENSOR_ID) + "/cmds";
      clienteMQTT.subscribe(topicoCmds.c_str());

    } else {
      Serial.printf(" Falha (código %d). Tentativa %d/5\n",
        clienteMQTT.state(), tentativas + 1);
      delay(3000);
      tentativas++;
    }
  }
}

// ============================================================
// LER TODOS OS SENSORES
// ============================================================
void lerSensores() {
  // --- DHT22: Temperatura e Umidade ---
  float t = dht.readTemperature();
  float u = dht.readHumidity();
  if (!isnan(t) && !isnan(u)) {
    temp    = t;
    umidade = u;
  }

  // --- MQ-135: CO₂ (ppm) ---
  // Leitura analógica e conversão com fator de calibração
  int leituraCO2 = analogRead(PINO_MQ135);
  co2 = converterMQ135paraCO2(leituraCO2);

  // --- MQ-7: CO (mg/m³) ---
  int leituraCO = analogRead(PINO_MQ7);
  co = converterMQ7paraCO(leituraCO);

  // --- PMS5003: PM2.5 e PM10 ---
  DadosPMS dados;
  if (lerPMS5003(dados)) {
    pm25 = (float)dados.pm25_atm;
    pm10 = (float)dados.pm100_atm;
  }

  // Exibe leituras no monitor serial para debug
  Serial.printf("📊 CO2=%.1fppm | PM2.5=%.1f | PM10=%.1f | CO=%.2f | Temp=%.1f°C | Umid=%.0f%% | GPS=%s\n",
    co2, pm25, pm10, co, temp, umidade, gpsFixado ? "OK" : "aguardando...");
}

// ============================================================
// CONVERTER LEITURA ANALÓGICA DO MQ-135 EM CO₂ (ppm)
// Calibração aproximada – ajustar com medidor de referência
// ============================================================
float converterMQ135paraCO2(int leituraADC) {
  // ADC do ESP32: 0–4095 (12 bits, 0–3.3V)
  float tensao   = (leituraADC / 4095.0) * 3.3;
  float Rs       = (3.3 - tensao) / tensao * RESISTENCIA_CARGA_MQ135;
  float ratio    = Rs / RESISTENCIA_AR_MQ135;
  float ppm      = FATOR_A_MQ135 * pow(ratio, FATOR_B_MQ135);
  return constrain(ppm, 300.0, 5000.0); // limita ao range realista
}

// ============================================================
// CONVERTER LEITURA ANALÓGICA DO MQ-7 EM CO (mg/m³)
// ============================================================
float converterMQ7paraCO(int leituraADC) {
  float tensao = (leituraADC / 4095.0) * 3.3;
  float Rs     = (3.3 - tensao) / tensao * RESISTENCIA_CARGA_MQ7;
  float ratio  = Rs / RESISTENCIA_AR_MQ7;
  float ppm    = FATOR_A_MQ7 * pow(ratio, FATOR_B_MQ7);
  // Converte de ppm para mg/m³ (fator 1.145 para CO a 25°C)
  return constrain(ppm * 1.145, 0.0, 50.0);
}

// ============================================================
// LER PMS5003 VIA UART
// Protocolo: pacote de 32 bytes com checksum
// ============================================================
bool lerPMS5003(DadosPMS &dados) {
  if (serialPMS.available() < 32) return false;

  uint8_t buffer[32];
  // Aguarda início do frame (0x42 0x4D)
  if (serialPMS.read() != 0x42) return false;
  if (serialPMS.read() != 0x4D) return false;

  // Lê restante do frame
  for (int i = 0; i < 30; i++) {
    buffer[i] = serialPMS.read();
  }

  // Extrai valores (bytes big-endian)
  dados.pm10_std  = (buffer[2]  << 8) | buffer[3];
  dados.pm25_std  = (buffer[4]  << 8) | buffer[5];
  dados.pm100_std = (buffer[6]  << 8) | buffer[7];
  dados.pm10_atm  = (buffer[8]  << 8) | buffer[9];
  dados.pm25_atm  = (buffer[10] << 8) | buffer[11];
  dados.pm100_atm = (buffer[12] << 8) | buffer[13];

  // Verifica checksum
  uint16_t checksum = 0x42 + 0x4D;
  for (int i = 0; i < 28; i++) checksum += buffer[i];
  uint16_t checksumRecebido = (buffer[28] << 8) | buffer[29];

  return checksum == checksumRecebido;
}

// ============================================================
// PUBLICAR DADOS VIA MQTT
// ============================================================
void publicarDados() {
  // Monta JSON com todas as leituras
  StaticJsonDocument<256> doc;
  doc["sensor_id"] = SENSOR_ID;
  doc["co2"]       = round(co2   * 10) / 10.0;
  doc["pm25"]      = round(pm25  * 10) / 10.0;
  doc["pm10"]      = round(pm10  * 10) / 10.0;
  doc["co"]        = round(co    * 100) / 100.0;
  doc["temp"]      = round(temp  * 10) / 10.0;
  doc["umidade"]   = round(umidade);
  doc["rssi"]      = WiFi.RSSI(); // força do sinal Wi-Fi

  // Adiciona GPS apenas se fixado
  if (gpsFixado) {
    doc["lat"] = lat;
    doc["lng"] = lng;
  }

  // Serializa JSON
  char payload[256];
  serializeJson(doc, payload);

  // Publica no tópico MQTT do sensor
  String topico = "aria/sensores/" + String(SENSOR_ID) + "/dados";
  bool enviado  = clienteMQTT.publish(topico.c_str(), payload, true); // retain=true

  if (enviado) {
    Serial.println("📤 Dados publicados no MQTT ✅");
  } else {
    Serial.println("❌ Falha ao publicar no MQTT.");
  }
}

// ============================================================
// CALLBACK MQTT – Processa comandos recebidos
// ============================================================
void callbackMQTT(char* topico, byte* payload, unsigned int tamanho) {
  String mensagem = "";
  for (unsigned int i = 0; i < tamanho; i++) {
    mensagem += (char)payload[i];
  }
  Serial.println("📥 Comando recebido: " + mensagem);

  // Processa comando JSON
  StaticJsonDocument<128> doc;
  if (deserializeJson(doc, mensagem) == DeserializationError::Ok) {
    String cmd = doc["cmd"] | "";

    if (cmd == "reiniciar") {
      Serial.println("🔄 Reiniciando por comando remoto...");
      delay(1000);
      ESP.restart();
    } else if (cmd == "status") {
      publicarDados(); // publica leitura imediata
    }
  }
}
