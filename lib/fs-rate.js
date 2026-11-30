'use strict';
/**
 * Chấm tốt / xấu cho từng chỉ số và gom thành 3 bảng (Balance Sheet · P&L · Cash Flow) — do CODE làm, model chỉ đọc kết quả.
 * Nguyên tắc (CLAUDE.md): so sánh theo thời gian trước (kỳ cuối vs kỳ trước), rồi mới so ngưỡng tham khảo
 * (knowledge-base/rulesets/fs-reading.md — ngưỡng chỉ là ước lượng, phụ thuộc ngành).
 * Mức: good (Tốt) · stable (Ổn định) · watch (Cần theo dõi) · bad (Yếu) · na (Chưa đánh giá — không có kỳ so sánh hoặc chỉ số không có chiều tốt/xấu).
 */
const { fmtVal } = require('./fs-calc.js');
const { STAGE_GROUPS } = require('./fs-store.js');

const LABEL = { good: 'Tốt', stable: 'Ổn định', watch: 'Cần theo dõi', bad: 'Yếu', na: 'Chưa đánh giá' };
const ORDER = ['good', 'stable', 'watch', 'bad'];
const worse = (a, b) => (ORDER.indexOf(a) >= ORDER.indexOf(b) ? a : b);

// Ngưỡng tham khảo theo mã chỉ số: trả { level, why } hoặc null (không có ý kiến tuyệt đối)
const LEVEL = {
  current_ratio: (v) => (v < 1 ? { level: 'bad', why: 'dưới 1,0 — tài sản ngắn hạn không phủ nợ ngắn hạn' } : v < 1.5 ? { level: 'watch', why: 'dưới 1,5 — đệm thanh khoản mỏng (ngưỡng tham khảo, tuỳ ngành)' } : { level: 'good', why: 'trên 1,5 (ngưỡng tham khảo, tuỳ ngành)' }),
  interest_cover: (v) => (v < 1 ? { level: 'bad', why: 'dưới 1,0 — lợi nhuận không đủ trả lãi vay' } : v < 1.5 ? { level: 'watch', why: 'dưới 1,5 — vùng thận trọng' } : { level: 'good', why: 'từ 1,5 trở lên' }),
  debt_ratio: (v) => (v > 0.7 ? { level: 'watch', why: 'trên 70% — vùng thận trọng (ngành hạ tầng/bất động sản thường cao hơn)' } : null),
  nwc: (v) => (v < 0 ? { level: 'watch', why: 'vốn lưu động ròng âm' } : null),
  cash_conversion: (v) => (v < 0 ? { level: 'bad', why: 'CFO âm trong khi có lãi — lợi nhuận chưa thành tiền' } : v < 0.8 ? { level: 'watch', why: 'dưới 0,8 — lợi nhuận chưa thành tiền đầy đủ' } : null),
  accruals: (v) => (v > 0.05 ? { level: 'watch', why: 'trên 5% tổng tài sản — cảnh báo chất lượng lợi nhuận' } : null),
  fcf: (v) => (v < 0 ? { level: 'bad', why: 'FCF âm — hoạt động kinh doanh chưa đủ tiền cho đầu tư' } : null),
  cfo_to_rev: (v) => (v < 0 ? { level: 'bad', why: 'CFO âm' } : null),
  ros: (v) => (v < 0 ? { level: 'bad', why: 'lỗ ròng' } : null),
  roa: (v) => (v < 0 ? { level: 'bad', why: 'ROA âm' } : null),
  roe: (v) => (v < 0 ? { level: 'bad', why: 'ROE âm' } : null),
  gross_margin: (v) => (v < 0 ? { level: 'bad', why: 'lãi gộp âm' } : null),
  op_margin: (v) => (v < 0 ? { level: 'bad', why: 'EBIT âm' } : null),
};

function trendOf(r) {
  if (!r.prev || r.better === 'none' || r.delta == null) return null;
  const rel = r.deltaPct == null ? null : Math.abs(r.deltaPct);
  if (rel != null && rel < 0.02) return { level: 'stable', why: 'gần như không đổi so với kỳ trước' };
  const pc = rel == null ? '' : ` (${(rel * 100).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}%)`;
  if (r.favorable === true) return { level: 'good', why: `${r.delta > 0 ? 'tăng' : 'giảm'}${pc} so với kỳ trước — chiều thuận lợi` };
  if (r.favorable === false) return { level: rel != null && rel >= 0.1 ? 'bad' : 'watch', why: `${r.delta > 0 ? 'tăng' : 'giảm'}${pc} so với kỳ trước — chiều bất lợi` };
  return null;
}

