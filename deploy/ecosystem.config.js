// PM2 – uso: cd backend && pm2 start ../deploy/ecosystem.config.js && pm2 save
module.exports = {
  apps: [{
    name: 'aria',
    script: 'server.js',
    cwd: __dirname + '/../backend',
    instances: 1,            // 1 instância: a coleta agendada (cron) não deve rodar em duplicidade
    exec_mode: 'fork',
    max_memory_restart: '400M',
    env: { NODE_ENV: 'production' }
  }]
};
