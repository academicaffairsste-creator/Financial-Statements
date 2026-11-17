// Test lõi Financial Statement: đọc file, chọn bảng, kiểm tra dữ liệu, công thức (đối chiếu số trong Excel mẫu), token số, script SKILL, evaluator
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), cp = require('node:child_process');
const XLSX = require('xlsx');
const P = require('../lib/fs-parse.js'), V = require('../lib/fs-validate.js'), C = require('../lib/fs-calc.js'), T = require('../lib/fs-tokens.js'), S = require('../lib/fs-store.js'), EV = require('../lib/evaluator.js');

const ROOT = path.resolve(__dirname, '..');
const SAMPLE = path.join(ROOT, 'data', 'Financial Statements 1.xlsx');
const hasSample = fs.existsSync(SAMPLE);
const skipNoSample = hasSample ? false : 'thiếu data/Financial Statements 1.xlsx';
function loadSample() {
  const buf = fs.readFileSync(SAMPLE), c = P.detectCandidates(buf, SAMPLE), st = {};
  for (const k of ['bs', 'cf', 'pnl']) { const s = P.parseStatement(buf, SAMPLE, P.bestFor(c, k)); s.kind = k; s.map = P.mapKeys(k, s.rows); st[k] = s; }
  return { buf, cands: c, st };
}
const near = (a, b, tol = 1e-9) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);

test('File nhiều sheet/bảng: liệt kê ứng viên, đề xuất đúng sheet BS/CF/PnL, đánh dấu bảng tính sẵn', { skip: skipNoSample }, () => {
  const { cands } = loadSample();
  assert.ok(cands.length > 1, 'phải có nhiều hơn 1 bảng để hiện hộp chọn');
  assert.strictEqual(P.bestFor(cands, 'bs').sheet, 'BS'); assert.strictEqual(P.bestFor(cands, 'cf').sheet, 'CF'); assert.strictEqual(P.bestFor(cands, 'pnl').sheet, 'PnL');
  const ratio = cands.find((c) => c.sheet === 'Ratio'); assert.ok(ratio && ratio.calculated, 'sheet Ratio là bảng công thức');
});

test('File 1 sheet 1 bảng: chỉ có 1 ứng viên (không cần hỏi chọn)', () => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['Đơn vị: triệu VNĐ'], ['', 2019, 2020, 2021], ['Doanh số', 10, 20, 30], ['Giá vốn', -5, -10, -15], ['Lãi gộp', 5, 10, 15]]), 'KQKD');
  const buf = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' });
  const c = P.detectCandidates(buf, 'a.xlsx'); assert.strictEqual(c.length, 1);
  const st = P.parseStatement(buf, 'a.xlsx', c[0]); assert.strictEqual(st.periods.length, 3); assert.strictEqual(st.unit, 'triệu VNĐ');
});

test('1 sheet chứa nhiều khối (cách nhau ≥2 dòng trống): mỗi khối là một ứng viên', () => {
  const wb = XLSX.utils.book_new();
  const A = [['', 2019, 2020], ['Doanh số', 1, 2], ['Giá vốn', -1, -1], ['Lãi gộp', 0, 1], [], [], ['', 2019, 2020], ['Tổng tài sản', 5, 6], ['Nợ phải trả', 2, 3], ['Vốn chủ sở hữu', 3, 3]];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(A), 'All');
  assert.strictEqual(P.detectCandidates(XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }), 'b.xlsx').length, 2);
});

