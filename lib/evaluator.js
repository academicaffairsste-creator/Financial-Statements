'use strict';
/**
 * Evaluator độc lập cho từng chặng (cổng kiểm chứng).
 *  - Tiêu chí nghiệm thu (AC) nằm trong skills/<chặng>/assets/evaluator.md, giữa <!-- AC-BEGIN --> và <!-- AC-END -->.
 *    Dòng AC:  "- AC1 [C] nội dung"   ([C] = critical: trượt thì FAIL; không có [C] = minor: chỉ ghi chú).
 *  - Evaluator là một lượt gọi model RIÊNG, chỉ đọc (không công cụ), không viết lại kết quả — chỉ chấm.
 *  - Trả JSON:  {"verdict":"PASS|FAIL","score":0-100,"criteria":[{"id","pass","note"}],"feedback":"..."}
 *  - verdict cuối cùng do CODE quyết định từ criteria (không tin trường verdict của model): FAIL nếu có AC [C] trượt.
 */
const fs = require('fs');
const path = require('path');

const rd = (p) => { try { return fs.readFileSync(p, 'utf8'); } catch { return ''; } };
const cap = (s, n) => (s.length > n ? s.slice(0, n) + `\n…(cắt bớt ${s.length - n} ký tự)` : s);

/** Đọc danh sách AC của một chặng */
function loadAC(skillsDir, stageId) {
  const t = rd(path.join(skillsDir, stageId, 'assets', 'evaluator.md'));
  const m = t.match(/<!--\s*AC-BEGIN\s*-->([\s\S]*?)<!--\s*AC-END\s*-->/);
  if (!m) return [];
  const out = [];
  for (const line of m[1].split(/\r?\n/)) {
    const k = line.match(/^\s*[-*]\s*(AC\d+)\s*(\[C\])?\s*[:.\-–]?\s*(.+)$/i);
    if (k) out.push({ id: k[1].toUpperCase(), critical: !!k[2], text: k[3].trim() });
  }
  return out;
}

/** Gom bằng chứng (file đã sinh) cho evaluator, có giới hạn kích thước */
function gatherEvidence(runDir, stageIdx, stageIds, opts = {}) {
  const sd = path.join(runDir, stageIds[stageIdx]);
  const parts = [];
  const add = (title, text, n = 30000) => { if (text && text.trim()) parts.push(`## ${title}
${cap(text, n)}`); };
  const run = (() => { try { return JSON.parse(rd(path.join(runDir, 'run.json'))); } catch { return {}; } })();
  const c = (run.form && run.form.company) || {};
  add('Thông tin công ty người dùng nhập', ['Tên: ' + (c.name || '(trống)'), 'Ngành: ' + (c.industry || '(trống)'), 'Niêm yết: ' + (c.listed || ''), 'Đơn vị tiền: ' + (c.currency || ''), 'Chủ doanh nghiệp muốn biết: ' + (c.ownerGoals || '(trống)'), 'Nhà đầu tư quan tâm: ' + (c.investorGoals || '(trống)')].join('\n'), 3000);
  // Số liệu do CODE tính (nguồn sự thật cho mã M#) — pre.js đã in vào pre.log của chặng
  const pre = rd(path.join(sd, 'pre.log'));
  if (pre) add('SỐ LIỆU DO CODE TÍNH (pre.js — nguồn sự thật cho mã M#; mọi con số trong kết quả phải khớp)', pre, 22000);
  if (stageIdx > 0 && stageIdx <= 3) add('Kết quả chặng 1 (Thông tin công ty) — rút gọn', rd(path.join(runDir, stageIds[0], 'result.md')), 4000);
  if (stageIdx >= 4) for (let i = 0; i <= 3; i++) add(`Kết quả chặng ${i + 1} (${stageIds[i]})`, rd(path.join(runDir, stageIds[i], 'result.md')), 7000);
  // Sản phẩm của chính chặng
  add(`KẾT QUẢ CẦN CHẤM: ${stageIds[stageIdx]}/result.md`, rd(path.join(sd, 'result.md')), 40000);
  for (const f of opts.handoffFiles || []) add(`${stageIds[stageIdx]}/${f}`, rd(path.join(sd, f)), 16000);
  for (const f of opts.extraFiles || []) if (!(f === 'metrics.json' || f === 'data-checks.json')) add(`${stageIds[stageIdx]}/${f}`, rd(path.join(sd, f)), 14000);
  const post = rd(path.join(sd, 'post.log'));
  if (post) add('Log post.js (đuôi)', post.slice(-4000), 4000);
  return parts.join('\n\n');
}

