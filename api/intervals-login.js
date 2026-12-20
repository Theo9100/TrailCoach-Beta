/**
 * Connexion à Intervals.icu par OAuth : départ.
 * Renvoie l'utilisateur vers la page d'autorisation d'Intervals.icu avec l'ID client de TrailCoach.
 * `?check=1` indique seulement si l'OAuth est configuré (variables Vercel INTERVALS_CLIENT_ID et
 * INTERVALS_CLIENT_SECRET), pour que l'app n'affiche le bouton que lorsqu'il fonctionne.
 */
export const SCOPES = process.env.INTERVALS_SCOPES || 'ACTIVITY:READ,CALENDAR:WRITE';

export function redirectUri(req) {
  if (process.env.INTERVALS_REDIRECT_URI) return process.env.INTERVALS_REDIRECT_URI;
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  const proto = req.headers['x-forwarded-proto'] || 'https';
  return `${proto}://${host}/api/intervals-callback`;
}

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const clientId = process.env.INTERVALS_CLIENT_ID;
  const enabled = !!(clientId && process.env.INTERVALS_CLIENT_SECRET);

  if (req.query.check) {
    res.setHeader('X-TrailCoach-Proxy', '1');
    res.status(200).json({ enabled });
    return;
  }
  if (!enabled) {
    res.status(404).json({ error: 'Connexion Intervals.icu par OAuth non configurée' });
    return;
  }
  const state = String(req.query.state || '');
  if (!/^[A-Za-z0-9_-]{16,64}$/.test(state)) {
    res.status(400).json({ error: 'Paramètre state invalide' });
    return;
  }
  const url = new URL('https://intervals.icu/oauth/authorize');
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri(req));
  url.searchParams.set('scope', SCOPES);
  url.searchParams.set('state', state);
  res.setHeader('Location', url.toString());
  res.status(302).end();
}
