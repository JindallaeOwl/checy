// 모델을 미리 구워 src/generated/models.ts 에 넣는다. 모델 소스를 고쳤으면 다시 실행할 것(테스트가 검사한다).
import { createServer } from 'vite'; import { gzipSync } from 'node:zlib'; import { readFileSync, writeFileSync } from 'node:fs'; import { createHash } from 'node:crypto';
const root = new URL('..', import.meta.url), src = ['src/scene/table.ts', 'src/model/sdf.ts', 'src/render/noise.ts', 'src/king/body.ts', 'src/king/garments.ts', 'src/king/mask.ts', 'src/king/solids.ts', 'src/scene/pieces.ts', 'src/scene/things.ts', 'src/scene/peak.ts', 'src/hand/rig.ts', 'src/hand/hand.ts'];
const hash = createHash('sha1').update(src.map((f) => readFileSync(new URL(f, root), 'utf8')).join('')).digest('hex');
const out = (b) => writeFileSync(new URL('src/generated/models.ts', root), `// tools/bake-models.mjs 가 만든 파일. 직접 고치지 말 것.\nexport const MODEL_HASH = '${hash}';\nexport const MODELS = '${b}';\n`);
const v = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
const st = await v.ssrLoadModule('/src/model/store.ts'), pr = await v.ssrLoadModule('/src/scene/props.ts');
st.recorder.on = new Map(); pr.makeProps(); (await v.ssrLoadModule('/src/king/solids.ts')).makeSolids(); (await v.ssrLoadModule('/src/scene/pieces.ts')).makePieces(); (await v.ssrLoadModule('/src/scene/things.ts')).makeThings(); (await v.ssrLoadModule('/src/scene/peak.ts')).makePeak(); { const h = await v.ssrLoadModule('/src/hand/hand.ts'); h.armModel(h.KINGARM); } const raw = st.encode(st.recorder.on), z = gzipSync(raw, { level: 9 }); out(z.toString('base64'));
console.log(st.recorder.on.size, 'models', raw.length, '->', z.length, 'bytes'); await v.close();
