// FS Analyzer — web app phân tích báo cáo tài chính (Node.js). Khung chạy: Company → Balance Sheet → Cash Flow → P&L → (Chủ doanh nghiệp | Nhà đầu tư)
const express = require('express');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

const PORT = process.env.PORT || 6688;
const ROOT = __dirname;
const OUTPUT = path.join(ROOT, 'output');
const SKILLS = path.join(ROOT, 'skills');
const DOCS = { claude: path.join(ROOT, 'CLAUDE.md'), memory: path.join(ROOT, 'MEMORY.md') };
const SCRATCH = path.join(os.tmpdir(), 'fsa-cli-cwd'); // cwd trung tính cho claude CLI (tránh tự nạp CLAUDE.md lần 2)
fs.mkdirSync(OUTPUT, { recursive: true });
fs.mkdirSync(SCRATCH, { recursive: true });

// 4 chặng chạy tuần tự + 2 nhánh báo cáo (người dùng chọn đối tượng sau khi xong chặng 4)
const STAGES = [
  { id: '01-balance-sheet', name: 'Balance Sheet', en: 'Balance Sheet', kind: 'bs' },
  { id: '02-pnl', name: 'P&L', en: 'P&L', kind: 'pnl' },
  { id: '03-cash-flow', name: 'Cash Flow', en: 'Cash Flow', kind: 'cf' },
  { id: '04-company', name: 'Thông tin công ty', en: 'Company Profile', kind: 'company' },
  { id: '05-analysis', name: 'Phân tích tổng hợp', en: 'Analysis', kind: 'analysis' },
  { id: '06-owner-report', name: 'Báo cáo Chủ doanh nghiệp', en: 'Owner Report', kind: 'report', audience: 'owner' },
  { id: '07-investor-report', name: 'Báo cáo Nhà đầu tư', en: 'Investor Report', kind: 'report', audience: 'investor' },
];
// Luồng: Input → 3 nhánh đọc (BS, P&L, CF — chạy song song) → Company Profile → Analysis → tách 2: báo cáo Chủ doanh nghiệp / Nhà đầu tư.
// Mỗi chặng trong luồng, sau khi chạy xong, chờ người dùng xem lại (Review) và "Chốt" thì chặng kế tiếp mới chạy.
const READ_IDX = [0, 1, 2], COMPANY_IDX = 3, ANALYSIS_IDX = 4;
const FLOW_END = ANALYSIS_IDX;            // chặng cuối trước khi tách 2 báo cáo
const REPORT_IDX = { owner: 5, investor: 6 };
const DEPS = [[], [], [], [0, 1, 2], [0, 1, 2, 3], [0, 1, 2, 3, 4], [0, 1, 2, 3, 4]];   // chặng i đọc kết quả (đã chốt) của những chặng nào
const AUDIENCE_NAME = { owner: 'Chủ doanh nghiệp', investor: 'Nhà đầu tư' };
const MODELS = [
  { id: 'sonnet', label: 'Sonnet (alias mới nhất)' },
  { id: 'opus', label: 'Opus (alias mới nhất)' },
  { id: 'haiku', label: 'Haiku (alias mới nhất)' },
  { id: 'claude-fable-5-2', label: 'Fable 5.2' },
  { id: 'claude-opus-5-5', label: 'Opus 5.5' },
  { id: 'claude-sonnet-5-5', label: 'Sonnet 5.5' },
  { id: 'claude-haiku-5-5', label: 'Haiku 5.5' },
];
const MOCK = process.env.BIE_MOCK === '1';
const CLAUDE = require('./lib/claude-cli.js');   // tìm & gọi Claude Code CLI (PATH, thư mục mặc định, tiện ích VS Code…)
const FS_ = require('./lib/fs-store.js');
const FP = require('./lib/fs-parse.js');
const DOC = require('./lib/doc-read.js');
const FR = require('./lib/fs-report.js');
let LISTEN_PORT = Number(PORT);   // cổng thật sự đang nghe (có thể khác PORT nếu cổng bận)

const app = express();
app.use(express.json({ limit: '25mb' }));
app.use(express.static(path.join(ROOT, 'public')));
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 100 * 1024 * 1024 } });

const rd = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '');
const wr = (p, s) => { fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s, 'utf8'); };
const estTokens = (s) => Math.ceil((s || '').length / 3.6); // ước lượng thô trước khi gọi
const runDir = (id) => path.join(OUTPUT, id);
const live = new Map();   // phiên đang chạy: một đối tượng chung cho luồng chạy và các endpoint (Chốt / Chạy lại)
const loadRun = (id) => { if (live.has(id)) return live.get(id); try { return JSON.parse(rd(path.join(runDir(id), 'run.json'))); } catch { return null; } };
const isCurrentRun = (r) => !!r && (!r.stages || !r.stages.length || r.stages[0].id === '01-balance-sheet');   // phiên cũ (luồng Power BI) vẫn nằm trên đĩa nhưng không hiện trong giao diện mới
const saveRun = (run) => wr(path.join(runDir(run.id), 'run.json'), JSON.stringify(run, null, 2));
const safeId = (s) => /^[\w\-]+$/.test(s);
const readJsonSafe = (p) => { try { return JSON.parse(rd(p)); } catch { return null; } };

// ---------- API: meta / docs ----------
app.get('/api/health', (req, res) => res.json({ claude: CLAUDE.check(req.query.force === '1'), mock: MOCK, platform: process.platform, node: process.version, root: ROOT, port: LISTEN_PORT }));
app.get('/api/meta', (req, res) => res.json({ stages: STAGES, models: MODELS, mock: MOCK, port: LISTEN_PORT, root: ROOT, flowEnd: FLOW_END, flow: { read: READ_IDX, company: COMPANY_IDX, analysis: ANALYSIS_IDX, reports: REPORT_IDX }, steps: STEP_LABELS.map((l) => l.map(([id, label]) => ({ id, label }))), kinds: FS_.KIND_NAME }));

app.get('/api/docs/:k', (req, res) => {
  if (!DOCS[req.params.k]) return res.sendStatus(404);
  res.json({ content: rd(DOCS[req.params.k]) });
});
app.put('/api/docs/:k', (req, res) => {
  if (!DOCS[req.params.k]) return res.sendStatus(404);
  wr(DOCS[req.params.k], String(req.body.content ?? ''));
  res.json({ ok: true });
});

