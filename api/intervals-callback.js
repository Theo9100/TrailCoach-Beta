/**
 * Connexion à Intervals.icu par OAuth : retour.
 * Échange le code reçu contre un jeton d'accès, avec le code secret de l'app qui ne quitte jamais
 * le serveur (variable Vercel INTERVALS_CLIENT_SECRET). Le jeton n'est ni stocké ni journalisé ici :
 * il est renvoyé à l'app dans le fragment de l'adresse (#…), qui n'est jamais transmis aux serveurs,
 * puis l'app le garde uniquement dans le navigateur, comme la clé API.
 */
import { redirectUri } from './intervals-login.js';

function back(res, params) {
  res.setHeader('Location', `/#${new URLSearchParams(params).toString()}`);
  res.status(302).end();
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const state = String(req.query.state || '').slice(0, 64);
  const clientId = process.env.INTERVALS_CLIENT_ID;
  const secret = process.env.INTERVALS_CLIENT_SECRET;

  if (req.query.error) {
    back(res, { icu_error: String(req.query.error).slice(0, 80), icu_state: state });
    return;
  }
  const code = String(req.query.code || '');
  if (!code || !clientId || !secret) {
    back(res, { icu_error: !code ? 'missing_code' : 'not_configured', icu_state: state });
    return;
  }

  try {
    const upstream = await fetch('https://intervals.icu/api/oauth/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: secret,
        code,
        grant_type: 'authorization_code',
        redirect_uri: redirectUri(req),
      }).toString(),
    });
    const json = await upstream.json().catch(() => null);
    if (!upstream.ok || !json?.access_token) {
      back(res, { icu_error: `token_${upstream.status}`, icu_state: state });
      return;
    }
    back(res, {
      icu_token: json.access_token,
      icu_athlete: String(json.athlete?.id ?? json.athlete_id ?? ''),
      icu_name: String(json.athlete?.name ?? '').slice(0, 80),
      icu_scope: String(json.scope ?? '').slice(0, 120),
      icu_state: state,
    });
  } catch {
    back(res, { icu_error: 'unreachable', icu_state: state });
  }
}
