// ============================================================
// ArIA – Cálculo do IQA (Índice de Qualidade do Ar)
// Escala baseada na Resolução CONAMA nº 491/2018.
// Poluentes considerados: PM2.5, PM10 e CO (não há CO₂).
//   0–40 Boa | 41–80 Moderada | 81–120 Ruim | 121–200 Muito Ruim | 201+ Péssima
// ============================================================

// Faixas de concentração → faixa do índice (interpolação linear).
// PM em µg/m³, CO em mg/m³.
const FAIXAS_CONAMA = {
  pm25: [
    { cMin: 0, cMax: 12.0, iMin: 0, iMax: 40 },
    { cMin: 12.0, cMax: 35.4, iMin: 41, iMax: 80 },
    { cMin: 35.4, cMax: 55.4, iMin: 81, iMax: 120 },
    { cMin: 55.4, cMax: 150.4, iMin: 121, iMax: 200 },
    { cMin: 150.4, cMax: 250.4, iMin: 201, iMax: 500 }
  ],
  pm10: [
    { cMin: 0, cMax: 50.0, iMin: 0, iMax: 40 },
    { cMin: 50.0, cMax: 100.0, iMin: 41, iMax: 80 },
    { cMin: 100.0, cMax: 150.0, iMin: 81, iMax: 120 },
    { cMin: 150.0, cMax: 250.0, iMin: 121, iMax: 200 },
    { cMin: 250.0, cMax: 600.0, iMin: 201, iMax: 500 }
  ],
  co: [
    { cMin: 0, cMax: 4.4, iMin: 0, iMax: 40 },
    { cMin: 4.4, cMax: 9.4, iMin: 41, iMax: 80 },
    { cMin: 9.4, cMax: 12.4, iMin: 81, iMax: 120 },
    { cMin: 12.4, cMax: 15.4, iMin: 121, iMax: 200 },
    { cMin: 15.4, cMax: 30.4, iMin: 201, iMax: 500 }
  ]
};

/** Subíndice de um poluente por interpolação linear. Retorna null se valor ausente/inválido. */
function calcularSubIndice(valor, faixas) {
  if (valor === null || valor === undefined || valor === '') return null;
  const numero = Number(valor);
  if (!Number.isFinite(numero)) return null;
  const c = Math.max(0, numero);

  for (const f of faixas) {
    if (c <= f.cMax) {
      return Math.round(f.iMin + ((f.iMax - f.iMin) / (f.cMax - f.cMin)) * (c - f.cMin));
    }
  }
  const u = faixas[faixas.length - 1];
  return Math.min(500, Math.round(u.iMin + ((u.iMax - u.iMin) / (u.cMax - u.cMin)) * (c - u.cMin)));
}

/**
 * IQA geral = pior (maior) subíndice entre os poluentes informados.
 * Poluentes null/undefined são ignorados (nunca viram zero).
 * Retorna null se nenhum poluente válido for informado.
 */
function calcularIQA(pm25, pm10, co) {
  const subs = [
    calcularSubIndice(pm25, FAIXAS_CONAMA.pm25),
    calcularSubIndice(pm10, FAIXAS_CONAMA.pm10),
    calcularSubIndice(co, FAIXAS_CONAMA.co)
  ].filter((v) => v !== null);
  return subs.length ? Math.max(...subs) : null;
}

/** Classificação textual do IQA. */
function classificarIQA(iqa) {
  if (iqa === null || iqa === undefined || Number.isNaN(Number(iqa))) return null;
  const v = Number(iqa);
  if (v <= 40) return 'Boa';
  if (v <= 80) return 'Moderada';
  if (v <= 120) return 'Ruim';
  if (v <= 200) return 'Muito Ruim';
  return 'Péssima';
}

module.exports = { FAIXAS_CONAMA, calcularSubIndice, calcularIQA, classificarIQA };