// ---- Skill helpers ----
const AdmZip = require('adm-zip');
process.env.BIE_ROOT = ROOT;
const KB_DIR = path.join(ROOT, 'knowledge-base', 'rulesets');
const TEXT_EXT = /\.(md|txt|json|csv|py|m|pq|dax|yml|yaml|sql|js|ts|tmdl|xml|sh|ps1|html|css|tsv)$/i;
function parseFront(c) {
  const m = c.match(/^---\r?\n([\s\S]*?)\r?\n---/); const o = {};
  if (m) for (const l of m[1].split(/\r?\n/)) { const k = l.match(/^(\w[\w-]*):\s*(.*)$/); if (k) o[k[1]] = k[2].replace(/^["']|["']$/g, ''); }
  return o;
}
function listFiles(dir, base = dir) {
  let out = [];
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out = out.concat(listFiles(p, base));
    else out.push({ path: path.relative(base, p).replace(/\\/g, '/'), size: fs.statSync(p).size });
  }
  return out;
}
function resourceText(id) {
  const dir = path.join(SKILLS, id); let total = 0, out = '', tree = '';
  const files = listFiles(dir).filter((f) => f.path !== 'SKILL.md').sort((a, b) => a.path.localeCompare(b.path));
  for (const f of files) {
    if (/^scripts\//.test(f.path)) { tree += `- ${f.path} (script do server chạy — không nạp mã nguồn vào prompt)\n`; continue; }
    if (!TEXT_EXT.test(f.path)) { tree += `- ${f.path} (${f.size}B, không nạp nội dung: không phải file chữ)\n`; continue; }
    if (f.size > 30000 || total > 110000) { tree += `- ${f.path} (${f.size}B, không nạp nội dung: quá lớn)\n`; continue; }
    const t = rd(path.join(dir, f.path)); total += t.length; tree += `- ${f.path} (đã nạp bên dưới)\n`; out += '\n\n## Tài nguyên: ' + f.path + '\n' + t;
  }
  if (!files.length) return '';
  return '\n\n## Cấu trúc thư mục của SKILL (references/assets/scripts)\nLưu ý: bạn không tự chạy lệnh được. Script pre.js / post.js trong scripts/ (nếu có) do server tự chạy trước / sau lượt trả lời của bạn; chỉ dùng nội dung đã nạp ở dưới.\n' + tree + out;
}
// ---- Kiểm tra SKILL từng chặng: thiếu SKILL thì chặng tương ứng KHÔNG chạy được ----
function skillState(st) {
  const f = path.join(SKILLS, st.id, 'SKILL.md'); let reason = '';
  try {
    if (!fs.existsSync(f)) reason = 'không tìm thấy SKILL.md';
    else { const c = rd(f); if (!c.trim()) reason = 'SKILL.md đang trống'; else if (c.includes('PLACEHOLDER')) reason = 'SKILL mới là mẫu giữ chỗ'; }
  } catch { reason = 'không đọc được SKILL.md'; }
  return { id: st.id, name: st.name, ok: !reason, reason };
}
const skillStatus = () => STAGES.map(skillState);
const missingSkills = (from, to) => skillStatus().filter((s, i) => i >= from && i <= to && !s.ok);
const missingMsg = (arr) => 'Đang thiếu SKILL: ' + arr.map((s) => `"${s.name}" (${s.reason})`).join(', ') + ' — chặng tương ứng không chạy được. Hãy nạp SKILL ở trang Stages & SKILLs.';
const skillInfo = (s) => {
  const dir = path.join(SKILLS, s.id), c = rd(path.join(dir, 'SKILL.md'));
  return { ...s, content: c, tokens: estTokens(c), meta: parseFront(c), files: listFiles(dir), extraTokens: estTokens(resourceText(s.id)) };
};
const cleanRel = (p) => String(p).replace(/\\/g, '/').split('/').filter((x) => x && x !== '.' && x !== '..' && !/^[a-zA-Z]:$/.test(x)).join('/');
const IGNORED = /(^|\/)(node_modules|\.git|__MACOSX|\.DS_Store)(\/|$)/;

app.get('/api/skills', (req, res) => res.json(STAGES.map(skillInfo)));
app.get('/api/skills/status', (req, res) => res.json(skillStatus()));
app.put('/api/skills/:id', (req, res) => {
  if (!STAGES.find((s) => s.id === req.params.id)) return res.sendStatus(404);
  wr(path.join(SKILLS, req.params.id, 'SKILL.md'), String(req.body.content ?? ''));
  res.json({ ok: true });
});
// Kéo thả: .zip/.skill, thư mục (nhiều file kèm đường dẫn tương đối) hoặc 1 file SKILL.md
app.post('/api/skills/:id/upload', upload.array('files', 400), (req, res) => {
  const st = STAGES.find((s) => s.id === req.params.id);
  if (!st) return res.sendStatus(404);
  if (!req.files?.length) return res.status(400).json({ error: 'Chưa có file' });
  try {
    const paths = [].concat(req.body.paths || []);
    const nameOf = (f) => Buffer.from(f.originalname, 'latin1').toString('utf8');
    let entries = [];
    if (req.files.length === 1 && /\.(zip|skill)$/i.test(nameOf(req.files[0]))) {
      const zip = new AdmZip(req.files[0].buffer); let tot = 0;
      for (const z of zip.getEntries()) {
        if (z.isDirectory || IGNORED.test(z.entryName)) continue;
        tot += z.header.size; if (tot > 50 * 1024 * 1024) throw new Error('Gói giải nén quá lớn (>50MB)');
        entries.push({ rel: cleanRel(z.entryName), data: z.getData() });
      }
    } else {
      entries = req.files.map((f, i) => ({ rel: cleanRel(paths[i] || nameOf(f)), data: f.buffer })).filter((e) => e.rel && !IGNORED.test(e.rel));
    }
    let skill = entries.filter((e) => /(^|\/)skill\.md$/i.test(e.rel)).sort((a, b) => a.rel.split('/').length - b.rel.split('/').length)[0];
    if (!skill && entries.length === 1 && /\.(md|txt)$/i.test(entries[0].rel)) { skill = entries[0]; skill.rel = 'SKILL.md'; }
    if (!skill) throw new Error('Không tìm thấy SKILL.md trong những gì bạn thả vào');
    const prefix = skill.rel.includes('/') ? skill.rel.slice(0, skill.rel.lastIndexOf('/') + 1) : '';
    const files = entries.filter((e) => e.rel.startsWith(prefix)).map((e) => ({ rel: /^skill\.md$/i.test(e.rel.slice(prefix.length)) ? 'SKILL.md' : e.rel.slice(prefix.length), data: e.data }));
    const dir = path.join(SKILLS, st.id);
    if (fs.existsSync(dir)) { // sao lưu bản cũ trước khi thay
      const bk = path.join(SKILLS, '_backup', st.id + '-' + Date.now());
      fs.mkdirSync(path.dirname(bk), { recursive: true }); fs.cpSync(dir, bk, { recursive: true }); fs.rmSync(dir, { recursive: true, force: true });
    }
    for (const e of files) { const p = path.join(dir, e.rel); if (!p.startsWith(dir)) continue; fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, e.data); }
    res.json({ ok: true, skill: skillInfo(st), count: files.length });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
// ---------- API: phiên làm việc + dữ liệu đầu vào ----------
const MAX_TEXT = 60000;
const newRunId = () => new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14) + '-' + Math.random().toString(36).slice(2, 6);
const fixName = (f) => Buffer.from(f.originalname, 'latin1').toString('utf8');
const S1 = (v, n = 400) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, n);
const N1 = (v) => { const n = Number(String(v ?? '').replace(/[\s,]/g, '')); return Number.isFinite(n) && n > 0 ? n : null; };
function cleanCompany(c = {}) {
  return {
    name: S1(c.name, 160), ticker: S1(c.ticker, 20).toUpperCase(), industry: S1(c.industry, 160), activity: S1(c.activity, 1500), founded: S1(c.founded, 40), hq: S1(c.hq, 160),
    employees: S1(c.employees, 40), currency: S1(c.currency, 20) || 'VND', basis: S1(c.basis, 40), fyEnd: S1(c.fyEnd, 40), auditor: S1(c.auditor, 120), listed: c.listed === 'unlisted' ? 'unlisted' : 'listed',
    shares: N1(c.shares), sharePrice: N1(c.sharePrice), ownerGoals: S1(c.ownerGoals, 1500), investorGoals: S1(c.investorGoals, 1500), notes: S1(c.notes, 2000), contextFileName: S1(c.contextFileName, 200),
  };
}

app.post('/api/runs', (req, res) => {
  const id = newRunId();
  fs.mkdirSync(path.join(runDir(id), '00-input'), { recursive: true });
  saveRun({ id, status: 'draft', createdAt: new Date().toISOString(), file: '', stages: [] });
  res.json({ runId: id });
});

// Mô tả công ty (file .md/.txt/.docx/.pdf) — không bắt buộc, bổ sung cho form
app.post('/api/runs/:id/files/context', upload.single('file'), async (req, res) => {
  const { id } = req.params; if (!safeId(id) || !loadRun(id)) return res.sendStatus(404);
  if (!req.file) return res.status(400).json({ error: 'Chưa có file' });
  const name = fixName(req.file), ext = path.extname(name).slice(1).toLowerCase();
  if (!['md', 'txt', 'docx', 'pdf'].includes(ext)) return res.status(400).json({ error: 'Mô tả công ty: chỉ nhận .md, .txt, .docx, .pdf' + (ext === 'doc' ? ' (file .doc cũ hãy lưu lại thành .docx)' : '') });
  try {
    let text = (await DOC.extractText(ext, req.file.buffer)).replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
    if (!text) throw new Error('Không đọc được nội dung chữ trong file (PDF dạng ảnh scan?)');
    const truncated = text.length > MAX_TEXT; if (truncated) text = text.slice(0, MAX_TEXT);
    wr(path.join(runDir(id), '00-input', 'context.txt'), text);
    res.json({ name, size: req.file.size, chars: text.length, tokens: estTokens(text), truncated, preview: text.slice(0, 400) });
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.delete('/api/runs/:id/files/context', (req, res) => {
  if (!safeId(req.params.id) || !loadRun(req.params.id)) return res.sendStatus(400);
  fs.rmSync(path.join(runDir(req.params.id), '00-input', 'context.txt'), { force: true }); res.json({ ok: true });
});
app.put('/api/runs/:id/company', (req, res) => {
  const run = safeId(req.params.id) && loadRun(req.params.id); if (!run) return res.sendStatus(404);
  run.form = { ...(run.form || {}), company: cleanCompany(req.body.company) }; saveRun(run); res.json({ ok: true });
});

// ----- 3 báo cáo: tải file → (chọn 1 bảng/sheet nếu có nhiều) → đọc → kiểm tra → sửa trực tiếp -----
const srcDir = (id, kind) => path.join(runDir(id), '00-input', 'fs-src', kind);
const isKind = (k) => FS_.KINDS.includes(k);
const statementView = (run, kind) => {
  const all = FS_.validate(runDir(run.id)); const st = all.stmts[kind];
  return { statement: st ? { ...st, map: undefined } : null, keys: st ? st.map : null, issues: all.issues[kind] || [], errors: all.errors, warns: all.warns };
};
function loadSrc(id, kind) {
  const dir = srcDir(id, kind); if (!fs.existsSync(dir)) return null;
  const name = fs.readdirSync(dir).find((n) => n !== 'candidates.json'); if (!name) return null;
  return { name, buf: fs.readFileSync(path.join(dir, name)), candidates: readJsonSafe(path.join(dir, 'candidates.json')) || [] };
}
function parseSelected(run, kind, candId) {
  const src = loadSrc(run.id, kind); if (!src) throw new Error('Chưa tải file');
  const cand = src.candidates.find((c) => c.id === candId); if (!cand) throw new Error('Bảng đã chọn không còn trong file');
  const st = FP.parseStatement(src.buf, src.name, cand);
  if (!st.unit) { const o = Object.values(FS_.load(runDir(run.id))).find((x) => x.unit); if (o) { st.unit = o.unit; st.notes = [...(st.notes || []), 'Đơn vị lấy theo báo cáo đã nạp trước (' + o.unit + ').']; } }
  st.kind = kind; st.file = src.name; st.sheet = cand.sheet; st.ref = cand.ref; st.candidateId = cand.id; st.parsedAt = new Date().toISOString();
  FS_.save(runDir(run.id), kind, st);
  return st;
}

app.post('/api/runs/:id/fs/:kind/file', upload.single('file'), (req, res) => {
  const { id, kind } = req.params; const run = safeId(id) && loadRun(id);
  if (!run || !isKind(kind)) return res.sendStatus(404);
  if (!req.file) return res.status(400).json({ error: 'Chưa có file' });
  const name = fixName(req.file), ext = path.extname(name).slice(1).toLowerCase();
  if (!['xlsx', 'xls', 'xlsm', 'csv', 'tsv'].includes(ext)) return res.status(400).json({ error: `${FS_.KIND_NAME[kind]}: chỉ nhận file Excel (.xlsx, .xls, .xlsm) hoặc .csv` });
  try {
    const cands = FP.detectCandidates(req.file.buffer, name);
    if (!cands.length) throw new Error('Không thấy bảng số liệu nào trong file (cần ít nhất 3 dòng có dữ liệu).');
    const dir = srcDir(id, kind); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, name), req.file.buffer); wr(path.join(dir, 'candidates.json'), JSON.stringify(cands));
    FS_.remove(runDir(id), kind);
    const suggested = FP.bestFor(cands, kind);
    const out = { name, size: req.file.size, candidates: cands, suggested: suggested ? suggested.id : null, needPick: cands.length > 1 };
    if (cands.length === 1) { parseSelected(run, kind, cands[0].id); out.parsed = statementView(run, kind); out.needPick = false; }
    res.json(out);
  } catch (e) { res.status(400).json({ error: e.message }); }
});
// Người dùng chọn đúng 1 bảng/sheet khi file có nhiều
app.post('/api/runs/:id/fs/:kind/select', (req, res) => {
  const { id, kind } = req.params; const run = safeId(id) && loadRun(id); if (!run || !isKind(kind)) return res.sendStatus(404);
  try { parseSelected(run, kind, String(req.body.candidateId || '')); res.json(statementView(run, kind)); } catch (e) { res.status(400).json({ error: e.message }); }
});
app.get('/api/runs/:id/fs', (req, res) => {
  const run = safeId(req.params.id) && loadRun(req.params.id); if (!run) return res.sendStatus(404);
  const all = FS_.validate(runDir(run.id)); const out = { errors: all.errors, warns: all.warns, kinds: {} };
  for (const k of FS_.KINDS) { const src = loadSrc(run.id, k); out.kinds[k] = { file: src ? src.name : null, candidates: src ? src.candidates : [], statement: all.stmts[k] ? { ...all.stmts[k], map: undefined } : null, keys: all.stmts[k] ? all.stmts[k].map : null, issues: all.issues[k] || [] }; }
  out.company = (run.form && run.form.company) || null; out.hasContext = !!rd(path.join(runDir(run.id), '00-input', 'context.txt'));
  res.json(out);
});
app.get('/api/runs/:id/fs/:kind', (req, res) => {
  const run = safeId(req.params.id) && loadRun(req.params.id); if (!run || !isKind(req.params.kind)) return res.sendStatus(404);
  res.json(statementView(run, req.params.kind));
});
// Sửa trực tiếp: nhận bảng đã chỉnh (ô, tên dòng, thêm/xóa dòng, xóa kỳ, đơn vị) → lưu → kiểm tra lại toàn bộ
app.put('/api/runs/:id/fs/:kind', (req, res) => {
  const { id, kind } = req.params; const run = safeId(id) && loadRun(id); if (!run || !isKind(kind)) return res.sendStatus(404);
  try {
    const cur = FS_.load(runDir(id))[kind]; if (!cur) throw new Error('Chưa có dữ liệu để sửa');
    const b = req.body.statement || {}; if (!Array.isArray(b.rows) || !Array.isArray(b.periods)) throw new Error('Dữ liệu sửa không hợp lệ');
    if (b.rows.length > 2000 || b.periods.length > 80) throw new Error('Bảng quá lớn');
    const next = FS_.normalizeEdit({ ...cur, periods: b.periods, rows: b.rows, unit: b.unit });
    FS_.save(runDir(id), kind, next); res.json(statementView(run, kind));
  } catch (e) { res.status(400).json({ error: e.message }); }
});
app.delete('/api/runs/:id/fs/:kind', (req, res) => {
  const { id, kind } = req.params; if (!safeId(id) || !loadRun(id) || !isKind(kind)) return res.sendStatus(400);
  FS_.remove(runDir(id), kind); fs.rmSync(srcDir(id, kind), { recursive: true, force: true }); res.json({ ok: true });
});
// ---------- Claude CLI ----------
function callClaude(prompt, model, mockText, opts = {}) {
  return new Promise((resolve, reject) => {
    if (MOCK) {
      const t0 = Date.now();
      return setTimeout(() => resolve({
        text: mockText || '# (MOCK) Kết quả giả lập\n\nChế độ BIE_MOCK=1: không gọi model thật.\n\n- Model: ' + model + '\n- Prompt ~' + estTokens(prompt) + ' token',
        usage: { input: estTokens(prompt), output: 120, cacheRead: 0, cacheCreate: 0 }, contextWindow: 200000, cost: 0, ms: Date.now() - t0, model,
      }), 1200);
    }
    const toolArgs = opts.tools ? ['--tools', opts.tools, '--allowedTools', opts.tools, ...(opts.addDirs || []).flatMap((d) => ['--add-dir', d])] : ['--tools', ''];
    const args = ['-p', '--output-format', 'json', '--model', model, ...toolArgs, '--no-session-persistence', '--strict-mcp-config', '--disable-slash-commands', '--system-prompt', 'Ban la chuyen gia Business Intelligence. Lam theo huong dan trong tin nhan nguoi dung.'];
    let child; let out = '', err = '';
    try { child = CLAUDE.spawnClaude(args, { cwd: SCRATCH }).child; }
    catch (e) { e.detail = { exitCode: null, stderr: e.message, stdout: '', command: 'claude ' + args.slice(0, 9).join(' ') + ' ...' }; return reject(e); }
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (err += d));
    const fail = (msg, code) => { const e = new Error(CLAUDE.explain(String(msg)).slice(0, 1800)); e.detail = { exitCode: code ?? null, stderr: err.slice(0, 6000), stdout: out.slice(0, 6000), command: 'claude ' + args.slice(0, 9).join(' ') + ' ...' }; reject(e); };
    child.on('error', (e) => fail(e.code === 'ENOENT' ? CLAUDE.notFoundMessage() : 'Không chạy được claude CLI: ' + e.message));
    child.on('close', (code) => {
      let j; try { j = JSON.parse(out); } catch { return fail(err || out || 'CLI lỗi, exit ' + code, code); }
      if (j.is_error || j.subtype && j.subtype !== 'success') return fail(j.result || err || j.subtype, code);
      const u = j.usage || {};
      // CLI có thể liệt kê thêm model nội bộ (vd. Haiku) — lấy model đã sinh nhiều output nhất làm model chính
      const mainModel = Object.entries(j.modelUsage || {}).sort((a, b) => (b[1].outputTokens || 0) - (a[1].outputTokens || 0))[0] || ['', {}];
      resolve({
        text: j.result || '',
        usage: { input: u.input_tokens || 0, output: u.output_tokens || 0, cacheRead: u.cache_read_input_tokens || 0, cacheCreate: u.cache_creation_input_tokens || 0 },
        contextWindow: mainModel[1].contextWindow || 200000, cost: j.total_cost_usd || 0, ms: j.duration_ms || 0, model: mainModel[0] || model,
      });
    });
    child.stdin.end(prompt);
  });
}
// ---------- Prompt assembly ----------
const skillMeta = (id) => parseFront(rd(path.join(SKILLS, id, 'SKILL.md')));

// Các file "bàn giao" của chặng trước: SKILL khai báo `handoff: a.json, b.json` trong frontmatter
function handoffText(run, stageIdx) {
  let out = '', total = 0;
  for (const i of DEPS[stageIdx]) {
    const d = path.join(runDir(run.id), STAGES[i].id); if (!fs.existsSync(d)) continue;
    const want = String(skillMeta(STAGES[i].id).handoff || '').split(',').map((x) => x.trim()).filter(Boolean);
    for (const name of want) {
      if (!fs.existsSync(path.join(d, name))) continue;
      const t = rd(path.join(d, name));
      if (t.length > 24000 || total + t.length > 70000) { out += `\n\n## File ${STAGES[i].id}/${name} (${t.length} ký tự — quá lớn, không nạp; đã có trên đĩa)`; continue; }
      total += t.length; out += `\n\n## File ${STAGES[i].id}/${name}\n\`\`\`${name.endsWith('.json') ? 'json' : ''}\n${t}\n\`\`\``;
    }
  }
  return out;
}
// Ruleset tri thức: SKILL khai báo `knowledge: a, b` → nạp knowledge-base/rulesets/<tên>.md vào prompt
function knowledgeText(stageId) {
  const names = String(skillMeta(stageId).knowledge || '').split(',').map((x) => x.trim()).filter(Boolean);
  let out = '';
  for (const n of names) { const p = path.join(KB_DIR, n.replace(/[^\w-]/g, '') + '.md'); if (fs.existsSync(p)) out += '\n\n## Ruleset: ' + n + '\n' + rd(p); }
  return out ? '# TRI THỨC CHUYÊN MÔN (knowledge-base/rulesets — hãy tuân thủ)' + out : '';
}
function companyMd(run) {
  const c = (run.form && run.form.company) || {}; const ctx = rd(path.join(runDir(run.id), '00-input', 'context.txt'));
  const L = [
    '- Ngành nghề (công ty không cung cấp tên riêng): ' + (c.industry || '(chưa có)'),
    '- Niêm yết: ' + (c.listed === 'unlisted' ? 'Chưa niêm yết' : 'Đã niêm yết'), '- Năm thành lập: ' + (c.founded || '(không khai báo)'), '- Trụ sở: ' + (c.hq || '(không khai báo)'), '- Số nhân sự: ' + (c.employees || '(không khai báo)'),
    '- Loại báo cáo: ' + (c.basis || '(không khai báo)'), '- Kết thúc năm tài chính: ' + (c.fyEnd || '(không khai báo)'), '- Đơn vị kiểm toán: ' + (c.auditor || '(không khai báo)'), '- Tiền tệ: ' + (c.currency || 'VND'),
    '- Số cổ phiếu lưu hành: ' + (c.shares || '(không khai báo)'), '- Giá cổ phiếu hiện tại: ' + (c.sharePrice || '(không khai báo)'),
    '', '### Lĩnh vực hoạt động / mô tả', c.activity || '(trống)', '', '### Điều chủ doanh nghiệp muốn biết', c.ownerGoals || '(trống)', '', '### Điều nhà đầu tư quan tâm', c.investorGoals || '(trống)', '', '### Ghi chú thêm', c.notes || '(trống)',
  ];
  return '# THÔNG TIN CÔNG TY (người dùng nhập)\n' + L.join('\n') + (ctx ? '\n\n### Nội dung file mô tả công ty' + (c.contextFileName ? ` (${c.contextFileName})` : '') + '\n' + ctx.slice(0, 20000) : '');
}

function buildPrompt(run, stageIdx, preOut, feedback) {
  const st = STAGES[stageIdx];
  const parts = [];
  parts.push('# QUY ĐỊNH (CLAUDE.md)\n' + rd(DOCS.claude));
  parts.push('# BỘ NHỚ (MEMORY.md)\n' + rd(DOCS.memory));
  parts.push('# SKILL CỦA CHẶNG HIỆN TẠI: ' + st.name + '\n' + rd(path.join(SKILLS, st.id, 'SKILL.md')) + resourceText(st.id));
  { const kt = knowledgeText(st.id); if (kt) parts.push(kt); }
  parts.push(companyMd(run));
  const sdir = path.join(runDir(run.id), '00-input', 'fs');
  const st3 = FS_.load(runDir(run.id));
  const units = [...new Set(Object.values(st3).map((s) => s.unit).filter(Boolean))];
  parts.push('# DỮ LIỆU ĐẦU VÀO\nCác báo cáo đã nạp: ' + FS_.KINDS.map((k) => st3[k] ? `${FS_.KIND_NAME[k]} (${st3[k].file}, sheet "${st3[k].sheet}", kỳ ${st3[k].periods[0] ? st3[k].periods[0].label : '?'}–${st3[k].periods.at(-1) ? st3[k].periods.at(-1).label : '?'}${st3[k].edited ? ', người dùng đã sửa tay' : ''})` : `${FS_.KIND_NAME[k]} (CHƯA có)`).join('; ') + '.\nĐơn vị tiền: ' + (units.join(' / ') || '(chưa rõ)') + '. Thư mục dữ liệu: ' + sdir.replace(/\\/g, '/'));
  for (const i of DEPS[stageIdx]) {
    const t = rd(path.join(runDir(run.id), STAGES[i].id, 'result.md'));
    parts.push('# KẾT QUẢ ĐÃ CHỐT CỦA CHẶNG ' + STAGES[i].name + '\n' + (t || '(chặng này chưa có kết quả; hãy làm với thông tin hiện có và ghi rõ những gì còn thiếu)'));
  }
  const ho = handoffText(run, stageIdx); if (ho) parts.push('# FILE BÀN GIAO TỪ CÁC CHẶNG TRƯỚC' + ho);
  if (preOut) parts.push('# KẾT QUẢ SCRIPT TIỀN XỬ LÝ (scripts/pre.js — số liệu do CODE tính, trích mã M#, không tự tính lại)\n' + preOut);
  if (st.kind === 'report') {
    const opt = readJsonSafe(path.join(runDir(run.id), st.id, 'options.json')) || {};
    parts.push('# ĐỐI TƯỢNG VÀ ĐỊNH DẠNG BÁO CÁO\nĐối tượng: **' + AUDIENCE_NAME[st.audience] + '**. Người dùng sẽ chọn định dạng PDF / PowerPoint ở bước Xem trước & Xuất (báo cáo dùng một mẫu duy nhất: Navy & Mint) — bạn chỉ viết nội dung, không nhắc tới màu hay bố cục.');
  }
  if (feedback) {
    const prev = rd(path.join(runDir(run.id), st.id, 'result.md'));
    parts.push('# PHẢN HỒI CỦA EVALUATOR VỀ LẦN CHẠY TRƯỚC (BẮT BUỘC SỬA)\n' + feedback + (prev ? '\n\n## Kết quả lần trước (giữ phần đã đúng, chỉ sửa chỗ bị nêu)\n' + (prev.length > 14000 ? prev.slice(0, 14000) + '\n…(cắt bớt)' : prev) : ''));
  }
  parts.push('# QUY ƯỚC XUẤT FILE\nKết quả chính của bạn là Markdown (sẽ lưu thành result.md). Nếu SKILL yêu cầu thêm file (JSON...), xuất MỖI file bằng đúng khối sau (không bọc thêm ```):\n<<<FILE: ten-file.json>>>\n...nội dung file...\n<<<END FILE>>>\nServer sẽ tách các khối này ra thành file riêng trong thư mục của chặng.');
  parts.push('# YÊU CẦU\nThực hiện đúng SKILL của chặng "' + st.name + '" và trả về nội dung Markdown kết quả của chặng này (kèm các khối FILE nếu SKILL yêu cầu).');
  return parts.join('\n\n---\n\n');
}

// Nội dung giả lập (BIE_MOCK=1) cho từng chặng — đủ để chạy hết luồng và dựng báo cáo mà không gọi model
function mockStage(run, i) {
  const st = STAGES[i], c = (run.form && run.form.company) || {};
  if (st.kind === 'company') return `# Hồ sơ công ty (MOCK)\n\n## 1. Tổng quan\n${c.name || 'Công ty'} — ngành ${c.industry || '[Giả định]'}.\n\n## 2. Câu hỏi phân tích\n- Q1: Sức khỏe tài chính ra sao?\n- Q2: Dòng tiền có bền vững không?\n\n## 3. Giả định\n- [Giả định] Dữ liệu là báo cáo năm.\n`;
  if (st.kind !== 'report') return `# Phân tích ${st.name} (MOCK)\n\n## Phát hiện chính\n1. (MOCK) Chỉ số {M1} cho thấy xu hướng cần theo dõi.\n2. (MOCK) Cần đối chiếu với báo cáo còn lại.\n\n## Rủi ro\n- (MOCK) Dữ liệu chưa đủ để kết luận.\n`;
  let calc; try { calc = FS_.compute(runDir(run.id), c); } catch { calc = { ratios: [] }; }
  const cd = (id) => { const r = calc.ratios.find((x) => x.id === id && x.available); return r ? r.code : null; };
  const pick = ['roe', 'ros', 'current_ratio', 'debt_ratio', 'fcf', 'g_rev'].map(cd).filter(Boolean);
  const kp = pick.slice(0, 6).map((code) => ({ code, note: '(MOCK)' }));
  const rep = {
    audience: st.audience, title: `Báo cáo tài chính — ${AUDIENCE_NAME[st.audience]}`, subtitle: c.name || '', headline: `(MOCK) ${c.name || 'Công ty'}: ROE kỳ cuối {${pick[0] || 'M1'}}, hệ số thanh toán hiện hành {${cd('current_ratio') || 'M1'}}.`, kpis: kp,
    sections: [
      { title: 'Kết quả kinh doanh', message: '(MOCK) Doanh thu và lợi nhuận qua các kỳ.', chart: 'rev_ni', bullets: [`Tăng trưởng doanh thu kỳ cuối: {${cd('g_rev') || 'M1'}}.`] },
      { title: 'Cơ cấu tài sản – nguồn vốn', message: '(MOCK) Cơ cấu tài sản.', chart: 'assets_struct', bullets: [`Hệ số nợ: {${cd('debt_ratio') || 'M1'}}.`] },
      { title: 'Dòng tiền', message: '(MOCK) Dòng tiền hoạt động.', chart: 'cash_flow', bullets: [`FCF: {${cd('fcf') || 'M1'}}.`] },
    ],
    risks: [{ text: '(MOCK) Cần theo dõi đòn bẩy tài chính.', level: 'medium', codes: [cd('debt_ratio')].filter(Boolean) }],
    actions: [{ text: '(MOCK) Theo dõi chặt dòng tiền', why: 'Đảm bảo thanh khoản', priority: '1' }],
    assumptions: ['(MOCK) Số liệu lấy từ file người dùng nhập.'],
  };
  if (st.audience === 'investor') Object.assign(rep, {
    letter: { quote: '(MOCK) Thông điệp chính cho nhà đầu tư.', paragraphs: ['(MOCK) Tổng tài sản kỳ cuối {bs.ta}.'] },
    conclusion: ['(MOCK) Kết luận chung.'],
    profile: [`(MOCK) ${c.name || 'Công ty'} — ngành ${c.industry || '[Giả định]'}; tổng tài sản kỳ cuối {bs.ta}.`],
    statements: { pnl: { message: '(MOCK) Doanh số thuần {pnl.nrev}, lãi sau thuế {pnl.ni}.' }, cf: { message: '(MOCK) CFO kỳ cuối {cf.cfo}.' }, bs: { message: `(MOCK) Hệ số nợ {${cd('debt_ratio') || 'M1'}}.` } },
    theses: [{ title: '(MOCK) Sinh lời', text: `ROE {${pick[0] || 'M1'}}.`, codes: [pick[0]].filter(Boolean) }],
  });
  return `# Báo cáo ${AUDIENCE_NAME[st.audience]} (MOCK)\n\nNội dung chi tiết nằm trong report.json; script dựng file PDF/PowerPoint.\n\n<<<FILE: report.json>>>\n${JSON.stringify(rep, null, 2)}\n<<<END FILE>>>\n`;
}
// ---------- Script hooks (scripts/pre.js, scripts/post.js trong thư mục SKILL) ----------
function runScript(skillId, name, runD, stageD) {
  const p = path.join(SKILLS, skillId, 'scripts', name);
  if (!fs.existsSync(p)) return Promise.resolve(null);
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [p, runD, stageD], { cwd: stageD, windowsHide: true, env: { ...process.env, BIE_ROOT: ROOT } });
    let out = '', err = '', done = false;
    const timer = setTimeout(() => { if (!done) { child.kill(); err += '\n[timeout sau 180s]'; } }, 180000);
    child.stdout.on('data', (d) => (out += d)); child.stderr.on('data', (d) => (err += d));
    const fin = (code, extra) => { if (done) return; done = true; clearTimeout(timer); resolve({ name, code, stdout: out, stderr: err + (extra || ''), command: `node skills/${skillId}/scripts/${name} <runDir> <stageDir>` }); };
    child.on('error', (e) => fin(-1, e.message)); child.on('close', (c) => fin(c));
  });
}
function scriptFail(r) { const e = new Error(`scripts/${r.name} thất bại (exit ${r.code}): ` + (r.stderr || r.stdout).trim().slice(0, 600)); e.detail = { exitCode: r.code, stderr: r.stderr.slice(0, 6000), stdout: r.stdout.slice(0, 6000), command: r.command }; return e; }

