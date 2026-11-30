'use strict';
/**
 * Script dùng chung cho SKILL các chặng Balance Sheet / Cash Flow / P&L (gọi từ skills/<chặng>/scripts/pre.js, post.js).
 *  - pre(kind):  kiểm tra dữ liệu → tính chỉ số bằng code → in Markdown (đưa vào prompt) + ghi metrics.json, data-checks.json
 *  - post(kind): thay token {M#} bằng số thật, kiểm tra mã M# có tồn tại, ghi post-check.json
 * Quy ước: stdout của pre = nội dung đưa vào prompt; lỗi nặng → exit ≠ 0 (chặng báo lỗi).
 */
const fs = require('fs');
const path = require('path');
const S = require('./fs-store.js');
const C = require('./fs-calc.js');
const T = require('./fs-tokens.js');
const V = require('./fs-validate.js');
const RT = require('./fs-rate.js');

const rdJson = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const companyOf = (runDir) => ((rdJson(path.join(runDir, 'run.json')) || {}).form || {}).company || {};
const SEV_ICON = { error: '❌', warn: '⚠️', info: 'ℹ️' };

function issuesMd(issues) {
  if (!issues.length) return '- Không có cảnh báo: dữ liệu khớp các phép kiểm tra (cân đối, cộng dồn, đối chiếu chéo).';
  return issues.map((i) => `- ${SEV_ICON[i.sev] || ''} [${i.code}] ${i.msg}`).join('\n');
}
function commonMd(rows, periods, title) {
  if (!rows.length) return '';
  const f = (v) => (v == null ? '—' : (v * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) + '%');
  return [`\n### ${title}`, `| Khoản mục | ${periods.join(' | ')} |`, `|---|${periods.map(() => '---').join('|')}|`, ...rows.map((r) => `| ${r.name} | ${r.values.map(f).join(' | ')} |`)].join('\n');
}

function slimRatio(r) { return { code: r.code, id: r.id, group: r.group, name: r.name, formula: r.formula, fmt: r.fmt, better: r.better, available: r.available, values: r.values, last: r.last, prev: r.prev, delta: r.delta ?? null, deltaPct: r.deltaPct ?? null, trend: r.trend || null, favorable: r.favorable ?? null }; }

function pre(kind, runDir, stageDir) {
  const stmts = S.load(runDir); const st = stmts[kind];
  if (!st) { console.error(`Chưa có dữ liệu ${S.KIND_NAME[kind]} — hãy nạp file ở trang Analysis.`); process.exit(2); }
  const company = companyOf(runDir);
  const val = V.validateAll(stmts); const issues = val.issues[kind] || [];
  const calc = C.compute(stmts, company); const groups = S.STAGE_GROUPS[kind];
  const mine = calc.ratios.filter((r) => groups.includes(r.group));
  fs.mkdirSync(stageDir, { recursive: true });
  fs.writeFileSync(path.join(stageDir, 'data-checks.json'), JSON.stringify({ kind, file: st.file, sheet: st.sheet, ref: st.ref, unit: st.unit, source: st.source, periods: st.periods.map((p) => p.label), edited: !!st.edited, issues, errors: issues.filter((i) => i.sev === 'error').length, warns: issues.filter((i) => i.sev === 'warn').length }, null, 2));
  fs.writeFileSync(path.join(stageDir, 'metrics.json'), JSON.stringify({ kind, unit: calc.unit, days: calc.days, periods: calc.periods, ratios: mine.map(slimRatio) }, null, 2));
  const out = [];
  out.push(`# KIỂM TRA DỮ LIỆU ${S.KIND_NAME[kind].toUpperCase()} (do code chạy)`, `File: ${st.file} · sheet "${st.sheet}" · vùng ${st.ref} · ${st.periods.length} kỳ (${st.periods.map((p) => p.label).join(', ')}) · ${st.rows.length} dòng${st.edited ? ' · NGƯỜI DÙNG ĐÃ SỬA TAY trong web' : ''}`, `Nguồn: ${st.source || '(không ghi)'} · Đơn vị: ${st.unit || '(chưa rõ)'}`);
  out.push(`\n## Kết quả kiểm tra (${issues.filter((i) => i.sev === 'error').length} lỗi · ${issues.filter((i) => i.sev === 'warn').length} cảnh báo)`, issuesMd(issues));
  if (issues.some((i) => i.sev === 'error')) out.push('\n> Lưu ý: người dùng chọn chạy dù còn lỗi ở trên. Phải nêu rõ trong kết quả các chỉ số/kết luận bị ảnh hưởng và gắn nhãn [Dữ liệu chưa chắc chắn].');
  out.push('\n' + S.keyTableMd(st, kind));
  if (kind === 'bs') out.push(commonMd(calc.bsCommon, calc.periods, 'Cơ cấu Balance Sheet (% tổng tài sản — common-size)'));
  if (kind === 'pnl') out.push(commonMd(calc.pnlCommon, calc.periods, 'Cơ cấu P&L (% doanh số thuần — common-size)'));
  out.push('\n' + C.toMarkdown(calc, groups));
  out.push('\n## Cách trích số\nViết số bằng token, ví dụ `{M12}` (kỳ cuối), `{M12@2015}`, `{M12:prev}`, `{M12:delta}`, `{' + (kind === 'bs' ? 'bs.ta' : kind === 'cf' ? 'cf.cfo' : 'pnl.ni') + '}` — script sẽ thay bằng số thật. KHÔNG tự gõ con số.');
  console.log(out.join('\n'));
}