function rateOne(r) {
  const lv = r.last && LEVEL[r.id] ? LEVEL[r.id](r.last.value) : null, tr = trendOf(r);
  const cands = [lv, tr].filter(Boolean);
  if (!cands.length) return { rating: 'na', note: r.better === 'none' ? 'Không có chiều tốt/xấu rõ ràng — chỉ để đối chiếu' : 'Chưa có kỳ so sánh' };
  let rating = cands.map((x) => x.level).reduce(worse);
  if (lv && lv.level === 'good' && tr && tr.level === 'bad') rating = 'watch';   // mức còn tốt nhưng đang xấu đi nhanh
  return { rating, note: cands.map((x) => x.why).join('; ') };
}

const TABLES = [
  { id: 'bs', title: 'Bảng 1 — Balance Sheet', sub: 'Thanh khoản · Đòn bẩy · Cơ cấu & chất lượng tài sản' },
  { id: 'pnl', title: 'Bảng 2 — P&L', sub: 'Sinh lời · Hiệu quả hoạt động · Tăng trưởng · DuPont' },
  { id: 'cf', title: 'Bảng 3 — Cash Flow', sub: 'Dòng tiền và khả năng chuyển lợi nhuận thành tiền' },
];

/** calc = kết quả C.compute(). Trả về { unit, periodLast, periodPrev, tables:[{id,title,sub,groups:[{group,rows[]}],summary}] } */
function rateAll(calc) {
  const lastP = calc.periods[calc.periods.length - 1] || '', prevP = calc.periods[calc.periods.length - 2] || '';
  const tables = TABLES.map((t) => {
    const groups = []; const summary = { good: 0, stable: 0, watch: 0, bad: 0, na: 0 };
    for (const gname of STAGE_GROUPS[t.id]) {
      const rows = calc.ratios.filter((r) => r.group === gname && r.available).map((r) => {
        const { rating, note } = rateOne(r); summary[rating]++;
        return {
          code: r.code, id: r.id, name: r.name, last: r.last ? fmtVal(r.last.value, r.fmt) : '—', prev: r.prev ? fmtVal(r.prev.value, r.fmt) : '—',
          trend: r.trend || null, deltaPct: r.deltaPct == null ? null : Math.round(r.deltaPct * 1000) / 10, rating, ratingLabel: LABEL[rating], note,
        };
      });
      if (rows.length) groups.push({ group: gname, rows });
    }
    const rated = summary.good + summary.stable + summary.watch + summary.bad;
    const overall = !rated ? 'na' : summary.bad >= 2 || summary.bad / rated >= 0.3 ? 'bad' : summary.bad + summary.watch >= Math.ceil(rated / 2) ? 'watch' : summary.good >= summary.stable ? 'good' : 'stable';
    return { id: t.id, title: t.title, sub: t.sub, groups, summary, overall, overallLabel: LABEL[overall] };
  });
  return { unit: calc.unit || '', periodLast: lastP, periodPrev: prevP, labels: LABEL, tables };
}

/** Markdown cho prompt: 3 bảng + cách chấm. */
function toMarkdown(rated) {
  const L = [`# 3 BẢNG NHÓM CHỈ SỐ ĐÃ CHẤM BẰNG CODE (kỳ cuối ${rated.periodLast} so với ${rated.periodPrev || '—'}; đơn vị tiền: ${rated.unit || 'chưa rõ'})`,
    'Mức đánh giá (Tốt / Ổn định / Cần theo dõi / Yếu) do code quyết định theo: (1) xu hướng so kỳ trước, (2) ngưỡng tham khảo (tuỳ ngành). Model KHÔNG tự đổi mức; chỉ giải thích và nối các bảng với nhau.'];
  for (const t of rated.tables) {
    const s = t.summary; L.push(`\n## ${t.title} — ${t.sub}`, `Tổng quan: **${t.overallLabel}** (${s.good} tốt · ${s.stable} ổn định · ${s.watch} cần theo dõi · ${s.bad} yếu · ${s.na} chưa đánh giá)`);
    for (const g of t.groups) {
      L.push(`\n### ${g.group}`, '| Mã | Chỉ số | Kỳ cuối | Kỳ trước | Mức | Lý do |', '|---|---|---|---|---|---|');
      for (const r of g.rows) L.push(`| ${r.code} | ${r.name} | ${r.last} | ${r.prev} | ${r.ratingLabel} | ${r.note} |`);
    }
  }
  return L.join('\n');
}

module.exports = { rateAll, rateOne, toMarkdown, LABEL };