// Tách khối <<<FILE: path>>> ... <<<END FILE>>> thành file thật trong thư mục chặng
const FILE_OK = /\.(json|md|dax|csv|txt|tmdl|m|sql)$/i;
function extractFileBlocks(text, dir) {
  const written = [];
  const out = text.replace(/<<<FILE:\s*([^\n>]+?)\s*>>>\r?\n([\s\S]*?)\r?\n?<<<END FILE>>>/g, (_, rel, body) => {
    const r = cleanRel(rel);
    if (!r || !FILE_OK.test(r)) return `> ⚠ Bỏ qua file không hợp lệ: \`${rel}\``;
    let b = body.replace(/^\s*```[\w-]*\r?\n/, '').replace(/\r?\n```\s*$/, '');
    const p = path.join(dir, r); if (!p.startsWith(dir)) return '';
    fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, b.endsWith('\n') ? b : b + '\n', 'utf8'); written.push(r);
    return `> 📎 Đã tạo file \`${r}\``;
  });
  return { text: out, written };
}
// ---------- Run orchestration ----------
const running = new Set();
const EV = require('./lib/evaluator.js');
const MAX_RETRY = 2; // số lần chạy lại tối đa khi cổng kiểm chứng bật (tổng tối đa 3 lần)
const modelName = (m) => (/^[\w.\-\[\]]{1,60}$/.test(String(m || '')) ? String(m) : 'sonnet');
let mockFailLeft = +process.env.BIE_MOCK_FAIL || 0; // chỉ để thử: N lần chấm đầu tiên (ở chế độ MOCK) sẽ trượt AC1
const MOCK_VERDICT = (ac) => {
  const fail = mockFailLeft > 0 && ac.length; if (fail) mockFailLeft--;
  return JSON.stringify({ score: fail ? 40 : 90, criteria: ac.map((c, k) => ({ id: c.id, pass: !(fail && k === 0), note: '(MOCK)' })), feedback: fail ? '1. (MOCK) sửa AC1' : '' });
};
const EVAL_EXTRA = STAGES.map(() => []);

