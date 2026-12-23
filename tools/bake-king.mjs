// 왕의 옷 상태, 차폐, 얼굴 명암을 구워 src/generated/king.ts 에 넣는다. 인자: 천 격자 간격(m)
import { createServer } from 'vite'; import { gzipSync } from 'node:zlib'; import { readFileSync, writeFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
const root = new URL('..', import.meta.url), src = ['body', 'cloth', 'garments', 'drape', 'mask', 'solids', 'bake', 'coat-drape'].map((n) => `src/king/${n}.ts`), h = +process.argv[2] || 0.0125;
const v = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
const hash = createHash('sha1').update(src.map((f) => readFileSync(new URL(f, root), 'utf8')).join('')).digest('hex');
const st = await v.ssrLoadModule('/src/model/store.ts'), bk = await v.ssrLoadModule('/src/king/bake.ts');
await st.loadBlobs((await v.ssrLoadModule('/src/king/coat-drape.ts')).COAT_DRAPE); const B = (n, A) => new A(st.blobs.get(n).slice().buffer);
const b = bk.bakeKing(h, console.log, { pos: B('c_pos', Int16Array), uv: B('c_uv', Int16Array), pan: B('c_pan', Uint8Array), tri: B('c_tri', Uint16Array) }), raw = st.encodeBlobs(b), z = gzipSync(raw, { level: 9 });
writeFileSync(new URL('src/generated/king.ts', root), `// tools/bake-king.mjs 가 만든 파일. 직접 고치지 말 것.\nexport const KING_HASH = '${hash}';\nexport const KING = '${z.toString('base64')}';\n`);
console.log('king', raw.length, '->', z.length); await v.close();
