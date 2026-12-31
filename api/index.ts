import express from 'express';
import path from 'path';
import fs from 'fs';
import { google } from 'googleapis';
import axios from 'axios';
import cookieSession from 'cookie-session';
import crypto from 'crypto';
import dotenv from 'dotenv';

dotenv.config();

export function createApiApp() {
  const app = express();
  const isVercel = Boolean(process.env.VERCEL || process.env.VERCEL_ENV);

  app.set('trust proxy', 1);

  // If the serverless runtime already consumed the body stream, mark it parsed for body-parser
  app.use((req: any, _res, next) => {
    if (isVercel && req.body !== undefined && req.readableEnded) {
      req._body = true;
    }
    next();
  });

  app.use(express.json());

  const derivedVercelSecret =
    isVercel && process.env.GOOGLE_CLIENT_SECRET
      ? crypto.createHmac('sha256', 'church-control-session').update(process.env.GOOGLE_CLIENT_SECRET).digest('hex')
      : '';
  const sessionSecret =
    process.env.SESSION_SECRET || derivedVercelSecret || crypto.randomBytes(32).toString('hex');

  app.use((req, res, next) => {
    const forwardedProto = String(req.get('x-forwarded-proto') || '').split(',')[0].trim().toLowerCase();
    const isHttps = req.secure || forwardedProto === 'https';
    if (isHttps) {
      const originalSetHeader = res.setHeader.bind(res);
      res.setHeader = ((name: string, value: any) => {
        if (name.toLowerCase() === 'set-cookie') {
          const rewriteCookie = (cookieStr: string) => {
            if (!/^session(\.sig)?=/.test(cookieStr)) return cookieStr;
            const updated = cookieStr
              .replace(/;\s*samesite=[^;]*/gi, '')
              .replace(/;\s*secure/gi, '')
              .replace(/;\s*partitioned/gi, '');
            return `${updated}; SameSite=None; Secure; Partitioned`;
          };
          if (Array.isArray(value)) {
            value = value.map((item) => (typeof item === 'string' ? rewriteCookie(item) : item));
          } else if (typeof value === 'string') {
            value = rewriteCookie(value);
          }
        }
        return originalSetHeader(name, value);
      }) as any;
    }
    next();
  });

  app.use(
    cookieSession({
      name: 'session',
      keys: [sessionSecret],
      maxAge: 24 * 60 * 60 * 1000,
      secure: false,
      sameSite: 'lax',
      httpOnly: true,
    })
  );

  // Single-use short-lived OAuth handoff store for cross-site partitioned iframes
  const oauthHandoffs = new Map<string, { email: string; tokens: any; expiresAt: number }>();
  const cleanupExpiredHandoffs = () => {
    const now = Date.now();
    for (const [key, entry] of oauthHandoffs.entries()) {
      if (entry.expiresAt <= now) oauthHandoffs.delete(key);
    }
  };

  const isSameOriginRequest = (req: express.Request) => {
    const origin = req.get('origin');
    if (!origin) return true;
    try {
      const originHost = new URL(origin).hostname.toLowerCase();
      const rawHost = (req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
      const targetHost = rawHost.split(':')[0].toLowerCase();
      return !targetHost || originHost === targetHost;
    } catch {
      return false;
    }
  };

  // --- CONFIGURATION HELPERS ---
  const SECRETS_FILE = isVercel
    ? path.join('/tmp', 'secrets.json')
    : path.join(process.cwd(), 'secrets.json');

  const getKeys = () => {
    let localSecrets: Record<string, string> = {};
    if (fs.existsSync(SECRETS_FILE)) {
      try {
        localSecrets = JSON.parse(fs.readFileSync(SECRETS_FILE, 'utf8'));
      } catch (e) {
        console.error('Erro ao ler secrets.json:', e);
      }
    }

    return {
      googleId: (localSecrets.GOOGLE_CLIENT_ID || process.env.GOOGLE_CLIENT_ID)?.trim(),
      googleSecret: (localSecrets.GOOGLE_CLIENT_SECRET || process.env.GOOGLE_CLIENT_SECRET)?.trim(),
      mapsKey: (localSecrets.GOOGLE_MAPS_PLATFORM_KEY || process.env.GOOGLE_MAPS_PLATFORM_KEY)?.trim(),
    };
  };

  const isValidGoogleId = (id?: string) => !!id && id.endsWith('.apps.googleusercontent.com') && !/\s/.test(id);
  const isValidGoogleSecret = (secret?: string, mapsKey?: string) =>
    !!secret && !/^https?:\/\//i.test(secret) && !/^AIza/i.test(secret) && (!mapsKey || secret !== mapsKey);

  const getRedirectUri = (req: express.Request, provider: string) => {
    const forwardedHost = req.get('x-forwarded-host');
    const forwardedProto = req.get('x-forwarded-proto');
    const standardHost = req.get('host');

    const host = forwardedHost || standardHost;
    let protocol = forwardedProto || (host?.includes('localhost') || host?.includes('127.0.0.1') ? 'http' : 'https');

    if (protocol.includes(',')) protocol = protocol.split(',')[0].trim();

    let cleanHost = host?.split(',')[0].trim();
    if (cleanHost && !cleanHost.includes('localhost') && !cleanHost.includes('127.0.0.1')) {
      cleanHost = cleanHost.split(':')[0];
      if (
        cleanHost.endsWith('.app') ||
        cleanHost.endsWith('.dev') ||
        cleanHost.includes('googleusercontent.com') ||
        cleanHost.includes('aistudio.google.com')
      ) {
        protocol = 'https';
      }
    }

    return `${protocol}://${cleanHost}/auth/${provider}/callback`;
  };

  // --- GOOGLE OAUTH ---
  app.get('/api/auth/google/url', (req, res) => {
    const keys = getKeys();

    if (!keys.googleId || !keys.googleSecret) {
      return res.status(400).json({ error: 'Chaves do Google não configuradas. Verifique a aba Configurações de API.' });
    }
    if (!isValidGoogleId(keys.googleId)) {
      return res.status(400).json({
        error: 'O OAuth Client ID configurado é inválido. Ele deve terminar com ".apps.googleusercontent.com".',
      });
    }
    if (!isValidGoogleSecret(keys.googleSecret, keys.mapsKey)) {
      return res.status(400).json({
        error:
          'O OAuth Client Secret configurado é inválido (parece ser a chave do Google Maps "AIza..." em vez do segredo OAuth "GOCSPX-..."). Atualize em Configurações de API.',
      });
    }

    const redirectUri = getRedirectUri(req, 'google');
    const oAuth2Client = new google.auth.OAuth2(keys.googleId, keys.googleSecret, redirectUri);
    const scopes = [
      'https://www.googleapis.com/auth/calendar',
      'https://www.googleapis.com/auth/gmail.send',
      'profile',
      'email',
    ];
    const url = oAuth2Client.generateAuthUrl({
      access_type: 'offline',
      scope: scopes,
      prompt: 'consent',
    });
    res.json({ url, redirectUri });
  });

  // --- GOOGLE CALENDARS LIST ---
  app.get('/api/google/calendars', async (req, res) => {
    const email = req.query.email as string;
    const accounts = (req.session as any).googleAccounts || [];
    const account = accounts.find((a: any) => a.email === email);

    if (!account) {
      return res.status(401).json({ error: 'Conta Google não encontrada ou conectada' });
    }

    const keys = getKeys();
    if (!keys.googleId || !keys.googleSecret) {
      return res.status(401).json({ error: 'Chaves do Google não configuradas no servidor.' });
    }

    try {
      const auth = new google.auth.OAuth2(keys.googleId, keys.googleSecret);
      auth.setCredentials(account.tokens);
      const calendar = google.calendar({ version: 'v3', auth });
      const response = await calendar.calendarList.list();
      res.json(response.data.items || []);
    } catch (error: any) {
      console.error('Error listing Google calendars:', error.response?.data || error.message);
      res.status(500).json({ error: 'Erro ao listar agendas' });
    }
  });

  app.get(['/auth/google/callback', '/auth/google/callback/'], async (req, res) => {
    const code = req.query.code as string;
    const keys = getKeys();
    const redirectUri = getRedirectUri(req, 'google');

    if (!keys.googleId || !keys.googleSecret) {
      return res.status(500).send('Erro na configuração das chaves do Google no servidor.');
    }

    try {
      const oAuth2Client = new google.auth.OAuth2(keys.googleId, keys.googleSecret, redirectUri);
      const { tokens } = await oAuth2Client.getToken(code);
      oAuth2Client.setCredentials(tokens);

      let email: string | undefined;

      if (tokens.access_token) {
        try {
          const userRes = await axios.get('https://www.googleapis.com/oauth2/v2/userinfo', {
            headers: { Authorization: `Bearer ${tokens.access_token}` },
          });
          email = userRes.data?.email;
        } catch (e: any) {
          console.warn('Failed to fetch userinfo with axios:', e?.message);
        }
      }

      if (!email) {
        try {
          const oauth2 = google.oauth2({ version: 'v2', auth: oAuth2Client });
          const userInfo = await oauth2.userinfo.get();
          email = userInfo.data?.email || undefined;
        } catch (e: any) {
          console.error('Failed to fetch userinfo with google.oauth2:', e?.message);
        }
      }

      if (!email) throw new Error('Não foi possível obter o e-mail da conta Google.');

      const strippedTokens = {
        access_token: tokens.access_token,
        refresh_token: tokens.refresh_token,
        expiry_date: tokens.expiry_date,
        scope: tokens.scope,
      };

      const accounts = (req.session as any).googleAccounts || [];
      const existingIndex = accounts.findIndex((a: any) => a.email === email);

      if (existingIndex > -1) {
        accounts[existingIndex].tokens = strippedTokens;
      } else {
        accounts.push({ email, tokens: strippedTokens });
      }

      (req.session as any).googleAccounts = accounts;

      cleanupExpiredHandoffs();
      const handoff = crypto.randomBytes(32).toString('hex');
      oauthHandoffs.set(handoff, {
        email,
        tokens: strippedTokens,
        expiresAt: Date.now() + 60 * 1000,
      });

      const safeEmailText = email.replace(
        /[&<>"']/g,
        (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch] || ch)
      );
      const safeEmailJson = JSON.stringify(email);
      const safeHandoffJson = JSON.stringify(handoff);
      res.send(`
        <html>
          <body style="font-family: system-ui, sans-serif; padding: 32px; text-align: center;">
            <script>
              if (window.opener) {
                window.opener.postMessage(
                  { type: 'OAUTH_AUTH_SUCCESS', provider: 'google', email: ${safeEmailJson}, handoff: ${safeHandoffJson} },
                  window.location.origin
                );
                window.close();
              } else {
                window.location.href = '/';
              }
            </script>
            <p>Conexão com a conta ${safeEmailText} realizada com sucesso!</p>
          </body>
        </html>
      `);
    } catch (error: any) {
      const errData = error?.response?.data || {};
      const errCode = errData?.error || error?.code || '';
      const errDesc = errData?.error_description || error?.message || 'Erro desconhecido';
      console.error('Google Auth Error:', errCode, errDesc);

      const userMessage =
        errCode === 'invalid_client'
          ? 'O OAuth Client ID ou OAuth Client Secret informado é inválido. Confira no Google Cloud Console se o Client Secret começa com "GOCSPX-" (não use a chave do Google Maps "AIza...").'
          : 'Não foi possível concluir a autenticação com o Google. Verifique as credenciais em Configurações de API.';

      res.status(400).send(`
        <html>
          <body style="font-family: system-ui, sans-serif; max-width: 460px; margin: 48px auto; padding: 24px; border: 1px solid #fecaca; background: #fef2f2; border-radius: 16px; color: #991b1b;">
            <h2 style="margin-top: 0;">Erro na autenticação com o Google</h2>
            <p style="line-height: 1.5; font-size: 14px;">${userMessage}</p>
            <button onclick="window.close()" style="margin-top: 12px; padding: 10px 18px; border: none; border-radius: 10px; background: #dc2626; color: #fff; font-weight: 700; cursor: pointer;">Fechar janela</button>
          </body>
        </html>
      `);
    }
  });

  // --- SYNC ENDPOINT ---
  app.post('/api/sync/calendar', async (req, res) => {
    if (!isSameOriginRequest(req)) {
      return res.status(403).json({ error: 'Origem da requisição não permitida.' });
    }
    const { event, platforms } = req.body || {};
    const results: any = {};
    const keys = getKeys();

    if (platforms?.google && (req.session as any).googleAccounts) {
      const accounts = (req.session as any).googleAccounts || [];
      const account = accounts.find((a: any) => a.email === platforms.googleAccountEmail);

      if (account) {
        if (!keys.googleId || !keys.googleSecret) {
          results.google = { status: 'error', message: 'Credenciais do Google não configuradas no servidor.' };
        } else {
          try {
            const auth = new google.auth.OAuth2(keys.googleId, keys.googleSecret);
            auth.setCredentials(account.tokens);
            const calendar = google.calendar({ version: 'v3', auth });

            const startDateTime = event.start;
            const endDateTime = event.end;
            const timeZone = 'America/Sao_Paulo';

            const requestBody: any = {
              summary: event.title || 'Sem título',
              description: event.description,
              start: {
                dateTime:
                  startDateTime.includes(':') && startDateTime.split(':').length === 2
                    ? `${startDateTime}:00`
                    : startDateTime,
                timeZone:
                  startDateTime.includes('Z') || startDateTime.match(/[+-]\d{2}:?\d{2}$/) ? undefined : timeZone,
              },
              end: {
                dateTime:
                  endDateTime.includes(':') && endDateTime.split(':').length === 2 ? `${endDateTime}:00` : endDateTime,
                timeZone: endDateTime.includes('Z') || endDateTime.match(/[+-]\d{2}:?\d{2}$/) ? undefined : timeZone,
              },
              location: event.address,
            };

            if (event.isRecurrent && event.recurrenceType) {
              const freqMap: Record<string, string> = {
                daily: 'DAILY',
                weekly: 'WEEKLY',
                monthly: 'MONTHLY',
                yearly: 'YEARLY',
              };
              const freq = freqMap[event.recurrenceType];
              if (freq) {
                let rrule = `RRULE:FREQ=${freq}`;
                if (event.recurrenceUntil) {
                  const until = event.recurrenceUntil.replace(/-/g, '') + 'T235959Z';
                  rrule += `;UNTIL=${until}`;
                }
                requestBody.recurrence = [rrule];
              }
            }

            if (event.hasReminder && event.reminderMinutes !== undefined) {
              requestBody.reminders = {
                useDefault: false,
                overrides: [{ method: 'popup', minutes: event.reminderMinutes }],
              };
            }

            const insertRes = await calendar.events.insert({
              calendarId: platforms.googleCalendarId || 'primary',
              requestBody,
            });

            results.google = {
              status: 'success',
              id: insertRes.data.id,
              link: insertRes.data.htmlLink,
            };
          } catch (error: any) {
            const errorData = error.response?.data || {};
            let friendlyMessage = error.message;
            if (errorData.error === 'invalid_client') {
              friendlyMessage =
                'Erro nas credenciais: O Client ID ou Secret do Google está incorreto ou foi excluído. Verifique a aba API nas Configurações.';
            } else if (errorData.error === 'invalid_grant') {
              friendlyMessage =
                'Acesso expirado ou revogado. Por favor, desconecte e conecte sua conta Google novamente nas Configurações.';
            } else if (errorData.error?.message) {
              friendlyMessage = errorData.error.message;
            }
            results.google = { status: 'error', message: friendlyMessage, raw: errorData };
          }
        }
      }
    }

    res.json(results);
  });

  // Check connection status
  app.get('/api/auth/status', (req, res) => {
    const keys = getKeys();
    const googleAccounts = (req.session as any).googleAccounts || [];
    res.json({
      google: googleAccounts.length > 0,
      googleAccounts: googleAccounts.map((a: any) => a.email),
      storageMode: isVercel ? 'vercel' : 'local',
      config: {
        google:
          isValidGoogleId(keys.googleId) &&
          isValidGoogleSecret(keys.googleSecret, keys.mapsKey),
        googleId: keys.googleId || '',
        hasGoogleSecret: !!keys.googleSecret,
        hasInvalidGoogleSecret:
          !!keys.googleSecret && !isValidGoogleSecret(keys.googleSecret, keys.mapsKey),
        maps: !!keys.mapsKey,
        mapsKey: keys.mapsKey || '',
      },
    });
  });

  // Save Config Keys
  app.post('/api/config/keys', (req, res) => {
    if (!isSameOriginRequest(req)) {
      return res.status(403).json({ error: 'Origem da requisição não permitida.' });
    }
    try {
      const { googleId, googleSecret, mapsKey } = req.body || {};

      let secrets: Record<string, string> = {};
      if (fs.existsSync(SECRETS_FILE)) {
        try {
          secrets = JSON.parse(fs.readFileSync(SECRETS_FILE, 'utf8'));
        } catch {
          secrets = {};
        }
      }

      const nextMapsKey = typeof mapsKey === 'string' ? mapsKey.trim() : secrets.GOOGLE_MAPS_PLATFORM_KEY;

      if (typeof googleId === 'string') {
        const cleanId = googleId.trim();
        if (cleanId && (!cleanId.endsWith('.apps.googleusercontent.com') || /\s/.test(cleanId))) {
          return res.status(400).json({
            error: 'O OAuth Client ID deve terminar com ".apps.googleusercontent.com" (não cole a URL de redirecionamento).',
          });
        }
        secrets.GOOGLE_CLIENT_ID = cleanId;
      }
      if (typeof googleSecret === 'string' && googleSecret.trim().length > 0) {
        const cleanSecret = googleSecret.trim();
        if (/^https?:\/\//i.test(cleanSecret)) {
          return res.status(400).json({
            error: 'O OAuth Client Secret não pode ser uma URL. Cole a chave secreta gerada no Google Cloud Console.',
          });
        }
        if (/^AIza/i.test(cleanSecret) || (nextMapsKey && cleanSecret === nextMapsKey)) {
          return res.status(400).json({
            error:
              'Você colou a chave do Google Maps ("AIza...") no campo OAuth Client Secret. Cole a chave secreta do cliente OAuth (normalmente começa com "GOCSPX-").',
          });
        }
        secrets.GOOGLE_CLIENT_SECRET = cleanSecret;
      }
      if (typeof mapsKey === 'string') secrets.GOOGLE_MAPS_PLATFORM_KEY = nextMapsKey || '';

      fs.writeFileSync(SECRETS_FILE, JSON.stringify(secrets, null, 2));
      res.json({ success: true, isEphemeral: isVercel });
    } catch (err: any) {
      console.error('Erro ao salvar chaves:', err);
      res.status(500).json({ error: err?.message || 'Erro interno ao salvar as chaves.' });
    }
  });

  app.post('/api/auth/google/claim', (req, res) => {
    if (!isSameOriginRequest(req)) {
      return res.status(403).json({ error: 'Origem da requisição não permitida.' });
    }
    cleanupExpiredHandoffs();
    const { handoff } = req.body || {};
    if (typeof handoff !== 'string' || !handoff) {
      return res.status(400).json({ error: 'Código de confirmação inválido.' });
    }
    const entry = oauthHandoffs.get(handoff);
    if (!entry || entry.expiresAt <= Date.now()) {
      oauthHandoffs.delete(handoff);
      return res.status(401).json({ error: 'Código de autenticação expirado. Tente conectar novamente.' });
    }
    oauthHandoffs.delete(handoff);

    const accounts = (req.session as any).googleAccounts || [];
    const existingIndex = accounts.findIndex((a: any) => a.email === entry.email);
    if (existingIndex > -1) {
      accounts[existingIndex].tokens = entry.tokens;
    } else {
      accounts.push({ email: entry.email, tokens: entry.tokens });
    }
    (req.session as any).googleAccounts = accounts;
    res.json({ success: true, email: entry.email });
  });

  app.post('/api/auth/google/logout', (req, res) => {
    if (!isSameOriginRequest(req)) {
      return res.status(403).json({ error: 'Origem da requisição não permitida.' });
    }
    const { email } = req.body || {};
    let accounts = (req.session as any).googleAccounts || [];
    if (typeof email === 'string' && email) {
      accounts = accounts.filter((a: any) => a.email !== email);
    } else {
      accounts = [];
    }
    (req.session as any).googleAccounts = accounts;
    res.json({ success: true });
  });

  // --- DELETE SYNC ENDPOINT ---
  app.post('/api/sync/calendar/delete', async (req, res) => {
    if (!isSameOriginRequest(req)) {
      return res.status(403).json({ error: 'Origem da requisição não permitida.' });
    }
    const { googleEventId, email, calendarId } = req.body || {};
    const keys = getKeys();

    if (!googleEventId || !email) {
      return res.status(400).json({ error: 'ID do evento ou e-mail faltando.' });
    }

    const accounts = (req.session as any).googleAccounts || [];
    const account = accounts.find((a: any) => a.email === email);

    if (!account) {
      return res.status(401).json({ error: 'Conta Google não encontrada no sistema.' });
    }

    if (!keys.googleId || !keys.googleSecret) {
      return res.status(500).json({ error: 'Credenciais do Google não configuradas no servidor.' });
    }

    try {
      const auth = new google.auth.OAuth2(keys.googleId, keys.googleSecret);
      auth.setCredentials(account.tokens);
      const calendar = google.calendar({ version: 'v3', auth });

      await calendar.events.delete({
        calendarId: calendarId || 'primary',
        eventId: googleEventId,
      });

      res.json({ success: true });
    } catch (error: any) {
      if (error.response?.status === 404) {
        return res.json({ success: true, note: 'Event already gone from Google' });
      }
      res.status(500).json({
        error: error.response?.data?.error?.message || error.message,
        details: error.response?.data?.error || error,
      });
    }
  });

  // --- GMAIL SEND ENDPOINT ---
  app.post('/api/email/send', async (req, res) => {
    if (!isSameOriginRequest(req)) {
      return res.status(403).json({ error: 'Origem da requisição não permitida.' });
    }
    const { from, to, subject, body } = req.body || {};
    const keys = getKeys();

    if (!from || !to || !subject || !body) {
      return res.status(400).json({ error: 'Campos obrigatórios faltando (from, to, subject, body).' });
    }

    const accounts = (req.session as any).googleAccounts || [];
    const account = accounts.find((a: any) => a.email === from);

    if (!account) {
      return res
        .status(401)
        .json({ error: `A conta ${from} não está conectada. Por favor, conecte-a em Configurações.` });
    }

    if (!keys.googleId || !keys.googleSecret) {
      return res.status(500).json({ error: 'Credenciais do Google não configuradas no servidor.' });
    }

    try {
      const auth = new google.auth.OAuth2(keys.googleId, keys.googleSecret);
      auth.setCredentials(account.tokens);
      const gmail = google.gmail({ version: 'v1', auth });

      const utf8Subject = `=?utf-8?B?${Buffer.from(subject).toString('base64')}?=`;
      const messageParts = [
        `From: "Church Control System" <${from}>`,
        `To: ${to}`,
        `Subject: ${utf8Subject}`,
        'Content-Type: text/html; charset=utf-8',
        'MIME-Version: 1.0',
        `Date: ${new Date().toUTCString()}`,
        '',
        body,
      ];
      const message = messageParts.join('\r\n');

      const encodedMessage = Buffer.from(message, 'utf-8')
        .toString('base64')
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');

      await gmail.users.messages.send({
        userId: 'me',
        requestBody: {
          raw: encodedMessage,
        },
      });

      res.json({ success: true });
    } catch (error: any) {
      res.status(500).json({
        error: error.response?.data?.error?.message || error.message,
        details: error.response?.data?.error,
      });
    }
  });

  return app;
}

let cachedApp: ReturnType<typeof createApiApp> | null = null;

export default function handler(req: any, res: any) {
  if (!cachedApp) {
    cachedApp = createApiApp();
  }
  if (typeof req?.url === 'string') {
    try {
      const urlObj = new URL(req.url, 'http://localhost');
      const rewrittenPath = urlObj.searchParams.get('__vercel_path');
      if (rewrittenPath) {
        urlObj.searchParams.delete('__vercel_path');
        const qs = urlObj.searchParams.toString();
        req.url = `${rewrittenPath}${qs ? `?${qs}` : ''}`;
      }
    } catch {
      // Keep original req.url if parsing fails
    }
  }
  return cachedApp(req, res);
}