// Một lượt chấm độc lập (model riêng, chỉ đọc). Trả { verdict: PASS|FAIL|ERROR|SKIP, score, criteria, feedback, failedCritical }
async function evaluateStage(run, i, attempt) {
  const st = STAGES[i], dir = path.join(runDir(run.id), st.id);
  const ac = EV.loadAC(SKILLS, st.id);
  if (!ac.length) return { verdict: 'SKIP', score: null, criteria: [], feedback: '', failedCritical: [], note: 'Chặng này chưa có assets/evaluator.md' };
  const handoffFiles = String(skillMeta(st.id).handoff || '').split(',').map((x) => x.trim()).filter(Boolean);
  const evidence = EV.gatherEvidence(runDir(run.id), i, STAGES.map((x) => x.id), { handoffFiles, extraFiles: EVAL_EXTRA[i] || [], deps: DEPS[i] });
  const prompt = EV.buildEvalPrompt({ stageName: st.name, stageIdx: i, ac, evidence, attempt });
  wr(path.join(dir, 'evaluator-prompt.md'), prompt);
  let r;
  try { r = await callClaude(prompt, modelName(run.gate && run.gate.model), MOCK_VERDICT(ac)); }
  catch (e) { return { verdict: 'ERROR', score: null, criteria: [], feedback: '', failedCritical: [], error: 'Không chạy được evaluator: ' + e.message }; }
  run.extra = run.extra || []; run.extra.push({ label: `Evaluator chặng ${i + 1} (lần ${attempt})`, model: r.model, usage: r.usage, cost: r.cost, ms: r.ms, at: new Date().toISOString() });
  const v = EV.parseVerdict(r.text, ac); v.model = r.model;
  if (v.verdict === 'ERROR') v.error = v.parseError;
  return v;
}

