# Dani API Platform — Deployment Guide
# Host this TODAY on Railway, Render, or VPS

## ── OPTION 1: Railway (Recommended — free tier, fastest) ──────────────────

1. Go to https://railway.app and sign up
2. Click "New Project" → "Deploy from GitHub"
   - Or use CLI: npm install -g @railway/cli && railway login
3. In your project, go to Variables and add:
   - JWT_SECRET=<generate with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))">
   - PORT=3000
   - NODE_ENV=production
   - DANI_UPSTREAM=https://apis.prexzyvilla.site (or your bot host)
4. Set Root Directory to: backend/
5. Deploy — Railway auto-detects Node.js
6. Your URL: https://yourapp.up.railway.app

## ── OPTION 2: Render (Free tier) ─────────────────────────────────────────

1. Go to https://render.com → New → Web Service
2. Connect your GitHub repo
3. Settings:
   - Root Directory: backend
   - Build Command: npm install
   - Start Command: node server.js
4. Add Environment Variables (same as above)
5. Free tier URL: https://yourapp.onrender.com

## ── OPTION 3: VPS (Hostinger / DigitalOcean) ─────────────────────────────

# Upload files via SFTP or git clone
# Then on your server:

cd /var/www/dani-api-platform/backend
npm install --production
cp .env.example .env
nano .env   # fill in your values

# Install PM2 for process management
npm install -g pm2
pm2 start server.js --name dani-api
pm2 startup   # auto-restart on reboot
pm2 save

# Nginx reverse proxy (point your domain here)
# /etc/nginx/sites-available/dani-api
server {
    listen 80;
    server_name yourdomain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}

# Enable + SSL:
sudo ln -s /etc/nginx/sites-available/dani-api /etc/nginx/sites-enabled/
sudo certbot --nginx -d yourdomain.com
sudo systemctl reload nginx

## ── GOOGLE AUTH SETUP ─────────────────────────────────────────────────────

1. Go to https://console.cloud.google.com
2. Create project → APIs & Services → Credentials
3. Create OAuth 2.0 Client ID → Web Application
4. Authorized JavaScript origins: https://yourdomain.com
5. Copy Client ID → paste into .env as GOOGLE_CLIENT_ID
6. In frontend/index.html, uncomment the Google Identity Services script:
   Add before </head>:
   <script src="https://accounts.google.com/gsi/client" async defer></script>
   And update handleGoogleAuth() to use google.accounts.id.initialize()

## ── UPDATE DANI FEATURES ──────────────────────────────────────────────────
When you and Veronica update dani_newbuild together:

1. Update the bot code (commands/*, main.js)
2. In frontend/index.html, update:
   - The endpoints table in tab-docs > doc-endpoints
   - Add a changelog entry in tab-changelog
3. In backend/routes/keys.js, the API proxies all /api/dani/* routes
   automatically — no changes needed there for new commands

## ── FILE STRUCTURE ────────────────────────────────────────────────────────

dani-api-platform/
├── backend/
│   ├── server.js          ← main entry, run this
│   ├── package.json
│   ├── .env.example       ← copy to .env
│   ├── db/
│   │   └── database.js    ← SQLite schema + init
│   ├── routes/
│   │   ├── auth.js        ← login/register/google
│   │   ├── keys.js        ← CRUD for API keys
│   │   └── user.js        ← stats
│   └── middleware/
│       ├── requireAuth.js ← JWT guard
│       └── validateKey.js ← API key validator
└── frontend/
    └── index.html         ← entire frontend (landing + dashboard)