function post(kind, runDir, stageDir) {
  const f = path.join(stageDir, 'result.md'); let text = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  if (!text.trim()) { console.error('result.md trống — model không trả nội dung.'); process.exit(3); }
  const stmts = S.load(runDir); const calc = C.compute(stmts, companyOf(runDir));
  const r = T.resolve(text, calc);
  const valid = new Set(calc.ratios.filter((x) => x.available).map((x) => x.code));
  const cited = T.citedCodes(r.text);
  const unknown = cited.filter((c) => !valid.has(c));
  const mine = new Set(calc.ratios.filter((x) => S.STAGE_GROUPS[kind].includes(x.group) && x.available).map((x) => x.code));
  const note = [];
  if (r.bad.length) note.push(`token không giải được: ${r.bad.join(', ')}`);
  if (unknown.length) note.push(`mã không tồn tại/không tính được: ${unknown.join(', ')}`);
  if (!cited.some((c) => mine.has(c))) note.push('chưa trích mã M# nào của chặng này làm bằng chứng');
  if (note.length) r.text += `\n\n> ⚠ Kiểm tra tự động: ${note.join(' · ')}.\n`;
  fs.writeFileSync(f, r.text, 'utf8');
  fs.writeFileSync(path.join(stageDir, 'post-check.json'), JSON.stringify({ kind, replacedTokens: r.used, badTokens: r.bad, unknownCodes: unknown, citedOwn: cited.filter((c) => mine.has(c)).length }, null, 2));
  console.log(`post ${kind}: ${r.used.length} mã M# được thay số, ${r.bad.length} token lỗi, ${unknown.length} mã lạ, trích ${cited.filter((c) => mine.has(c)).length} mã của chặng.`);
}

/** Chặng Analysis: gom 3 báo cáo → chấm nhóm chỉ số bằng code → tables.json (màn hình Review hiển thị) + Markdown cho prompt */
function preAnalysis(runDir, stageDir) {
  const stmts = S.load(runDir); const miss = S.KINDS.filter((k) => !stmts[k]);
  if (miss.length) { console.error('Thiếu dữ liệu: ' + miss.map((k) => S.KIND_NAME[k]).join(', ')); process.exit(2); }
  const calc = C.compute(stmts, companyOf(runDir)); const rated = RT.rateAll(calc);
  fs.mkdirSync(stageDir, { recursive: true });
  fs.writeFileSync(path.join(stageDir, 'tables.json'), JSON.stringify(rated, null, 2));
  const out = [RT.toMarkdown(rated)];
  out.push('\n' + C.toMarkdown(calc, ['DuPont 3 bước', 'Cơ cấu & chất lượng', 'Định giá']));
  out.push('\n## Cách trích số\nViết số bằng token `{M12}` (kỳ cuối), `{M12:prev}`, `{M12:delta}`, `{M12@2015}`… — script thay bằng số thật. Không tự gõ số, không đổi mức đánh giá của code.');
  console.log(out.join('\n'));
}
function postAnalysis(runDir, stageDir) {
  const f = path.join(stageDir, 'result.md'); let text = fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '';
  if (!text.trim()) { console.error('result.md trống — model không trả nội dung.'); process.exit(3); }
  const calc = C.compute(S.load(runDir), companyOf(runDir)); const r = T.resolve(text, calc);
  const valid = new Set(calc.ratios.filter((x) => x.available).map((x) => x.code)); const cited = T.citedCodes(r.text); const unknown = cited.filter((c) => !valid.has(c));
  const note = [];
  if (r.bad.length) note.push(`token không giải được: ${r.bad.join(', ')}`);
  if (unknown.length) note.push(`mã không tồn tại/không tính được: ${unknown.join(', ')}`);
  if (!cited.length) note.push('chưa trích mã M# nào làm bằng chứng');
  if (note.length) r.text += `\n\n> ⚠ Kiểm tra tự động: ${note.join(' · ')}.\n`;
  fs.writeFileSync(f, r.text, 'utf8');
  fs.writeFileSync(path.join(stageDir, 'post-check.json'), JSON.stringify({ kind: 'analysis', replacedTokens: r.used, badTokens: r.bad, unknownCodes: unknown, cited: cited.length }, null, 2));
  console.log(`post analysis: ${r.used.length} mã M# được thay số, ${r.bad.length} token lỗi, ${unknown.length} mã lạ, trích ${cited.length} mã.`);
}

module.exports = { pre, post, preAnalysis, postAnalysis, slimRatio, companyOf };
