# Configuração de E-mail - ArIA

Este documento explica como configurar o sistema de envio de emails do formulário de contato.

## Opções de Envio

O sistema possui 3 níveis de fallback para envio de emails:

1. **Backend Node.js + Nodemailer** (Recomendado)
2. **EmailJS** (Frontend - sem servidor)
3. **Mailto** (Fallback - abre cliente de email)

## 1. Configuração Backend (Node.js + Nodemailer)

### Pré-requisitos
- Node.js instalado
- Conta Gmail (ou outro provedor SMTP)

### Passos:

1. **Instalar dependências:**
   ```bash
   cd backend
   npm install
   ```

2. **Configurar credenciais no arquivo `.env`:**
   ```env
   EMAIL_HOST=smtp.gmail.com
   EMAIL_PORT=587
   EMAIL_USER=ariamonitoramentointeligente@gmail.com
   EMAIL_PASS=sua_senha_app_gmail
   ```

3. **Para Gmail - Criar senha de app:**
   - Acesse [Google Account Settings](https://myaccount.google.com/)
   - Segurança → Verificação em duas etapas → Senhas de app
   - Gere uma senha para "ArIA Monitoramento"
   - Use essa senha (sem espaços) no EMAIL_PASS

4. **Iniciar o servidor:**
   ```bash
   npm start
   ```

## 2. Configuração EmailJS (Frontend)

### Passos:

1. **Criar conta no EmailJS:**
   - Acesse [https://www.emailjs.com/](https://www.emailjs.com/)
   - Crie uma conta gratuita

2. **Criar serviço de email:**
   - Add New Service → Gmail
   - Conecte sua conta Gmail

3. **Criar template de email:**
   - Add New Template
   - Use o seguinte template:

   **Subject:**
   ```
   {{subject}}
   ```

   **HTML Body:**
   ```html
   <!DOCTYPE html>
   <html>
   <head>
     <meta charset="utf-8">
     <title>{{subject}}</title>
   </head>
   <body>
     <h2>Nova mensagem de contato - ArIA</h2>
     <p><strong>Nome:</strong> {{from_name}}</p>
     <p><strong>E-mail:</strong> {{from_email}}</p>
     <p><strong>Mensagem:</strong></p>
     <p>{{message}}</p>
     <hr>
     <p><em>Enviado através do formulário de contato do ArIA</em></p>
   </body>
   </html>
   ```

4. **Obter credenciais:**
   - Service ID (ex: `service_aria`)
   - Template ID (ex: `template_contato`)
   - Public Key

5. **Configurar no arquivo `contato.html`:**
   ```javascript
   emailjs.init({
     publicKey: 'SUA_PUBLIC_KEY_AQUI',
   });

   // Na função enviarContato, use:
   await emailjs.send('service_aria', 'template_contato', templateParams);
   ```

## 3. Fallback Mailto

Se nenhuma das opções acima funcionar, o sistema automaticamente usa `mailto:` que abre o cliente de email padrão do usuário.

## Testando

1. Abra `contato.html` no navegador
2. Preencha o formulário
3. Clique em "Enviar mensagem"
4. Verifique se o email foi enviado para `ariamonitoramentointeligente@gmail.com`

## Solução de Problemas

### Backend não funciona:
- Verifique se o Node.js está instalado
- Confirme as credenciais no `.env`
- Para Gmail: use senha de app, não a senha normal

### EmailJS não funciona:
- Verifique se a Public Key está correta
- Confirme Service ID e Template ID
- Teste no dashboard do EmailJS

### Emails vão para spam:
- Configure SPF/DKIM no domínio
- Peça aos usuários para adicionarem à lista de contatos

## Segurança

- Nunca commite chaves API ou senhas no Git
- Use variáveis de ambiente para credenciais
- Considere usar OAuth2 para Gmail em produção