function buildEvalPrompt({ stageName, stageIdx, ac, evidence, attempt }) {
  return [
    '# VAI TRÒ',
    `Bạn là EVALUATOR ĐỘC LẬP, nghiêm khắc, chỉ ĐỌC và CHẤM chặng ${stageIdx + 1} "${stageName}" (lần chạy thứ ${attempt}). Bạn KHÔNG viết lại kết quả, KHÔNG sửa, KHÔNG khen chung chung.`,
    'Chấm từng tiêu chí nghiệm thu (AC) bằng bằng chứng CỤ THỂ trích từ kết quả (tên cột, mã, con số). Không đủ bằng chứng = trượt. Số liệu/tên không có trong dữ liệu hoặc EDA = bịa = trượt.',
    '',
    '# TIÊU CHÍ NGHIỆM THU (AC)',
    ac.map((c) => `- ${c.id}${c.critical ? ' [CRITICAL]' : ' [minor]'}: ${c.text}`).join('\n'),
    '',
    '# BẰNG CHỨNG',
    evidence,
    '',
    '# ĐỊNH DẠNG TRẢ LỜI',
    'Chỉ trả về MỘT khối JSON hợp lệ (không giải thích ngoài JSON, không bọc ```):',
    '{"score": <0-100>, "criteria": [{"id": "AC1", "pass": true|false, "note": "bằng chứng ngắn, dưới 200 ký tự"}], "feedback": "Danh sách việc CẦN SỬA, ngắn gọn, đánh số, nói rõ sửa ở đâu (để model sinh lại làm theo). Để trống nếu mọi AC đạt."}',
    `Phải có đúng ${ac.length} phần tử trong "criteria", cùng id với danh sách AC.`,
  ].join('\n');
}

/** Phân tích câu trả lời của evaluator → { verdict, score, criteria, feedback, failedCritical, parseError? } */
function parseVerdict(text, ac) {
  const s = String(text || '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  let j = null;
  if (a >= 0 && b > a) { try { j = JSON.parse(s.slice(a, b + 1)); } catch { j = null; } }
  if (!j || !Array.isArray(j.criteria)) return { verdict: 'ERROR', score: null, criteria: [], feedback: '', failedCritical: [], parseError: 'Evaluator không trả JSON hợp lệ' };
  const byId = new Map(j.criteria.map((c) => [String(c.id || '').toUpperCase(), c]));
  const criteria = ac.map((c) => {
    const r = byId.get(c.id);
    // thiếu tiêu chí trong câu trả lời = coi như không chứng minh được → trượt
    return { id: c.id, critical: c.critical, text: c.text, pass: r ? r.pass === true : false, note: r ? String(r.note || '').slice(0, 300) : '(evaluator không chấm tiêu chí này)' };
  });
  const failedCritical = criteria.filter((c) => c.critical && !c.pass).map((c) => c.id);
  const passN = criteria.filter((c) => c.pass).length;
  const score = Number.isFinite(+j.score) ? Math.max(0, Math.min(100, Math.round(+j.score))) : Math.round((passN / Math.max(1, criteria.length)) * 100);
  let feedback = String(j.feedback || '').trim();
  if (failedCritical.length && !feedback) feedback = criteria.filter((c) => !c.pass).map((c, i) => `${i + 1}. ${c.id}: ${c.note}`).join('\n');
  return { verdict: failedCritical.length ? 'FAIL' : 'PASS', score, criteria, feedback, failedCritical };
}

function toMarkdown(ev, stageName) {
  const L = [`# Đánh giá độc lập — ${stageName}`, '', `- Kết luận: **${ev.verdict}** · điểm ${ev.score ?? '—'}/100 · lần chạy ${ev.attempt}${ev.model ? ' · model ' + ev.model : ''}`, '', '| AC | Mức | Đạt | Ghi chú |', '|---|---|---|---|'];
  for (const c of ev.criteria || []) L.push(`| ${c.id} | ${c.critical ? 'critical' : 'minor'} | ${c.pass ? '✅' : '❌'} | ${String(c.note || '').replace(/\|/g, '/').replace(/\n/g, ' ')} |`);
  if (ev.feedback) L.push('', '## Cần sửa', ev.feedback);
  if (ev.history && ev.history.length > 1) L.push('', '## Lịch sử các lần', ...ev.history.map((h) => `- Lần ${h.attempt}: ${h.verdict} (${h.score ?? '—'}/100)${h.failed && h.failed.length ? ' — trượt: ' + h.failed.join(', ') : ''}`));
  return L.join('\n') + '\n';
}

module.exports = { loadAC, gatherEvidence, buildEvalPrompt, parseVerdict, toMarkdown };
