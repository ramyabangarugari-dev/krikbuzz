// Only the computer's operator can run this command. No public admin signup.
import { DatabaseSync } from 'node:sqlite'
const db = new DatabaseSync(process.env.DB_PATH || 'krikbuzz.db')
const email = process.argv[2]?.trim().toLowerCase()
if (!email) throw Error('Usage: node admin.js your-account@example.org')
const r = db.prepare("UPDATE users SET role='admin' WHERE email=?").run(email)
if (!r.changes) throw Error('Sign up first and verify the email spelling.')
db.prepare(
  'DELETE FROM sessions WHERE uid=(SELECT id FROM users WHERE email=?)',
).run(email)
console.log('Admin role saved. Sign in again.')
