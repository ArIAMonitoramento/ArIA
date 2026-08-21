// ============================================================
// ArIA – Rota: Sensores
// ============================================================
const express     = require('express');
const routerS     = express.Router();
const { autenticar }       = require('../middleware/auth');
const { soAdmin }           = require('../middleware/perfil');
const { pool }    = require('../config/database');

// GET /api/sensores – Lista todos os sensores
routerS.get('/', async (req, res) => {
  try {
    const [rows] = await pool.execute(
      'SELECT id, nome, localizacao, latitude, longitude, ativo, ultima_leitura FROM sensores ORDER BY id'
    );
    res.json({ sensores: rows });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao listar sensores.' });
  }
});

// GET /api/sensores/mapa – Dados para o mapa (inclui última leitura)
routerS.get('/mapa', async (req, res) => {
  try {
    const [rows] = await pool.execute(`
      SELECT s.id, s.nome, s.localizacao, s.latitude, s.longitude,
             m.co2, m.pm25, m.pm10, m.co, m.temperatura, m.umidade, m.iqa
      FROM sensores s
      LEFT JOIN medicoes m ON m.id = (
        SELECT id FROM medicoes WHERE sensor_id = s.id ORDER BY created_at DESC LIMIT 1
      )
      WHERE s.ativo = 1
    `);
    res.json({ sensores: rows });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao buscar dados do mapa.' });
  }
});

// GET /api/sensores/atual – Última leitura para o dashboard
routerS.get('/atual', async (req, res) => {
  try {
    const [rows] = await pool.execute(`
      SELECT AVG(co2) co2, AVG(pm25) pm25, AVG(pm10) pm10,
             AVG(co) co, AVG(temperatura) temp, AVG(umidade) umidade, AVG(iqa) iqa
      FROM medicoes WHERE created_at >= NOW() - INTERVAL 5 MINUTE
    `);
    res.json({ sucesso: true, dados: rows[0] });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao buscar leitura atual.' });
  }
});

// POST /api/sensores – Cadastra novo sensor (somente admin)
routerS.post('/', autenticar, soAdmin, async (req, res) => {
  try {
    const { nome, localizacao, latitude, longitude } = req.body;
    const [result] = await pool.execute(
      'INSERT INTO sensores (nome, localizacao, latitude, longitude, ativo, created_at) VALUES (?, ?, ?, ?, 1, NOW())',
      [nome, localizacao, latitude, longitude]
    );
    res.status(201).json({ sucesso: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao cadastrar sensor.' });
  }
});

// PUT /api/sensores/:id – Atualiza sensor (somente admin)
routerS.put('/:id', autenticar, soAdmin, async (req, res) => {
  try {
    const { nome, localizacao, latitude, longitude, ativo } = req.body;
    await pool.execute(
      'UPDATE sensores SET nome=?, localizacao=?, latitude=?, longitude=?, ativo=? WHERE id=?',
      [nome, localizacao, latitude, longitude, ativo, req.params.id]
    );
    res.json({ sucesso: true });
  } catch (err) {
    res.status(500).json({ erro: 'Erro ao atualizar sensor.' });
  }
});

module.exports = routerS;


// ============================================================
// ArIA – Rota: Medições (arquivo separado em produção)
// ============================================================
// Exportado abaixo como módulo separado para o server.js
// O arquivo real fica em /src/routes/medicoes.js
