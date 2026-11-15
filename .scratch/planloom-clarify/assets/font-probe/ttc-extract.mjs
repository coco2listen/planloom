import { readFileSync, writeFileSync } from 'node:fs'
const [src, idx, out] = process.argv.slice(2)
const b = readFileSync(src)
if (b.toString('ascii', 0, 4) !== 'ttcf') throw new Error('not ttc')
const off = b.readUInt32BE(12 + 4 * Number(idx))
const numTables = b.readUInt16BE(off + 4)
const tables = []
for (let i = 0; i < numTables; i++) {
  const r = off + 12 + 16 * i
  tables.push({ tag: b.subarray(r, r + 4), checksum: b.readUInt32BE(r + 4), offset: b.readUInt32BE(r + 8), length: b.readUInt32BE(r + 12) })
}
const headerLen = 12 + 16 * numTables
let pos = headerLen
const chunks = []
for (const t of tables) { t.newOffset = pos; const data = b.subarray(t.offset, t.offset + t.length); const pad = (4 - (t.length % 4)) % 4; chunks.push(data, Buffer.alloc(pad)); pos += t.length + pad }
const head = Buffer.alloc(headerLen)
b.copy(head, 0, off, off + 12)
tables.forEach((t, i) => { const r = 12 + 16 * i; t.tag.copy(head, r); head.writeUInt32BE(t.checksum, r + 4); head.writeUInt32BE(t.newOffset, r + 8); head.writeUInt32BE(t.length, r + 12) })
writeFileSync(out, Buffer.concat([head, ...chunks]))
console.log('wrote', out, pos)
