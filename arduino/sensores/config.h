// ============================================================
// ArIA – Configurações do Sensor ESP32
// IMPORTANTE: Preencha com suas credenciais reais antes de compilar
// NÃO faça commit deste arquivo com dados reais no GitHub!
// ============================================================

#ifndef CONFIG_H
#define CONFIG_H

// ============================================================
// IDENTIFICAÇÃO DO SENSOR
// Cada sensor instalado em campo deve ter um ID único
// que corresponde ao ID na tabela `sensores` do banco de dados.
// ============================================================
#define SENSOR_ID 1   // Altere para o ID do sensor no banco

// ============================================================
// CREDENCIAIS WI-FI
// ============================================================
#define WIFI_SSID  "NomeDoSuaRede"     // Nome da rede Wi-Fi
#define WIFI_SENHA "SuaSenhaWiFi"      // Senha da rede Wi-Fi

// ============================================================
// CONFIGURAÇÕES DO BROKER MQTT
// ============================================================
#define MQTT_BROKER  "192.168.1.100"   // IP ou hostname do broker MQTT
#define MQTT_PORTA   1883              // Porta padrão MQTT
#define MQTT_USUARIO ""               // Deixe vazio se não usar autenticação
#define MQTT_SENHA   ""               // Deixe vazio se não usar autenticação

// ============================================================
// INTERVALOS DE OPERAÇÃO
// ============================================================
#define INTERVALO_LEITURA_MS    5000   // Lê sensores a cada 5 segundos
#define INTERVALO_PUBLICACAO_MS 30000  // Publica no MQTT a cada 30 segundos

// ============================================================
// CALIBRAÇÃO DO SENSOR MQ-135 (CO₂)
// Estes valores devem ser ajustados com um medidor de referência.
// Valores abaixo são aproximações para CO₂ com MQ-135.
// ============================================================
#define RESISTENCIA_CARGA_MQ135  10.0f  // Resistência de carga em kΩ (valor do resistor)
#define RESISTENCIA_AR_MQ135     76.63f // Rs/Ro no ar limpo (calibrar manualmente)
#define FATOR_A_MQ135            116.6020682f
#define FATOR_B_MQ135           -2.769034857f

// ============================================================
// CALIBRAÇÃO DO SENSOR MQ-7 (CO)
// ============================================================
#define RESISTENCIA_CARGA_MQ7  10.0f   // Resistência de carga em kΩ
#define RESISTENCIA_AR_MQ7     27.5f   // Rs/Ro no ar limpo (calibrar manualmente)
#define FATOR_A_MQ7             99.042f
#define FATOR_B_MQ7            -1.518f

// ============================================================
// PINOS DE DEPURAÇÃO (comente para desativar log serial)
// ============================================================
#define DEBUG_SERIAL 1   // 1 = ativo, 0 = desativado (economiza energia)

#endif // CONFIG_H