// Chạy một chặng; nếu bật cổng kiểm chứng: chấm độc lập, trượt (critical) thì chạy lại kèm phản hồi (tối đa MAX_RETRY lần).
async function execStage(run, i) {
  { const miss = missingSkills(i, i); if (miss.length) {
    const sg = run.stages[i], msg = missingMsg(miss);
    sg.status = 'error'; sg.error = msg; sg.endedAt = Date.now(); sg.startedAt = sg.startedAt || sg.endedAt;
    sg.errorDetail = { stderr: msg, command: 'kiểm tra SKILL trước khi chạy chặng', model: sg.model, at: new Date().toISOString() };
    saveRun(run); return false;
  } }
  const gate = !!(run.gate && run.gate.enabled);
  const st = STAGES[i], s = run.stages[i], dir = path.join(runDir(run.id), st.id);
  s.attempts = []; s.evaluation = null; s.phase = null;
  let feedback = '';
  for (let attempt = 1; attempt <= (gate ? MAX_RETRY + 1 : 1); attempt++) {
    s.attempt = attempt;
    const ok = await attemptStage(run, i, feedback, attempt);
    if (!gate) return ok;
    const last = attempt === MAX_RETRY + 1;
    if (!ok) {
      s.attempts.push({ attempt, verdict: 'SCRIPT_ERROR', error: s.error });
      if (last) return false;
      run.extra = run.extra || []; if (s.usage) { run.extra.push({ label: `Chặng ${i + 1} lần ${attempt} (lỗi script)`, model: s.usedModel, usage: s.usage, cost: s.cost, ms: s.ms, at: new Date().toISOString() }); s.usage = null; }
      feedback = `Lần chạy trước thất bại:${s.error}\nHãy sửa đầu ra để các bước tự động chạy được (đúng khối FILE, JSON hợp lệ, đúng mã M#).`;
      continue;
    }
    s.status = 'running'; s.phase = 'evaluating'; saveRun(run); markStep(run, i, 'eval', 'running');
    const ev = await evaluateStage(run, i, attempt);
    markStep(run, i, 'eval', ev.verdict === 'FAIL' ? 'error' : 'done', ev.verdict + (ev.score != null ? ' · ' + ev.score : ''));
    s.attempts.push({ attempt, verdict: ev.verdict, score: ev.score, failed: ev.failedCritical || [] });
    s.evaluation = { ...ev, attempt, history: s.attempts }; s.phase = null;
    try { wr(path.join(dir, 'evaluation.json'), JSON.stringify(s.evaluation, null, 2)); wr(path.join(dir, 'evaluation.md'), EV.toMarkdown(s.evaluation, st.name)); } catch {}
    s.files = listFiles(dir).map((f) => f.path).sort((a, b) => (a === 'result.md' ? -1 : b === 'result.md' ? 1 : a.localeCompare(b))).slice(0, 400);
    if (ev.verdict !== 'FAIL') { s.status = 'done'; s.endedAt = Date.now(); saveRun(run); return true; } // PASS / SKIP / ERROR (evaluator lỗi → không chặn)
    if (last) {
      s.status = 'error'; s.endedAt = Date.now();
      s.error = `Cổng kiểm chứng: chặng không đạt sau ${attempt} lần chạy — AC critical trượt: ${(ev.failedCritical || []).join(', ')}`;
      s.errorDetail = { stderr: EV.toMarkdown(s.evaluation, st.name), command: 'evaluator (xem evaluation.md trong thư mục chặng)', model: s.model, at: new Date().toISOString() };
      try { wr(path.join(dir, 'error.json'), JSON.stringify({ message: s.error, ...s.errorDetail }, null, 2)); } catch {}
      saveRun(run); return false;
    }
    feedback = ev.feedback || 'Evaluator báo trượt nhưng không nêu chi tiết; hãy rà lại các AC critical.';
    run.extra = run.extra || []; if (s.usage) run.extra.push({ label: `Chặng ${i + 1} lần ${attempt} (bị loại)`, model: s.usedModel, usage: s.usage, cost: s.cost, ms: s.ms, at: new Date().toISOString() });
    s.usage = null;
  }
  return false;
}

