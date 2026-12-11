# DEPLOY – ArIA em https://ariamonitoramento.com.br

Guia objetivo para colocar o ArIA em produção (servidor Linux, Ubuntu 22.04+).

## 1. Pré-requisitos

- [ ] Servidor (VPS) com IP público fixo
- [ ] Node.js 18+ e npm
- [ ] MySQL 8 / MariaDB
- [ ] Nginx
- [ ] PM2 (`npm i -g pm2`)
- [ ] Acesso ao painel de DNS do domínio

## 2. DNS

- [ ] Registro **A** `ariamonitoramento.com.br` → IP do servidor
- [ ] Registro **A** (ou CNAME) `www` → mesmo IP
- [ ] Aguardar propagação e conferir: `dig +short ariamonitoramento.com.br`

## 3. Banco de dados

- [ ] Criar o banco e um usuário **dedicado** (não usar `root`):

```sql
CREATE DATABASE aria_db CHARACTER SET utf8mb4;
CREATE USER 'aria'@'localhost' IDENTIFIED BY '<SENHA_FORTE>';
GRANT ALL PRIVILEGES ON aria_db.* TO 'aria'@'localhost';
```

- [ ] Instalação nova: `npm run db:setup` (schema + configurações). Banco antigo: aplicar `backend/database/migration_001_fontes_externas.sql`
- [ ] Criar o primeiro administrador: `ADMIN_NOME=... ADMIN_EMAIL=... ADMIN_CELULAR=... ADMIN_SENHA=... npm run db:admin`
- [ ] Configurar backup diário (`mysqldump`)

## 4. Aplicação

```bash
git clone <URL_DO_REPOSITORIO> /var/www/aria
cd /var/www/aria/backend
npm ci --omit=dev
cp .env.example .env
nano .env
```

### Checklist do `.env`

- [ ] `NODE_ENV=production`
- [ ] `PORT=3001`
- [ ] `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`
- [ ] `JWT_SECRET` (aleatório, 64+ caracteres: `openssl rand -hex 48`)
- [ ] `CODIGO_AUTORIZACAO_GESTOR` (forte e secreto)
- [ ] `GEMINI_API_KEY`
- [ ] `CETREL_API_URL`, `INEMA_API_URL` (confirme o formato JSON com `npm run verify`)
- [ ] `COLETA_CRON` (padrão: a cada 10 min) e `COLETA_ATIVA=true`
- [ ] `CORS_ORIGINS=https://ariamonitoramento.com.br`
- [ ] `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_ALERTA`
- [ ] `CLIMATE_API_KEY`
- [ ] `API_PUBLIC_URL=https://ariamonitoramento.com.br`
- [ ] Arquivo `.env` com permissão restrita: `chmod 600 .env`
- [ ] `.env` **não** está versionado no Git

Iniciar com PM2:

```bash
node verify-integrations.js        # valida Gemini e endpoints ambientais
pm2 start ../deploy/ecosystem.config.js
pm2 save && pm2 startup
```

## 5. Proxy reverso (Nginx)

Use o modelo `deploy/nginx.conf` (copie para `/etc/nginx/sites-available/ariamonitoramento.com.br`). Resumo:

```nginx
server {
    listen 80;
    server_name ariamonitoramento.com.br www.ariamonitoramento.com.br;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

```bash
ln -s /etc/nginx/sites-available/ariamonitoramento.com.br /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
```

> O Express usa `app.set('trust proxy', 1)`, necessário para o rate limit enxergar o IP real atrás do Nginx.

## 6. SSL / HTTPS

```bash
apt install certbot python3-certbot-nginx
certbot --nginx -d ariamonitoramento.com.br -d www.ariamonitoramento.com.br
```

- [ ] Redirecionamento HTTP → HTTPS ativo
- [ ] Renovação automática: `certbot renew --dry-run`

## 7. Firewall

- [ ] Liberar apenas 22 (SSH), 80 e 443: `ufw allow OpenSSH && ufw allow 'Nginx Full' && ufw enable`
- [ ] Porta 3001 e MySQL (3306) **não** expostas à internet

## 8. Verificação final

- [ ] `https://ariamonitoramento.com.br` abre com cadeado válido
- [ ] `https://ariamonitoramento.com.br/api/health` responde OK
- [ ] Login envia o código por e-mail e libera o acesso após validar
- [ ] Páginas restritas redirecionam visitantes para `index.html`
- [ ] Dashboard mostra dados reais (ou estado vazio, se ainda não houve coleta)
- [ ] Console do navegador sem erros de CSP (mapa, gráficos e fontes carregam)
- [ ] Swagger abre usando a URL pública
- [ ] `npm test` passa antes de cada atualização

## 9. Atualizações

```bash
cd /var/www/aria && git pull
cd backend && npm ci --omit=dev && pm2 restart aria
```

Logs: `pm2 logs aria`
