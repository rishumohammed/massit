# Hosting Guide for `manqo.in` (Docker + Nginx + SSL)

## 1. DNS Records
Point these `A` records at your server's public IP address:
- `manqo.in` → User Web Portal
- `www.manqo.in` → User Web Portal
- `admin.manqo.in` → Admin Panel
- `api.manqo.in` → Backend API (for Flutter Mobile App)

## 2. Configure Production Environment
On your server inside the project root:
```bash
cp .env.prod.example .env.prod
# Edit .env.prod to set strong POSTGRES_PASSWORD, JWT_ACCESS_SECRET, JWT_REFRESH_SECRET,
# and any initial OpenAI / Gemini / Anthropic API keys.
```

## 3. Build and Start the Stack
```bash
docker compose -f docker-compose.prod.yml --env-file .env.prod up -d --build
```

## 4. Seed Initial Admin, Demo User, Categories & AI Providers
```bash
docker compose -f docker-compose.prod.yml exec backend node dist/db/seed.js
```

## 5. Enable HTTPS (Let's Encrypt)
Once DNS has propagated to your server:
```bash
chmod +x deploy/init-ssl.sh
./deploy/init-ssl.sh admin@manqo.in
```

## 6. Point the Flutter Mobile App to `api.manqo.in`
When building the release APK for production:
```powershell
cd "e:\Massit\Mobile App"
flutter build apk --release --dart-define=API_BASE_URL=https://api.manqo.in/api/v1
```