// ---------- Các bước nhỏ bên trong mỗi chặng — hiển thị trên workflow ----------
const fmtK = (n) => (n >= 10000 ? Math.round(n / 1000) + 'k' : n >= 1000 ? (n / 1000).toFixed(1) + 'k' : String(n));
const STAGE_STEPS = [
  [['pre', 'Kiểm tra dữ liệu + tính chỉ số (code)'], ['prompt', 'Chuẩn bị prompt'], ['model', 'Model phân tích BS'], ['post', 'Kiểm tra mã M#']],
  [['pre', 'Kiểm tra dữ liệu + tính chỉ số (code)'], ['prompt', 'Chuẩn bị prompt'], ['model', 'Model phân tích P&L'], ['post', 'Kiểm tra mã M#']],
  [['pre', 'Kiểm tra dữ liệu + tính chỉ số (code)'], ['prompt', 'Chuẩn bị prompt'], ['model', 'Model phân tích CF'], ['post', 'Kiểm tra mã M#']],
  [['prompt', 'Đọc thông tin công ty + 3 kết quả đã chốt'], ['model', 'Model viết hồ sơ công ty'], ['post', 'Kiểm tra cấu trúc']],
  [['pre', 'Gom 3 báo cáo + chấm nhóm chỉ số (code)'], ['prompt', 'Chuẩn bị prompt'], ['model', 'Model viết insight tổng hợp'], ['post', 'Kiểm tra mã M#']],
  [['pre', 'Gom số liệu 3 báo cáo'], ['prompt', 'Chuẩn bị prompt'], ['model', 'Model viết nhận định & khuyến nghị'], ['post', 'Chốt nội dung báo cáo']],
  [['pre', 'Gom số liệu 3 báo cáo'], ['prompt', 'Chuẩn bị prompt'], ['model', 'Model viết nhận định & luận điểm'], ['post', 'Chốt nội dung báo cáo']],
];
const STEP_LABELS = STAGE_STEPS;
function initSteps(run, i) {
  const sd = path.join(SKILLS, STAGES[i].id, 'scripts');
  const list = STEP_LABELS[i].filter(([id]) => id !== 'pre' || fs.existsSync(path.join(sd, 'pre.js')));
  if (run.gate && run.gate.enabled) list.splice(list.length - 1, 0, ['eval', 'Evaluator độc lập']);
  run.stages[i].steps = list.map(([id, label]) => ({ id, label, status: 'pending' }));
}
function markStep(run, i, id, status, note) {
  const s = run.stages[i]; if (!s) return; s.steps = s.steps || [];
  let x = s.steps.find((t) => t.id === id);
  if (!x) { const lab = (STEP_LABELS[i].find(([k]) => k === id) || [id, id])[1]; x = { id, label: lab, status: 'pending' }; s.steps.push(x); }
  x.status = status; if (note !== undefined) x.note = note;
  if (status === 'running') { x.startedAt = Date.now(); delete x.endedAt; } else if (x.startedAt && ['done', 'error', 'skipped'].includes(status)) x.endedAt = Date.now();
  saveRun(run);
}

async function attemptStage(run, i, feedback, attempt) {
  const st = STAGES[i], s = run.stages[i];
  const dir = path.join(runDir(run.id), st.id);
  fs.mkdirSync(dir, { recursive: true });
  s.status = 'running'; s.startedAt = s.startedAt && attempt > 1 ? s.startedAt : Date.now(); s.error = null; s.errorDetail = null; s.scripts = [];
  initSteps(run, i); saveRun(run);
  try {
    // 1) pre.js (tiền xử lý xác định, không tốn token): kiểm tra dữ liệu + tính chỉ số
    let preOut = '';
    if ((s.steps || []).some((t) => t.id === 'pre')) markStep(run, i, 'pre', 'running');
    const pre = await runScript(st.id, 'pre.js', runDir(run.id), dir);
    if (pre) {
      wr(path.join(dir, 'pre.log'), pre.stdout + (pre.stderr ? '\n[stderr]\n' + pre.stderr : ''));
      s.scripts.push({ name: 'pre.js', code: pre.code });
      if (pre.code !== 0) throw scriptFail(pre);
      preOut = pre.stdout.length > 40000 ? pre.stdout.slice(0, 40000) + '\n…(cắt bớt)' : pre.stdout;
      markStep(run, i, 'pre', 'done');
    }
    // 2) gọi model
    markStep(run, i, 'prompt', 'running');
    const meta = skillMeta(st.id);
    const prompt = buildPrompt(run, i, preOut, feedback);
    s.promptTokensEst = estTokens(prompt);
    wr(path.join(dir, 'prompt.md'), prompt);
    markStep(run, i, 'prompt', 'done', '~' + fmtK(s.promptTokensEst) + ' token');
    markStep(run, i, 'model', 'running');
    const opts = meta.tools ? { tools: meta.tools, addDirs: [path.join(runDir(run.id), '00-input')].filter((d) => fs.existsSync(d)) } : {};
    const r = await callClaude(prompt, s.model, MOCK ? mockStage(run, i) : undefined, opts);
    const ex = extractFileBlocks(r.text, dir);
    wr(path.join(dir, 'result.md'), ex.text);
    wr(path.join(dir, 'model-usage.json'), JSON.stringify({ model: r.model, usage: r.usage, contextWindow: r.contextWindow, costUSD: r.cost, ms: r.ms, filesFromModel: ex.written }, null, 2));
    s.usage = r.usage; s.contextWindow = r.contextWindow; s.cost = r.cost; s.ms = r.ms; s.usedModel = r.model;
    markStep(run, i, 'model', 'done', fmtK(r.usage.input + r.usage.output + r.usage.cacheRead + r.usage.cacheCreate) + ' token');
    // 3) post.js (kiểm tra mã M#, dựng PDF / PowerPoint…)
    markStep(run, i, 'post', 'running');
    const post = await runScript(st.id, 'post.js', runDir(run.id), dir);
    if (post) {
      wr(path.join(dir, 'post.log'), post.stdout + (post.stderr ? '\n[stderr]\n' + post.stderr : ''));
      s.scripts.push({ name: 'post.js', code: post.code });
      if (post.code !== 0) throw scriptFail(post);
    }
    markStep(run, i, 'post', 'done');
    s.files = listFiles(dir).map((f) => f.path).sort((a, b) => (a === 'result.md' ? -1 : b === 'result.md' ? 1 : a.localeCompare(b))).slice(0, 400);
    s.status = 'done';
  } catch (e) {
    (s.steps || []).forEach((t) => { if (t.status === 'running') { t.status = 'error'; t.endedAt = Date.now(); } });
    s.status = 'error'; s.error = e.message;
    s.errorDetail = { ...(e.detail || {}), stack: e.stack, model: s.model, at: new Date().toISOString() };
    try { wr(path.join(dir, 'error.json'), JSON.stringify({ message: s.error, ...s.errorDetail }, null, 2)); } catch {}
  }
  s.endedAt = Date.now(); saveRun(run);
  return s.status === 'done';
}

// ---------- Luồng chính: Company → BS → CF → P&L → (dừng, hỏi đối tượng) → báo cáo Chủ doanh nghiệp / Nhà đầu tư ----------
function logMemory(run, audience) {
  if (MOCK) return;   // chế độ giả lập / test không ghi vào MEMORY.md
  try {
    run.memoryLogged = run.memoryLogged || {}; if (run.memoryLogged[audience]) return; run.memoryLogged[audience] = true; saveRun(run);
    const c = (run.form && run.form.company) || {}; const rp = (run.reports || {})[audience] || {};
    fs.appendFileSync(DOCS.memory, `\n- ${new Date().toISOString().slice(0, 16).replace('T', ' ')} · run ${run.id} · ${c.name || '?'}${c.ticker ? ' (' + c.ticker + ')' : ''} · báo cáo ${AUDIENCE_NAME[audience]} (${(rp.formats || []).join('+').toUpperCase()}) · ${totals(run).total} tokens\n`);
  } catch { /* bộ nhớ là phụ — lỗi ghi không chặn luồng */ }
}
const reportsDone = (run) => Object.keys(REPORT_IDX).every((a) => run.stages[REPORT_IDX[a]] && run.stages[REPORT_IDX[a]].status === 'done');

const isDone = (run, i) => !!run.stages[i] && run.stages[i].status === 'done';
const isConfirmed = (run, idxs) => idxs.every((i) => isDone(run, i) && run.stages[i].review === 'confirmed');
const FLOW_IDX = [...READ_IDX, COMPANY_IDX, ANALYSIS_IDX];
const RUN_BUSY = 'Phiên này đang chạy một chặng — hãy đợi chặng đó xong rồi chạy tiếp.';