test('Công thức khớp từng chữ số với Excel mẫu (Ratio 2012, DuPont 2015, FSR)', { skip: skipNoSample }, () => {
  const { st } = loadSample(); const c = C.compute(st, {});
  const v = (id, y) => c.ratios.find((r) => r.id === id).values[c.periods.indexOf(String(y))];
  near(v('nwc', 2012), -450936); near(v('current_ratio', 2012), 0.8217877423941768); near(v('interest_cover', 2012), 1.0217226558081665);
  near(v('ar_turn', 2012), 4.247692130253784); near(v('dso', 2012), 84.75190502530403); near(v('inv_turn', 2012), 26.33170811652395); near(v('dio', 2012), 13.671729855386367);
  near(v('debt_ratio', 2012), 0.7936793793348964); near(v('ros', 2012), 0.0014093563871895706); near(v('gross_margin', 2012), 0.11569656457914237); near(v('roa', 2012), 0.0005495220242125184); near(v('roe', 2012), 0.002763465915784797);
  near(v('cfo_to_rev', 2012), 0.22534786720641237); near(v('fcf', 2012), 1154825); near(v('fcf_rate', 2012), 0.9401761937365821);
  near(v('dp_roe3', 2015), 0.25326900008896136); near(v('dp_roe5', 2015), 0.2532690000889614); near(v('ar_sales', 2015), 0.23421331766486295);
  assert.strictEqual(v('roe', 2007), null, 'kỳ đầu không có số dư bình quân → để trống, không điền 0');
});

test('Kiểm tra dữ liệu: phát hiện lỗi thật của file mẫu (CF 2018) và sửa xong thì hết lỗi', { skip: skipNoSample }, () => {
  const { st } = loadSample(); let r = V.validateAll(st);
  const e = r.issues.cf.find((i) => i.code === 'end' && i.sev === 'error'); assert.ok(e, 'phải báo CF 2018 tiền đầu kỳ + lưu chuyển ≠ tiền cuối kỳ'); assert.ok(e.cells.length >= 3);
  const c18 = st.cf.periods.findIndex((p) => p.label === '2018'); st.cf.rows[st.cf.map.fx].values[c18] = 0;
  r = V.validateAll(st); assert.strictEqual(r.errors, 0);
});

test('Kiểm tra dữ liệu: bảng cân đối lệch, ô không phải số, thiếu dòng, lệch tiền BS–CF', { skip: skipNoSample }, () => {
  const { st } = loadSample(); const c = st.bs.periods.length - 1;
  st.bs.rows[st.bs.map.ta].values[c] += 200000;               // tổng tài sản lệch
  st.bs.rows[st.bs.map.cash].values[c] = { raw: 'n/a' };     // ô chữ
  let r = V.validateAll(st).issues.bs;
  assert.ok(r.some((i) => i.code === 'balance')); assert.ok(r.some((i) => i.code === 'ta-split')); assert.ok(r.some((i) => i.code === 'not-number'));
  st.bs.rows[st.bs.map.cash].values[c] = 999; r = V.validateAll(st);
  assert.ok(r.issues.cf.some((i) => i.code === 'cash-tie'), 'đối chiếu chéo tiền CF với BS');
  const { ta, ...rest } = st.bs.map; st.bs.rows[st.bs.map.ta].label = 'Dòng lạ'; assert.ok(V.validateAll(st).issues.bs.some((i) => i.code === 'missing-item'));
});

test('Token số: thay bằng số do code tính, token sai được báo', { skip: skipNoSample }, () => {
  const { st } = loadSample(); const c = C.compute(st, {}); const code = (id) => c.ratios.find((r) => r.id === id).code;
  const r = T.resolve(`ROE {${code('roe')}} trước đó {${code('roe')}:prev}; tài sản {bs.ta@2012}; ma {M999}`, c);
  assert.match(r.text, /ROE .*% \(M\d+\)/); assert.match(r.text, /13\.486\.049/); assert.deepStrictEqual(r.bad, ['{M999}']);
});

test('Số xuất từ model không hợp lệ không làm hỏng: chuẩn hóa ô sửa tay', () => {
  const st = S.normalizeEdit({ periods: [{ label: '2019' }, { label: '2020' }], rows: [{ label: 'A', values: ['1.234,5', ''] }, { label: 'B', values: ['abc', 3] }], unit: ' triệu ' });
  assert.strictEqual(st.rows[0].values[0], 1234.5); assert.strictEqual(st.rows[0].values[1], null); assert.deepStrictEqual(st.rows[1].values[0], { raw: 'abc' }); assert.strictEqual(st.unit, 'triệu'); assert.strictEqual(st.periods[0].year, 2019);
});

