// 그림자에만 쓰는 가벼운 삼각형 목록을 src/generated/shade.ts 에 넣는다. 모델을 다시 구웠거나 lite.ts 를 고쳤으면 다시 실행할 것(테스트가 검사한다).
import { createServer } from 'vite'; import { gzipSync } from 'node:zlib'; import { readFileSync, writeFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
const root = new URL('..', import.meta.url), v = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
const st = await v.ssrLoadModule('/src/model/store.ts'), { lite, TOL } = await v.ssrLoadModule('/src/model/lite.ts'), { MODELS, MODEL_HASH } = await v.ssrLoadModule('/src/generated/models.ts'); await st.loadModels(MODELS);
const all = new Map(); let was = 0, now = 0;
for (const [n, g] of st.baked) { if (/^(shard|drift|legs|iron|k_studs|k_brazier|k_coal)/.test(n) || !g.index || g.index.count < 1500) continue; /* 파편은 이미 가볍고 화로는 그림자가 없고 나머지는 한 번만 그린다 */ const x = lite(g.attributes.position.array, g.index.array, TOL); if (x.length > g.index.count * 0.6) continue; all.set(n, x); was += g.index.count / 3; now += x.length / 3; }
const raw = st.encodeShades(all), z = gzipSync(raw, { level: 9 }), hash = createHash('sha1').update(MODEL_HASH + readFileSync(new URL('src/model/lite.ts', root), 'utf8')).digest('hex');
writeFileSync(new URL('src/generated/shade.ts', root), `// tools/bake-shade.mjs 가 만든 파일. 직접 고치지 말 것.\nexport const SHADE_HASH = '${hash}';\nexport const SHADES = '${z.toString('base64')}';\n`);
console.log(all.size, 'models', was, '->', now, 'triangles', raw.length, '->', z.length, 'bytes'); await v.close();