// Chạy một nhóm chặng (3 nhánh đọc chạy song song). Chặng chạy xong có review='pending' = chờ người dùng xem lại và Chốt.
async function runStages(run, idxs) {
  running.add(run.id); live.set(run.id, run); run.status = 'running'; run.waitFor = null; saveRun(run);
  try { await Promise.all(idxs.map(async (i) => { if (await execStage(run, i)) run.stages[i].review = 'pending'; })); }
  finally { running.delete(run.id); live.delete(run.id); }
  advance(run);
}
// Sau khi một nhóm chặng chạy xong hoặc người dùng vừa Chốt: chạy chặng kế tiếp nếu điều kiện đủ; nếu không thì chờ.
function advance(run) {
  if (running.has(run.id)) return;
  const pending = (i) => run.stages[i] && run.stages[i].status === 'pending';
  if (isConfirmed(run, READ_IDX) && pending(COMPANY_IDX)) { runStages(run, [COMPANY_IDX]); return; }
  if (isConfirmed(run, [...READ_IDX, COMPANY_IDX]) && pending(ANALYSIS_IDX)) { runStages(run, [ANALYSIS_IDX]); return; }
  const awaiting = FLOW_IDX.some((i) => isDone(run, i) && run.stages[i].review !== 'confirmed');
  if (FLOW_IDX.some((i) => run.stages[i].status === 'error')) { run.status = 'error'; run.waitFor = awaiting ? 'review' : null; }
  else if (isConfirmed(run, FLOW_IDX)) { run.status = reportsDone(run) ? 'done' : 'waiting'; run.waitFor = run.status === 'waiting' ? 'audience' : null; }
  else { run.status = 'waiting'; run.waitFor = 'review'; }
  saveRun(run);
}
async function runReport(run, audience) {
  const idx = REPORT_IDX[audience];
  running.add(run.id); live.set(run.id, run); run.status = 'running'; run.waitFor = null; saveRun(run);
  const ok = await execStage(run, idx);
  run.reports = run.reports || {}; run.reports[audience] = { ...(run.reports[audience] || {}), status: ok ? 'ready' : 'error', endedAt: Date.now(), files: run.stages[idx].files || [] };   // ready = nội dung đã chốt, chờ người dùng xem trước & xuất
  if (ok) logMemory(run, audience);
  run.status = reportsDone(run) ? 'done' : 'waiting'; run.waitFor = run.status === 'waiting' ? 'audience' : null;
  saveRun(run); running.delete(run.id); live.delete(run.id);
}
function totals(run) {
  const t = { input: 0, output: 0, cacheRead: 0, cacheCreate: 0, cost: 0, ms: 0, maxContext: 0, contextWindow: 0 };
  for (const s of run.stages || []) if (s.usage) {
    t.input += s.usage.input; t.output += s.usage.output; t.cacheRead += s.usage.cacheRead; t.cacheCreate += s.usage.cacheCreate;
    t.cost += s.cost || 0; t.ms += s.ms || 0;
    const ctx = s.usage.input + s.usage.cacheRead + s.usage.cacheCreate + s.usage.output;
    if (ctx > t.maxContext) { t.maxContext = ctx; t.contextWindow = s.contextWindow; }
  }
  for (const x of run.extra || []) { t.input += x.usage.input; t.output += x.usage.output; t.cacheRead += x.usage.cacheRead; t.cacheCreate += x.usage.cacheCreate; t.cost += x.cost || 0; t.ms += x.ms || 0; }
  t.total = t.input + t.output + t.cacheRead + t.cacheCreate;
  return t;
}
const newStages = (models) => STAGES.map((s, i) => ({ id: s.id, name: s.name, status: 'pending', model: (models && models[i]) || 'sonnet' }));

app.post('/api/runs/:id/start', (req, res) => {
  const run = loadRun(req.params.id);
  if (!run) return res.sendStatus(404);
  if (running.has(run.id)) return res.status(409).json({ error: RUN_BUSY });
  const { company, models, gate } = req.body;
  if (gate !== undefined) run.gate = gate && gate.enabled ? { enabled: true, model: modelName(gate.model) } : { enabled: false };
  const c = cleanCompany(company || (run.form && run.form.company));
  c.name = c.name || c.industry || 'Doanh nghiệp';   // giao diện không còn hỏi tên/mã: lấy ngành nghề làm nhãn của lần chạy
  const have = FS_.load(runDir(run.id)); const lack = FS_.KINDS.filter((k) => !have[k]);
  if (lack.length) return res.status(400).json({ error: 'Chưa nạp: ' + lack.map((k) => FS_.KIND_NAME[k]).join(', ') + '.' });
  run.form = { ...(run.form || {}), company: c }; run.file = c.name + (c.ticker ? ' (' + c.ticker + ')' : '');
  { const miss = missingSkills(0, FLOW_END); if (miss.length) return res.status(400).json({ error: missingMsg(miss), code: 'skill_missing', missing: miss }); }
  run.stages = newStages(models); run.reports = {}; run.memoryLogged = {}; run.startedAt = Date.now(); saveRun(run);
  runStages(run, READ_IDX);   // 3 nhánh đọc chạy song song; xong thì chờ người dùng xem lại và Chốt từng chặng
  res.json({ ok: true });
});
// Màn hình Review: người dùng xem kết quả một chặng rồi "Chốt" → khi đủ điều kiện, chặng kế tiếp tự chạy
app.post('/api/runs/:id/stages/:n/confirm', (req, res) => {
  const run = safeId(req.params.id) && loadRun(req.params.id); const i = Number(req.params.n);
  if (!run || !run.stages || !Number.isInteger(i) || i < 0 || i > FLOW_END || !run.stages[i]) return res.sendStatus(404);
  if (run.stages[i].status !== 'done') return res.status(400).json({ error: 'Chặng chưa chạy xong — chưa thể chốt.' });
  run.stages[i].review = 'confirmed'; run.stages[i].confirmedAt = Date.now(); saveRun(run);
  advance(run);
  res.json({ ok: true });
});
// Sau khi Analysis được chốt: người dùng chọn tạo báo cáo cho ai (Chủ doanh nghiệp / Nhà đầu tư)
app.post('/api/runs/:id/report', (req, res) => {
  const run = safeId(req.params.id) && loadRun(req.params.id); if (!run) return res.sendStatus(404);
  if (running.has(run.id)) return res.status(409).json({ error: 'Phiên này đang chạy — hãy đợi xong rồi chọn tiếp.' });
  const { audience, formats, model } = req.body; const idx = REPORT_IDX[audience];
  if (!idx) return res.status(400).json({ error: 'audience phải là owner hoặc investor' });
  if (!isConfirmed(run, FLOW_IDX)) return res.status(400).json({ error: 'Cần xem lại và chốt cả 5 chặng (Balance Sheet, P&L, Cash Flow, Company Profile, Analysis) trước khi tạo báo cáo.' });
  const fmts = [...new Set([].concat(formats || []).map(String))].filter((f) => ['pdf', 'pptx'].includes(f));
  if (!fmts.length) fmts.push('pdf', 'pptx');   // định dạng chốt ở bước Xem trước & Xuất
  { const miss = missingSkills(idx, idx); if (miss.length) return res.status(400).json({ error: missingMsg(miss), code: 'skill_missing', missing: miss }); }
  run.stages[idx] = { id: STAGES[idx].id, name: STAGES[idx].name, status: 'pending', model: modelName(model || run.stages[idx].model) };
  run.reports = run.reports || {}; run.reports[audience] = { status: 'running', formats: fmts, startedAt: Date.now() };
  wr(path.join(runDir(run.id), STAGES[idx].id, 'options.json'), JSON.stringify({ audience, formats: fmts }));
  saveRun(run); runReport(run, audience);
  res.json({ ok: true });
});