function makeRunDir() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fsa-test-')); const { st } = loadSample();
  for (const k of ['bs', 'cf', 'pnl']) S.save(dir, k, st[k]);
  fs.writeFileSync(path.join(dir, 'run.json'), JSON.stringify({ id: 't', form: { company: { name: 'Công ty Test', ticker: 'TST' } }, stages: [] }));
  return dir;
}
const runScript = (skill, which, dir, stageDir) => cp.spawnSync(process.execPath, [path.join(ROOT, 'skills', skill, 'scripts', which + '.js'), dir, stageDir], { encoding: 'utf8', env: { ...process.env, BIE_ROOT: ROOT } });

test('Script pre/post của chặng Balance Sheet: in số liệu có mã M#, thay token, cảnh báo mã lạ', { skip: skipNoSample }, () => {
  const dir = makeRunDir(), sd = path.join(dir, '02-balance-sheet'); fs.mkdirSync(sd, { recursive: true });
  const pre = runScript('02-balance-sheet', 'pre', dir, sd); assert.strictEqual(pre.status, 0, pre.stderr);
  assert.match(pre.stdout, /Hệ số thanh toán hiện hành/); assert.match(pre.stdout, /\| M\d+ \|/); assert.ok(fs.existsSync(path.join(sd, 'metrics.json'))); assert.ok(fs.existsSync(path.join(sd, 'data-checks.json')));
  const code = JSON.parse(fs.readFileSync(path.join(sd, 'metrics.json'), 'utf8')).ratios.find((r) => r.id === 'current_ratio').code;
  fs.writeFileSync(path.join(sd, 'result.md'), `# BS\nHệ số {${code}} và mã lạ M999 và {M888}.`);
  const post = runScript('02-balance-sheet', 'post', dir, sd); assert.strictEqual(post.status, 0, post.stderr);
  const out = fs.readFileSync(path.join(sd, 'result.md'), 'utf8'); assert.match(out, /\dx \(M\d+\)/); assert.match(out, /Kiểm tra tự động/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('Chặng báo cáo: post chốt nội dung (số lấy từ code); xuất theo MẪU đã chọn, xem trước 2–4 trang', { skip: skipNoSample }, async () => {
  const dir = makeRunDir(), sd = path.join(dir, '05-owner-report'); fs.mkdirSync(sd, { recursive: true });
  const pre = runScript('05-owner-report', 'pre', dir, sd); assert.strictEqual(pre.status, 0, pre.stderr); assert.match(pre.stdout, /Danh mục biểu đồ/);
  const m = JSON.parse(fs.readFileSync(path.join(sd, 'metrics.json'), 'utf8')); const cd = (id) => m.ratios.find((r) => r.id === id).code;
  fs.writeFileSync(path.join(sd, 'options.json'), JSON.stringify({ formats: ['pptx'] }));
  fs.writeFileSync(path.join(sd, 'report.json'), JSON.stringify({ audience: 'owner', title: 'T', headline: `ROE {${cd('roe')}}`, kpis: [{ code: cd('roe') }, { code: cd('current_ratio') }], sections: [{ title: 'S1', message: `ROE {${cd('roe')}}`, chart: 'rev_ni', bullets: ['x'] }, { title: 'S2', message: 'm', chart: 'nope', bullets: [] }], risks: [{ text: 'r', level: 'high', codes: [cd('roe')] }], actions: [{ text: 'a', why: 'w', priority: '1' }], assumptions: ['g'] }));
  fs.writeFileSync(path.join(sd, 'result.md'), '# ok');
  const post = runScript('05-owner-report', 'post', dir, sd); assert.strictEqual(post.status, 0, post.stderr + post.stdout);
  assert.ok(fs.existsSync(path.join(sd, 'report.resolved.json'))); assert.ok(!fs.existsSync(path.join(sd, 'Bao-cao-Chu-doanh-nghiep.pptx')), 'post chỉ chốt nội dung — file xuất chỉ dựng khi người dùng bấm Xuất');
  const FR = require('../lib/fs-report.js');
  assert.deepStrictEqual(FR.listThemes().map((t) => t.id), ['navy', 'noir', 'sun']);
  const pv = (t, n) => FR.previewHtml(dir, sd, 'owner', t, n);
  assert.strictEqual((pv('navy', 2).match(/<section class="page/g) || []).length, 2); assert.strictEqual((pv('navy', 4).match(/<section class="page/g) || []).length, 4);
  assert.match(pv('noir', 3), /class="t-noir pv"/); assert.match(pv('sun', 3), /--cv:#FFE600/); assert.match(pv('navy', 3), /--ac:#3DD68C/); assert.match(pv('noir', 3), /--ac:#E8742A/);
  const ex = await FR.exportReport(dir, sd, 'owner', 'noir', ['pptx']); assert.deepStrictEqual(ex.errors, []); assert.strictEqual(ex.theme, 'noir');
  assert.ok(fs.existsSync(path.join(sd, 'Bao-cao-Chu-doanh-nghiep.pptx'))); assert.ok(!fs.existsSync(path.join(sd, 'Bao-cao-Chu-doanh-nghiep.pdf')), 'chỉ chọn pptx thì không dựng pdf');
  const html = fs.readFileSync(path.join(sd, 'Bao-cao-Chu-doanh-nghiep.html'), 'utf8'); assert.match(html, /<svg/); assert.match(html, /t-noir/); assert.doesNotMatch(html, /\{M\d+/);
  const r = JSON.parse(fs.readFileSync(path.join(sd, 'report-build.json'), 'utf8')); assert.deepStrictEqual(r.missingCharts, ['nope']);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('Script chặng báo cáo: thiếu report.json → lỗi rõ ràng (chặng báo lỗi)', { skip: skipNoSample }, () => {
  const dir = makeRunDir(), sd = path.join(dir, '06-investor-report'); fs.mkdirSync(sd, { recursive: true });
  const post = runScript('06-investor-report', 'post', dir, sd); assert.notStrictEqual(post.status, 0); assert.match(post.stderr, /report\.json/); fs.rmSync(dir, { recursive: true, force: true });
});

test('Mỗi SKILL có đủ cấu trúc bắt buộc và evaluator.md với AC hợp lệ (≥5 AC, ≥3 critical)', () => {
  const ids = ['01-company', '02-balance-sheet', '03-cash-flow', '04-pnl', '05-owner-report', '06-investor-report'];
  for (const s of ids) {
    const d = path.join(ROOT, 'skills', s);
    for (const f of ['SKILL.md', 'references', 'assets', 'scripts']) assert.ok(fs.existsSync(path.join(d, f)), `${s}: thiếu ${f}`);
    assert.match(fs.readFileSync(path.join(d, 'SKILL.md'), 'utf8'), /^---\r?\nname: .+\r?\ntitle: .+\r?\ndescription: .+/m, s + ': frontmatter');
    const ac = EV.loadAC(path.join(ROOT, 'skills'), s);
    assert.ok(ac.length >= 5, s + ': AC=' + ac.length); assert.ok(ac.filter((c) => c.critical).length >= 3, s + ': thiếu AC critical'); assert.strictEqual(new Set(ac.map((c) => c.id)).size, ac.length);
  }
});

const AC = [{ id: 'AC1', critical: true, text: 'a' }, { id: 'AC2', critical: true, text: 'b' }, { id: 'AC3', critical: false, text: 'c' }];
test('Evaluator: verdict do code quyết định từ AC critical', () => {
  assert.strictEqual(EV.parseVerdict('{"verdict":"FAIL","score":88,"criteria":[{"id":"AC1","pass":true},{"id":"AC2","pass":true},{"id":"AC3","pass":false}]}', AC).verdict, 'PASS');
  const f = EV.parseVerdict('{"score":40,"criteria":[{"id":"AC1","pass":true},{"id":"AC2","pass":false,"note":"bịa số"}]}', AC);
  assert.strictEqual(f.verdict, 'FAIL'); assert.deepStrictEqual(f.failedCritical, ['AC2']); assert.strictEqual(EV.parseVerdict('không phải json', AC).verdict, 'ERROR');
});

// ---- tích hợp: server MOCK, toàn luồng + nhánh chọn đối tượng ----
test('Tích hợp (MOCK): tải 3 file → chọn bảng → sửa → chạy 4 chặng → dừng chờ chọn đối tượng → tạo 2 báo cáo lần lượt', { skip: skipNoSample, timeout: 120000 }, async () => {
  const port = 6800 + Math.floor(Math.random() * 150);
  const srv = cp.spawn(process.execPath, [path.join(ROOT, 'server.js')], { env: { ...process.env, PORT: String(port), BIE_MOCK: '1' }, stdio: 'ignore', cwd: ROOT });
  const B = `http://localhost:${port}`; const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const j = async (u, o) => { const r = await fetch(B + u, o); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(u + ' ' + r.status + ' ' + (d.error || '')); return d; };
  const post = (u, b) => j(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(b) });
  let runId;
  try {
    for (let i = 0; i < 40; i++) { try { await fetch(B + '/api/meta'); break; } catch { await sleep(250); } }
    const meta = await j('/api/meta'); assert.strictEqual(meta.stages.length, 6); assert.strictEqual(meta.flowEnd, 3);
    runId = (await post('/api/runs', {})).runId;
    for (const k of ['bs', 'cf', 'pnl']) {
      const fd = new FormData(); fd.append('file', new Blob([fs.readFileSync(SAMPLE)]), 'Financial Statements 1.xlsx');
      const u = await j(`/api/runs/${runId}/fs/${k}/file`, { method: 'POST', body: fd }); assert.ok(u.needPick, 'file nhiều bảng phải bắt chọn');
      await post(`/api/runs/${runId}/fs/${k}/select`, { candidateId: u.suggested });
    }
    const cf = await j(`/api/runs/${runId}/fs/cf`); assert.ok(cf.issues.some((i) => i.sev === 'error'));
    const c18 = cf.statement.periods.findIndex((p) => p.label === '2018'); cf.statement.rows[cf.keys.fx].values[c18] = 0;
    const fixed = await j(`/api/runs/${runId}/fs/cf`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ statement: cf.statement }) }); assert.strictEqual(fixed.errors, 0);
    await assert.rejects(post(`/api/runs/${runId}/report`, { audience: 'owner', formats: ['pdf'] }), /4 chặng đầu/);
    await post(`/api/runs/${runId}/start`, { company: { name: 'Công ty Test' }, gate: { enabled: false } });
    let r; for (let i = 0; i < 80; i++) { r = await j('/api/runs/' + runId); if (r.status !== 'running' && r.status !== 'draft') break; await sleep(400); }
    assert.strictEqual(r.status, 'waiting'); assert.strictEqual(r.waitFor, 'audience'); assert.deepStrictEqual(r.stages.map((s) => s.status), ['done', 'done', 'done', 'done', 'pending', 'pending']);
    for (const [aud, idx, last] of [['owner', 4, false], ['investor', 5, true]]) {
      await post(`/api/runs/${runId}/report`, { audience: aud });
      for (let i = 0; i < 80; i++) { r = await j('/api/runs/' + runId); if (r.status !== 'running') break; await sleep(500); }
      assert.strictEqual(r.stages[idx].status, 'done', r.stages[idx].error); assert.strictEqual(r.status, last ? 'done' : 'waiting');
      assert.strictEqual(r.reports[aud].status, 'ready'); assert.strictEqual(r.reports[aud].theme, 'navy');
      const pvw = await fetch(`${B}/api/runs/${runId}/report/${aud}/preview?theme=sun&pages=3`); assert.strictEqual(pvw.status, 200); assert.match(await pvw.text(), /t-sun/);
      assert.strictEqual((await fetch(`${B}/api/report-templates/noir/image`)).status, 200);
      const exp = await post(`/api/runs/${runId}/report/${aud}/export`, { theme: 'sun', formats: ['pptx'] }); assert.ok(exp.files.some((f) => /\.pptx$/.test(f)));
      r = await j('/api/runs/' + runId); assert.strictEqual(r.reports[aud].status, 'done'); assert.strictEqual(r.reports[aud].theme, 'sun'); assert.ok(r.stages[idx].files.some((f) => /\.pptx$/.test(f)));
    }
  } finally { srv.kill(); await sleep(1000); if (runId) { try { fs.rmSync(path.join(ROOT, 'output', runId), { recursive: true, force: true, maxRetries: 10, retryDelay: 300 }); } catch {} } }
});
