import { fixtures } from './public/fixtures.js';
import webpush from 'web-push';
const {
  VAPID_PUBLIC_KEY,
  VAPID_PRIVATE_KEY,
  VAPID_CONTACT
} = process.env;
export const pushKey = VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY && VAPID_CONTACT ? VAPID_PUBLIC_KEY : '';
if (pushKey) webpush.setVapidDetails(VAPID_CONTACT, pushKey, VAPID_PRIVATE_KEY);
export function validSubscription(sub) {
  try {
    const u = new URL(sub.endpoint);
    const provider = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com'].includes(u.hostname) || u.hostname.endsWith('.notify.windows.com');
    return provider && u.protocol === 'https:' && !u.port && !u.username && !u.password && Buffer.from(sub.keys.auth, 'base64url').length === 16 && Buffer.from(sub.keys.p256dh, 'base64url').length === 65;
  } catch {
    return false;
  }
}
export async function notifyWicket(db, b) {
  if (!pushKey) return;
  const [a, c] = fixtures[b.matchId];
  const result = b.runs >= b.target ? c + ' won' : b.runs === b.target - 1 ? 'Tie' : a + ' won';
  const payload = JSON.stringify({
    match: b.matchId,
    seq: b.seq,
    title: b.finished ? 'Final result' : 'Wicket',
    text: b.finished ? result + ' · ' + a + ' ' + (b.firstScore?.join('/') || b.target - 1) + ' · ' + c + ' ' + b.runs + '/' + b.wickets : a + ' v ' + c + ' · ' + b.battingTeam + ' ' + b.runs + '/' + b.wickets + ' · ' + b.commentary
  });
  const pending = db.prepare('SELECT * FROM subscriptions').all();
  async function worker() {
    while (pending.length) {
      const item = pending.pop();
      try {
        const sub = JSON.parse(item.body);
        if (sub.game && sub.game !== b.game) continue;
        if (b.finished ? !sub.results : sub.wickets === false) continue;
        await webpush.sendNotification(sub, payload, {
          TTL: 30,
          timeout: 5000
        });
      } catch (e) {
        if ([404, 410].includes(e.statusCode)) db.prepare('DELETE FROM subscriptions WHERE endpoint=?').run(item.endpoint);
      }
    }
  }
  await Promise.all(Array.from({
    length: 6
  }, worker));
}