// ---------- Xem trước 2–4 trang (mẫu 1: Navy & Mint), xuất PDF / PowerPoint ----------
const audOk = (a) => REPORT_IDX[a] != null;
app.get('/api/runs/:id/report/:aud/preview', (req, res) => {
  const run = safeId(req.params.id) && loadRun(req.params.id); if (!run || !audOk(req.params.aud)) return res.sendStatus(404);
  try { res.type('html').send(FR.previewHtml(runDir(run.id), path.join(runDir(run.id), STAGES[REPORT_IDX[req.params.aud]].id), req.params.aud, req.query.pages)); }
  catch (e) { res.status(400).type('text/plain').send(e.message); }
});
app.post('/api/runs/:id/report/:aud/export', async (req, res) => {
  const run = safeId(req.params.id) && loadRun(req.params.id); const aud = req.params.aud; if (!run || !audOk(aud)) return res.sendStatus(404);
  if (running.has(run.id)) return res.status(409).json({ error: 'Phiên này đang chạy — hãy đợi xong rồi xuất.' });
  const idx = REPORT_IDX[aud]; const sd = path.join(runDir(run.id), STAGES[idx].id);
  if (!run.stages[idx] || run.stages[idx].status !== 'done' || !fs.existsSync(path.join(sd, 'report.resolved.json'))) return res.status(400).json({ error: 'Báo cáo chưa được tạo — hãy tạo nội dung trước khi xuất.' });
  const fmts = [...new Set([].concat(req.body.formats || []).map(String))].filter((f) => ['pdf', 'pptx'].includes(f)); if (!fmts.length) return res.status(400).json({ error: 'Chọn ít nhất 1 định dạng: PDF hoặc PowerPoint.' });
  running.add(run.id);
  try {
    const out = await FR.exportReport(runDir(run.id), sd, aud, fmts);
    run.reports = run.reports || {}; run.reports[aud] = { ...(run.reports[aud] || {}), status: 'done', formats: fmts, exportedAt: Date.now() };
    run.stages[idx].files = listFiles(sd).map((f) => f.path).sort((a, b) => (a === 'result.md' ? -1 : b === 'result.md' ? 1 : a.localeCompare(b))).slice(0, 400);
    run.reports[aud].files = run.stages[idx].files; saveRun(run);
    res.json({ ok: true, files: out.files, errors: out.errors });
  } catch (e) { res.status(500).json({ error: e.message }); }
  finally { running.delete(run.id); }
});
// Chạy lại một chặng: các chặng phụ thuộc vào nó bị đưa về "chờ" (phải chạy và chốt lại)
app.post('/api/runs/:id/stages/:n/rerun', (req, res) => {
  const run = safeId(req.params.id) && loadRun(req.params.id); const i = Number(req.params.n);
  if (!run || !run.stages || !run.stages[i]) return res.sendStatus(404);
  if (running.has(run.id)) return res.status(409).json({ error: RUN_BUSY });
  if (req.body.model) run.stages[i].model = modelName(req.body.model);
  if (req.body.gate !== undefined) run.gate = req.body.gate && req.body.gate.enabled ? { enabled: true, model: modelName(req.body.gate.model) } : { enabled: false };
  { const miss = missingSkills(i, i); if (miss.length) return res.status(400).json({ error: missingMsg(miss), code: 'skill_missing', missing: miss }); }
  if (!isConfirmed(run, DEPS[i])) return res.status(400).json({ error: 'Các chặng phía trước chưa được xem lại và chốt.' });
  if (i > FLOW_END) {   // báo cáo: chạy lại đúng đối tượng
    const audience = STAGES[i].audience; const prev = (run.reports || {})[audience] || {};
    const fmts = prev.formats && prev.formats.length ? prev.formats : ['pdf', 'pptx'];
    run.reports = run.reports || {}; run.reports[audience] = { status: 'running', formats: fmts, startedAt: Date.now() };
    wr(path.join(runDir(run.id), STAGES[i].id, 'options.json'), JSON.stringify({ audience, formats: fmts }));
    saveRun(run); runReport(run, audience); return res.json({ ok: true });
  }
  const fresh = (k) => ({ id: STAGES[k].id, name: STAGES[k].name, status: 'pending', model: run.stages[k].model });
  run.stages[i] = fresh(i);
  for (let k = i + 1; k < STAGES.length; k++) if (DEPS[k].includes(i)) run.stages[k] = fresh(k);   // chặng phụ thuộc: phải chạy và chốt lại
  run.reports = {}; saveRun(run);
  runStages(run, [i]);
  res.json({ ok: true });
});
// Hoạt động gần đây (chuông thông báo + trạng thái sidebar): flow nào đang chạy / chờ chọn / lỗi / đã xong
app.get('/api/activity', (req, res) => {
  const ids = fs.readdirSync(OUTPUT).filter((d) => fs.existsSync(path.join(OUTPUT, d, 'run.json'))).sort().reverse();
  const items = []; let runningN = 0;
  for (const id of ids.slice(0, 20)) {
    const r = loadRun(id); if (!isCurrentRun(r) || !r.stages || !r.stages.length) continue;   // bỏ phiên nháp chưa chạy và phiên cũ
    const st = r.stages, cur = st.findIndex((s) => s.status === 'running'), err = st.findIndex((s) => s.status === 'error'), done = st.filter((s) => s.status === 'done').length;
    const isRun = running.has(id) || cur >= 0;
    const waiting = !isRun && r.status === 'waiting';
    const status = isRun ? 'running' : waiting ? 'waiting' : err >= 0 ? 'error' : r.status === 'done' ? 'done' : done > 0 ? 'partial' : 'idle';
    if (status === 'idle') continue;
    if (isRun) runningN++;
    const at = Math.max(0, ...st.map((s) => Math.max(s.endedAt || 0, s.startedAt || 0))) || Date.parse(r.createdAt) || 0;
    const si = isRun ? Math.max(cur, 0) : err >= 0 ? err : -1;
    items.push({
      id, status, file: r.file || '', title: (r.form && r.form.company && r.form.company.name) || '', at, done, total: st.length,
      stage: si >= 0 ? { n: si + 1, name: st[si].name, phase: st[si].phase || '', attempt: st[si].attempt || 0 } : null,
      error: err >= 0 && !isRun ? String(st[err].error || '').slice(0, 160) : '',
      doneStages: st.map((s, i) => (s.status === 'done' ? i + 1 : 0)).filter(Boolean),
      waitingFor: waiting ? [r.waitFor === 'review' ? 'Xem lại & chốt chặng' : 'Chọn đối tượng báo cáo'] : undefined,
    });
  }
  res.json({ items, running: runningN, total: ids.length, mock: MOCK, now: Date.now(), root: ROOT, port: LISTEN_PORT });
});
// ---------- Cập nhật phiên bản từ GitHub (cho người đã clone repo) ----------
const UPD = require('./lib/updater.js');
let updCache = { at: 0, data: null, busy: null };
app.get('/api/update/status', async (req, res) => {
  const force = req.query.force === '1';
  if (!force && updCache.data && Date.now() - updCache.at < 10 * 60 * 1000) return res.json(updCache.data);
  try {
    updCache.busy = updCache.busy || UPD.status(ROOT, { token: UPD.readToken(ROOT) });   // tránh nhiều request cùng lúc chạy git fetch
    const data = await updCache.busy; updCache = { at: Date.now(), data, busy: null };
    res.json(data);
  } catch (e) { updCache.busy = null; res.status(500).json({ supported: false, error: e.message }); }
});
app.post('/api/update/run', async (req, res) => {
  // chỉ nhận từ trang BIE chạy trên máy này (chặn trang web khác gọi vào để mở terminal)
  const o = req.get('origin'); if (o && !/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(o)) return res.status(403).json({ error: 'Origin không hợp lệ' });
  if (running.size) return res.status(409).json({ error: 'Đang có flow chạy — hãy đợi flow xong rồi cập nhật (cập nhật sẽ khởi động lại server).' });
  const r = UPD.launch(ROOT, { port: LISTEN_PORT, serverPid: process.pid, dryRun: process.env.BIE_UPDATE_DRYRUN === '1' });
  if (!r.ok) return res.status(500).json(r);
  updCache = { at: 0, data: null, busy: null };
  if (r.dryRun) return res.json(r);
  // update.ps1 ghi .update-status ngay khi cửa sổ terminal mở; không thấy sau ~12 s → báo để người dùng chạy tay
  const mark = path.join(ROOT, '.update-status'); let opened = false;
  const waitMark = async (n) => { for (let i = 0; i < n && !opened; i++) { opened = fs.existsSync(mark); if (!opened) await new Promise((k) => setTimeout(k, 300)); } };
  await waitMark(14);
  if (!opened) { UPD.launchFallback(ROOT, { port: LISTEN_PORT, serverPid: process.pid }); await waitMark(30); }
  res.json({ ...r, opened });
});
app.get('/api/runs', (req, res) => {
  const ids = fs.readdirSync(OUTPUT).filter((d) => fs.existsSync(path.join(OUTPUT, d, 'run.json')));
  res.json(ids.sort().reverse().filter((id) => isCurrentRun(loadRun(id))).map((id) => { const r = loadRun(id); return { id, status: r.status, file: r.file, createdAt: r.createdAt, requirement: (r.form && r.form.company && r.form.company.name) || '', waitFor: r.waitFor || null, reports: r.reports || {}, total: totals(r).total }; }));
});
app.get('/api/runs/:id', (req, res) => {
  if (!safeId(req.params.id)) return res.sendStatus(400);
  const run = loadRun(req.params.id); if (!run) return res.sendStatus(404);
  res.json({ ...run, totals: totals(run), running: running.has(run.id) });
});
// Đọc / tải file bất kỳ (kể cả trong thư mục con) của một chặng
app.get('/api/runs/:id/stages/:sid/*', (req, res) => {
  const { id, sid } = req.params, rel = req.params[0];
  if (!safeId(id) || !safeId(sid)) return res.sendStatus(400);
  const segs = String(rel).split('/');
  if (!segs.length || segs.some((x) => !x || x === '..' || x === '.' || !/^[^<>:"|?*\\\x00-\x1f]+$/.test(x))) return res.sendStatus(400);
  const base = path.join(runDir(id), sid), p = path.join(base, ...segs);
  if (!p.startsWith(base) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) return res.sendStatus(404);
  if (req.query.download) return res.download(p);
  if (req.query.inline && /\.(pdf|html)$/i.test(p)) return res.sendFile(p);   // xem PDF / HTML ngay trên trang (iframe)
  if (!TEXT_EXT.test(p)) return res.status(415).type('text/plain').send('(file nhị phân — hãy dùng nút tải xuống)');
  res.type('text/plain').send(rd(p));
});
// Cổng đang bị dùng (vd. một bản BIE khác trên máy này) → tự chọn cổng trống kế tiếp thay vì báo lỗi khó hiểu
function listenOn(port, tries) {
  const srv = app.listen(port, () => {
    LISTEN_PORT = port;
    console.log(`FS Analyzer chạy tại http://localhost:${port}${MOCK ? '  (MOCK mode)' : ''}`);
    console.log('Thư mục đang chạy: ' + ROOT);
    if (!MOCK) { const c = CLAUDE.check(); console.log(c.found ? `Claude Code CLI: ${c.version} (${c.source}: ${c.path})` : '⚠ ' + c.message); }
    if (port !== Number(PORT)) console.log(`⚠ Cổng ${PORT} đang được một chương trình khác dùng (có thể là bản khác trên máy bạn) → dùng cổng ${port}. Hãy mở đúng địa chỉ ở trên.`);
  });
  srv.on('error', (e) => {
    if (e.code === 'EADDRINUSE' && tries > 0) { console.log(`Cổng ${port} đang bận, thử cổng ${port + 1}…`); listenOn(port + 1, tries - 1); }
    else { console.error('Không mở được cổng: ' + e.message); process.exit(1); }
  });
}
listenOn(Number(PORT), 20);