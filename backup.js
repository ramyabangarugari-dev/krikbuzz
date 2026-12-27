import { DatabaseSync, backup } from 'node:sqlite'
import { mkdir, rename, readdir, rm } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import {fixtures} from './public/fixtures.js'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
export async function snapshot(db, dir) {
  await mkdir(dir, { recursive: true, mode: 0o700 })
  const dest = join(dir, 'match-' + Date.now() + '.db')
  await backup(db, dest + '.part')
  const copy = new DatabaseSync(dest + '.part', { readOnly: true })
  try {
    if (copy.prepare('PRAGMA quick_check').get().quick_check !== 'ok')
      throw Error('Damaged snapshot')
  } finally {
    copy.close()
  }
  await rename(dest + '.part', dest)
  const files = (await readdir(dir))
    .filter((f) => /^match-\d+\.db$/.test(f))
    .sort()
  for (const name of files.slice(0, -7)) await rm(join(dir, name))
  return dest
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const base = process.env.DB_PATH || 'krikbuzz.db'
  for(const id of Object.keys(fixtures)){
    const path = id==='demo'?base:base+'.'+id
    if(id!=='demo'&&!existsSync(path))continue
    const db = new DatabaseSync(path,{readOnly:true})
    try{
      console.log(await snapshot(db,join(process.env.BACKUP_DIR||'backups',id)))
    }finally{db.close()}
  }
}
