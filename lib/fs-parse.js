'use strict';
/**
 * Đọc file Excel/CSV của báo cáo tài chính (Balance Sheet / Cash Flow / P&L).
 *  - detectCandidates(): liệt kê các "bảng ứng viên" (mỗi sheet, mỗi Excel Table, mỗi khối dữ liệu cách nhau ≥2 dòng trống)
 *    để giao diện bắt người dùng chọn ĐÚNG 1 bảng khi file có nhiều hơn 1.
 *  - parseStatement(): biến 1 bảng ứng viên thành statement chuẩn { periods, rows, unit, source }.
 *  - mapKeys(): nhận diện các dòng chuẩn (tổng tài sản, doanh thu thuần, CFO...) theo nhãn tiếng Việt / tiếng Anh.
 */
const XLSX = require('xlsx');
const AdmZip = require('adm-zip');

// ---------- tiện ích chuỗi ----------
const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();
// bỏ số thứ tự đầu dòng: "I.", "1.", "A:", "13b.", "- "
const stripNo = (s) => String(s || '').replace(/^\s*[-–•]?\s*(?:[ivxlc]{1,5}|\d{1,2}[a-z]?|[a-z])\s*[.:)]\s+/i, '').replace(/^\s*[-–•]\s*/, '').trim();
const key = (label) => norm(stripNo(label));

const PERIOD_RE = /^(?:(?:q[1-4]|h[12]|fy|nam|year|quy|thang)[\s\-/_.]*)?((?:19|20)\d{2})(?:\s*\(.*\))?(?:[\s\-/_.]*(?:q[1-4]|h[12]))?$/i;
const asPeriod = (v) => {
  if (v == null || v === '') return null;
  if (typeof v === 'number') return Number.isInteger(v) && v >= 1990 && v <= 2100 ? { label: String(v), year: v } : null;
  const t = String(v).trim(); const m = norm(t).replace(/ /g, '').match(PERIOD_RE) || t.match(PERIOD_RE);
  const y = m && Number(m[1]); return y ? { label: t, year: y } : null;
};
function toNum(v) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  if (v == null) return null; let t = String(v).trim(); if (!t || /^[-–—]$/.test(t)) return null;
  let neg = false; if (/^\(.*\)$/.test(t)) { neg = true; t = t.slice(1, -1); }
  t = t.replace(/[\s %]/g, '');
  if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '').replace(',', '.');        // 1.234.567,89
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(t)) t = t.replace(/,/g, '');                     // 1,234,567.89
  else if (/^-?\d+,\d+$/.test(t)) t = t.replace(',', '.');                                      // 12,5
  if (!/^[-+]?\d+(\.\d+)?(e[-+]?\d+)?$/i.test(t)) return NaN;                                   // NaN = có nội dung nhưng không phải số
  const n = Number(t); return neg ? -n : n;
}

// ---------- đọc workbook ----------
function readWorkbook(buf, filename) {
  if (/\.(csv|tsv)$/i.test(filename || '')) {
    const txt = Buffer.from(buf).toString('utf8').replace(/^﻿/, ''); const first = txt.split(/\r?\n/, 1)[0] || '';
    const cnt = (ch) => first.split(ch).length - 1; const FS = cnt('\t') > cnt(',') && cnt('\t') > cnt(';') ? '\t' : cnt(';') > cnt(',') ? ';' : ',';
    return { wb: XLSX.read(txt, { type: 'string', raw: true, FS }), zip: null };
  }
  const wb = XLSX.read(buf, { type: 'buffer', cellFormula: true, cellNF: false });
  let zip = null; try { zip = new AdmZip(Buffer.from(buf)); } catch { /* không phải zip (xls cũ) */ }
  return { wb, zip };
}

// Excel Table (ListObject): sheet -> [{name, ref}]
function excelTables(zip) {
  const out = {}; if (!zip) return out;
  try {
    const txt = (n) => { const e = zip.getEntry(n); return e ? e.getData().toString('utf8') : ''; };
    const wbx = txt('xl/workbook.xml'), rels = txt('xl/_rels/workbook.xml.rels');
    const target = {}; for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) { const id = (m[0].match(/\bId="([^"]+)"/) || [])[1], t = (m[0].match(/\bTarget="([^"]+)"/) || [])[1]; if (id && t) target[id] = t.replace(/^\/?(xl\/)?/, ''); }
    for (const m of wbx.matchAll(/<sheet\b[^>]*>/g)) {
      const name = (m[0].match(/\bname="([^"]*)"/) || [])[1], rid = (m[0].match(/\br:id="([^"]+)"/) || [])[1];
      const file = target[rid]; if (!name || !file) continue;
      const base = file.split('/').pop(); const srels = txt('xl/worksheets/_rels/' + base + '.rels');
      for (const t of srels.matchAll(/Target="([^"]*tables\/[^"]+)"/g)) {
        const tx = txt('xl/tables/' + t[1].split('/').pop()); const ref = (tx.match(/<table\b[^>]*\bref="([^"]+)"/) || [])[1]; const dn = (tx.match(/<table\b[^>]*\bdisplayName="([^"]+)"/) || [])[1];
        if (ref) (out[decodeURIComponent(name.replace(/&amp;/g, '&'))] = out[name] || []).push({ name: dn || 'Table', ref });
      }
    }
  } catch { /* bỏ qua */ }
  return out;
}

function sheetMatrix(ws, ref) {
  const r = ref ? XLSX.utils.decode_range(ref) : XLSX.utils.decode_range(ws['!ref'] || 'A1');
  const m = []; let formulas = 0, nums = 0;
  for (let R = r.s.r; R <= r.e.r; R++) {
    const row = [];
    for (let C = r.s.c; C <= r.e.c; C++) {
      const c = ws[XLSX.utils.encode_cell({ r: R, c: C })];
      if (!c) { row.push(null); continue; }
      if (c.t === 'n') { nums++; if (c.f) formulas++; }
      row.push(c.v === undefined || c.v === '' ? null : c.v);
    }
    m.push(row);
  }
  return { matrix: m, origin: { r: r.s.r, c: r.s.c }, formulaShare: nums ? formulas / nums : 0 };
}
const rowEmpty = (row) => row.every((v) => v == null || String(v).trim() === '');
function trimMatrix(m) {
  let rs = 0, re = m.length - 1; while (rs <= re && rowEmpty(m[rs])) rs++; while (re >= rs && rowEmpty(m[re])) re--;
  const rows = m.slice(rs, re + 1); if (!rows.length) return { rows: [], dr: rs, dc: 0 };
  const w = Math.max(...rows.map((r) => r.length)); let cs = w, ce = -1;
  for (const r of rows) for (let c = 0; c < w; c++) if (r[c] != null && String(r[c]).trim() !== '') { cs = Math.min(cs, c); ce = Math.max(ce, c); }
  return { rows: rows.map((r) => r.slice(cs, ce + 1)), dr: rs, dc: cs };
}
function splitBlocks(m) {
  const blocks = []; let cur = null, gap = 0;
  m.forEach((row, i) => {
    if (rowEmpty(row)) { gap++; if (cur && gap >= 2) { blocks.push(cur); cur = null; } return; }
    if (!cur) cur = { from: i, to: i }; cur.to = i; gap = 0;
  });
  if (cur) blocks.push(cur);
  return blocks.filter((b) => b.to - b.from >= 2);   // bỏ khối quá nhỏ (ghi chú 1–2 dòng)
}

// ---------- phân loại báo cáo ----------
const KIND_HINT = {
  bs: { sheet: /^(bs|bcdkt|bang ?can ?doi|balance)/i, words: ['tai san', 'nguon von', 'tong cong tai san', 'no phai tra', 'von chu so huu', 'total assets', 'liabilities', 'equity', 'tai san ngan han'] },
  cf: { sheet: /^(cf|lctt|luu ?chuyen|cash ?flow)/i, words: ['luu chuyen', 'hoat dong kinh doanh', 'hoat dong dau tu', 'hoat dong tai chinh', 'cash flow', 'operating activities', 'investing', 'financing'] },
  pnl: { sheet: /^(pnl|p&l|pl|kqkd|ket ?qua|income|profit)/i, words: ['doanh thu', 'doanh so', 'gia von', 'loi nhuan', 'lai gop', 'chi phi ban hang', 'revenue', 'cost of goods', 'gross profit', 'net income', 'truoc thue'] },
};
function classify(sheetName, labels) {
  const text = labels.map(norm).join(' | '); const res = {};
  for (const [k, h] of Object.entries(KIND_HINT)) {
    let s = h.sheet.test(String(sheetName || '').trim()) ? 6 : 0;
    for (const w of h.words) if (text.includes(w)) s += 1;
    res[k] = s;
  }
  const best = Object.entries(res).sort((a, b) => b[1] - a[1])[0];
  return { scores: res, guess: best[1] >= 3 ? best[0] : null };
}

/** Liệt kê bảng ứng viên trong file (để giao diện bắt chọn 1). */
function detectCandidates(buf, filename) {
  const { wb, zip } = readWorkbook(buf, filename); const tables = excelTables(zip); const out = [];
  wb.SheetNames.forEach((sn, si) => {
    const ws = wb.Sheets[sn]; if (!ws || !ws['!ref']) return;
    const hidden = !!(wb.Workbook && wb.Workbook.Sheets && wb.Workbook.Sheets[si] && wb.Workbook.Sheets[si].Hidden);
    const defs = tables[sn] || [];
    const add = (ref, kind, title) => {
      const { matrix, origin, formulaShare } = sheetMatrix(ws, ref); const t = trimMatrix(matrix); if (t.rows.length < 3) return;
      const labels = t.rows.map((r) => r.find((v) => typeof v === 'string' && v.trim()) || '').filter(Boolean);
      const cl = classify(sn, labels); const nums = t.rows.reduce((a, r) => a + r.filter((v) => typeof v === 'number').length, 0);
      const startR = origin.r + t.dr, startC = origin.c + t.dc;
      const rng = XLSX.utils.encode_range({ r: startR, c: startC }, { r: startR + t.rows.length - 1, c: startC + Math.max(...t.rows.map((r) => r.length)) - 1 });
      out.push({
        id: `${si}:${rng}`, sheet: sn, ref: rng, kind, title, hidden, rows: t.rows.length, cols: Math.max(...t.rows.map((r) => r.length)), numbers: nums,
        calculated: formulaShare > 0.4, scores: cl.scores, guess: cl.guess,
        preview: t.rows.slice(0, 7).map((r) => r.slice(0, 7).map((v) => (v == null ? '' : typeof v === 'number' ? (Math.abs(v) < 1e4 && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v) : String(v).slice(0, 38)))),
      });
    };
    if (defs.length) defs.forEach((d) => add(d.ref, 'table', d.name));
    else {
      const { matrix, origin } = sheetMatrix(ws); const blocks = splitBlocks(matrix);
      if (blocks.length > 1) blocks.forEach((b, k) => add(XLSX.utils.encode_range({ r: origin.r + b.from, c: origin.c }, { r: origin.r + b.to, c: XLSX.utils.decode_range(ws['!ref']).e.c }), 'block', `Khối ${k + 1}`));
      else add(null, 'sheet', sn);
    }
  });
  return out;
}

/** Bảng ứng viên phù hợp nhất cho 1 loại báo cáo (để chọn sẵn). */
function bestFor(cands, kind) {
  const ok = cands.filter((c) => !c.hidden && !c.calculated && c.numbers >= 6);
  const pool = ok.length ? ok : cands;
  return pool.slice().sort((a, b) => (b.scores[kind] || 0) - (a.scores[kind] || 0) || b.numbers - a.numbers)[0] || null;
}

// ---------- đọc 1 bảng thành statement ----------
function findHeader(rows) {
  for (let i = 0; i < Math.min(rows.length, 25); i++) {
    const ps = rows[i].map((v, c) => ({ c, p: asPeriod(v) })).filter((x) => x.p);
    if (ps.length >= 2) return { row: i, cols: ps };
  }
  return null;
}
function transpose(rows) {
  const w = Math.max(...rows.map((r) => r.length)); return Array.from({ length: w }, (_, c) => rows.map((r) => (r[c] == null ? null : r[c])));
}
function parseStatement(buf, filename, cand) {
  const { wb } = readWorkbook(buf, filename); const sn = cand.sheet; const ws = wb.Sheets[sn]; if (!ws) throw new Error(`Không thấy sheet "${sn}"`);
  const { matrix } = sheetMatrix(ws, cand.ref); let rows = trimMatrix(matrix).rows; const notes = [];
  let h = findHeader(rows);
  if (!h) { const t = transpose(rows); const h2 = findHeader(t); if (h2) { rows = t; h = h2; notes.push('Bảng đặt kỳ ở cột dọc — đã tự xoay thành kỳ nằm ngang.'); } }
  if (!h) throw new Error('Không tìm thấy hàng tiêu đề kỳ (năm/quý, ví dụ 2019, 2020). Hãy chọn bảng khác hoặc kiểm tra file.');
  // cột nhãn: cột bên trái hàng tiêu đề có nhiều chữ nhất
  const firstPc = h.cols[0].c; let labelCol = 0, best = -1;
  for (let c = 0; c < firstPc; c++) { const n = rows.slice(h.row + 1).filter((r) => typeof r[c] === 'string' && r[c].trim()).length; if (n > best) { best = n; labelCol = c; } }
  if (firstPc === 0) throw new Error('Không thấy cột tên chỉ tiêu (cột chữ bên trái các kỳ).');
  // thông tin phụ: dòng phía trên tiêu đề (nguồn, đơn vị)
  const meta = rows.slice(0, h.row).flat().filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim());
  const unitRaw = meta.find((t) => /don vi|unit|trieu|ty dong|nghin|vnd|usd|million|billion/i.test(norm(t))) || '';
  const source = meta.find((t) => /nguon|source/i.test(norm(t))) || '';
  const periods = h.cols.map((x) => ({ label: String(x.p.year === Number(String(x.p.label)) ? x.p.label : x.p.label), year: x.p.year, col: x.c }));
  const out = []; let blankRows = 0;
  for (let i = h.row + 1; i < rows.length; i++) {
    const r = rows[i]; const label = typeof r[labelCol] === 'string' ? r[labelCol].replace(/\s+/g, ' ').trim() : (r[labelCol] != null ? String(r[labelCol]) : '');
    const vals = periods.map((p) => { const v = r[p.col]; if (v == null || (typeof v === 'string' && !v.trim())) return null; const n = toNum(v); return Number.isNaN(n) ? { raw: String(v) } : n; });
    const has = vals.some((v) => v != null);
    if (!label && (!has || vals.every((v) => v == null || typeof v === 'object'))) { blankRows++; continue; }   // dòng trống / dòng chú thích "(Đã kiểm toán)"
    if (!label && has) { notes.push(`Dòng ${i + 1} có số nhưng không có tên chỉ tiêu — đã giữ lại, hãy đặt tên.`); }
    if (!has && /da kiem toan|audited|unaudited|chua kiem toan/.test(norm(label))) continue;   // dòng "(Đã kiểm toán)"
    out.push({ label: label || '(chưa đặt tên)', values: vals, heading: !has });
  }
  // mức thụt: ước lượng từ số thứ tự
  out.forEach((r) => { r.level = /^\s*[IVXL]+\.\s/.test(r.label) || /^[A-Z][.:]\s/.test(r.label) || /^(tong cong|total)/.test(norm(r.label)) ? 0 : /^\d+[a-z]?\.\s/.test(r.label) ? 2 : 1; });
  return { periods: periods.map(({ label, year }) => ({ label, year })), rows: out, unit: unitRaw.replace(/^(đơn vị|don vi|unit)\s*[:：]?\s*/i, '').trim(), source: source.replace(/^(nguồn|nguon|source)\s*[:：]?\s*/i, '').trim(), notes };
}

// ---------- nhận diện dòng chuẩn ----------
const P = {
  bs: {
    ca: [/^tai san ngan han$/, /^tai san luu dong( va dau tu ngan han)?$/, /^(total )?current assets$/],
    cash: [/^tien va (cac khoan )?tuong duong tien$/, /^cash( and cash equivalents)?$/],
    sti: [/^gia tri thuan dau tu ngan han$/, /^dau tu (tai chinh )?ngan han$/, /^short term investments?$/],
    ar: [/^cac khoan phai thu$/, /^phai thu ngan han$/, /^(accounts |trade )?receivables?$/],
    inv: [/^hang ton kho( rong)?$/, /^inventor(y|ies)$/],
    nca: [/^tai san dai han$/, /^(total )?non current assets$/, /^(total )?long term assets$/],
    ppe: [/^tai san co dinh$/, /^(net )?(fixed assets|property plant and equipment)$/],
    ta: [/^tong cong tai san$/, /^tong tai san$/, /^total assets$/],
    tl: [/^no phai tra$/, /^(total )?liabilities$/],
    cl: [/^no ngan han$/, /^(total )?current liabilities$/],
    std: [/^vay( va no thue tai chinh)? ngan han$/, /^short term (debt|borrowings|loans)$/],
    ltl: [/^no dai han$/, /^(total )?(long term|non current) liabilities$/],
    ltd: [/^vay( va no thue tai chinh)? dai han$/, /^long term (debt|borrowings|loans)$/],
    eq: [/^von chu so huu$/, /^(total )?(shareholders |stockholders |owners )?equity$/],
    capital: [/^von gop( cua chu so huu)?$/, /^von dieu le$/, /^(share|paid in|contributed) capital$/],
    re: [/^lai chua phan phoi$/, /^loi nhuan sau thue chua phan phoi$/, /^retained earnings$/],
    mi: [/^loi ich co dong thieu so$/, /^(non controlling|minority) interests?$/],
    tle: [/^tong cong nguon von$/, /^tong nguon von$/, /^total (liabilities and equity|equity and liabilities|capital)$/],
  },
  pnl: {
    rev: [/^doanh (so|thu)$/, /^doanh thu ban hang( va cung cap dich vu)?$/, /^(gross )?(sales|revenues?)$/],
    ded: [/^cac khoan giam tru( doanh thu)?$/, /^(sales )?deductions$/],
    nrev: [/^doanh (so|thu) thuan( ve ban hang va cung cap dich vu)?$/, /^net (sales|revenues?)$/],
    cogs: [/^gia von hang ban$/, /^cost of (goods sold|sales|revenues?)$/],
    gp: [/^lai gop$/, /^loi nhuan gop( ve ban hang va cung cap dich vu)?$/, /^gross (profit|margin)$/],
    fin_inc: [/^thu nhap tai chinh$/, /^doanh thu (hoat dong )?tai chinh$/, /^financial income$/],
    fin_exp: [/^chi phi tai chinh$/, /^financial expenses?$/],
    int: [/^trong do chi phi lai vay$/, /^chi phi lai vay$/, /^interest expenses?$/],
    sell: [/^chi phi ban hang$/, /^selling expenses$/],
    admin: [/^chi phi quan ly( doanh nghiep)?$/, /^(general and )?administrative expenses$/],
    op: [/^lai lo tu hoat dong kinh doanh$/, /^loi nhuan thuan tu hoat dong kinh doanh$/, /^(operating (profit|income))$/],
    oth_net: [/^thu nhap khac rong$/, /^loi nhuan khac$/, /^other (income|profit) net$/],
    ebt: [/^lai lo rong truoc thue$/, /^(tong )?loi nhuan ke toan truoc thue$/, /^(profit|income) before tax(es)?$/],
    tax: [/^chi phi thue thu nhap doanh nghiep$/, /^(income )?tax expenses?$/],
    ni: [/^lai lo thuan sau thue$/, /^loi nhuan sau thue( thu nhap doanh nghiep)?$/, /^net (income|profit)( after tax)?$/],
    eps: [/^lai co ban tren co phieu$/, /^eps$/, /^earnings per share$/, /^basic eps$/],
  },
  cf: {
    ebt: [/^lai truoc thue$/, /^loi nhuan truoc thue$/, /^(profit|income) before tax$/],
    dep: [/^khau hao tscd$/, /^khau hao( va phan bo)?$/, /^depreciation( and amortization)?$/],
    cfo: [/^luu chuyen tien (te )?(rong |thuan )?tu (cac )?hoat dong (san xuat )?kinh doanh$/, /^net cash (flows? )?(from|provided by) operating activities$/],
    capex: [/^tien mua tai san co dinh/, /^tien chi de mua sam/, /^(purchase|acquisition) of (property|fixed assets)/, /^capital expenditures?$/],
    capex_sale: [/^tien thu tu thanh ly/, /^proceeds from (disposal|sale) of (property|fixed assets)/],
    cfi: [/^luu chuyen tien (te )?(rong |thuan )?tu (cac )?hoat dong dau tu$/, /^net cash (flows? )?(from|used in) investing activities$/],
    cff: [/^luu chuyen tien (te )?(rong |thuan )?tu (cac )?hoat dong tai chinh$/, /^net cash (flows? )?(from|used in) financing activities$/],
    net: [/^luu chuyen tien thuan trong ky$/, /^(net )?(increase|change|decrease).*cash/],
    begin: [/^tien va (cac khoan )?tuong duong tien dau ky$/, /^cash.*beginning/],
    fx: [/^anh huong cua chenh lech ty gia/, /^effects? of exchange rate/],
    end: [/^tien va (cac khoan )?tuong duong tien cuoi ky$/, /^cash.*end/],
  },
};
const NAMES = {
  bs: { ca: 'Tài sản ngắn hạn', cash: 'Tiền và tương đương tiền', sti: 'Đầu tư ngắn hạn', ar: 'Các khoản phải thu', inv: 'Hàng tồn kho', nca: 'Tài sản dài hạn', ppe: 'Tài sản cố định', ta: 'Tổng cộng tài sản', tl: 'Nợ phải trả', cl: 'Nợ ngắn hạn', std: 'Vay ngắn hạn', ltl: 'Nợ dài hạn', ltd: 'Vay dài hạn', eq: 'Vốn chủ sở hữu', capital: 'Vốn góp', re: 'Lãi chưa phân phối', mi: 'Lợi ích cổ đông thiểu số', tle: 'Tổng cộng nguồn vốn' },
  pnl: { rev: 'Doanh số', ded: 'Các khoản giảm trừ', nrev: 'Doanh số thuần', cogs: 'Giá vốn hàng bán', gp: 'Lãi gộp', fin_inc: 'Thu nhập tài chính', fin_exp: 'Chi phí tài chính', int: 'Chi phí lãi vay', sell: 'Chi phí bán hàng', admin: 'Chi phí quản lý doanh nghiệp', op: 'Lãi/(lỗ) từ hoạt động kinh doanh', oth_net: 'Thu nhập khác, ròng', ebt: 'Lãi/(lỗ) ròng trước thuế', tax: 'Chi phí thuế TNDN', ni: 'Lãi/(lỗ) thuần sau thuế', eps: 'Lãi cơ bản trên cổ phiếu (EPS)' },
  cf: { ebt: 'Lãi trước thuế', dep: 'Khấu hao TSCĐ', cfo: 'Lưu chuyển tiền thuần từ HĐ kinh doanh (CFO)', capex: 'Tiền mua TSCĐ (Capex)', capex_sale: 'Tiền thu thanh lý TSCĐ', cfi: 'Lưu chuyển tiền thuần từ HĐ đầu tư (CFI)', cff: 'Lưu chuyển tiền từ HĐ tài chính (CFF)', net: 'Lưu chuyển tiền thuần trong kỳ', begin: 'Tiền đầu kỳ', fx: 'Ảnh hưởng chênh lệch tỷ giá', end: 'Tiền cuối kỳ' },
};
const REQUIRED = {
  bs: ['ca', 'cash', 'ar', 'inv', 'nca', 'ta', 'tl', 'cl', 'eq', 'tle'],
  pnl: ['rev', 'nrev', 'cogs', 'gp', 'ebt', 'ni'],
  cf: ['cfo', 'cfi', 'cff', 'end'],
};
const nVals = (r) => r.values.filter((v) => typeof v === 'number').length;
function mapKeys(kind, rows) {
  const map = {}; const pats = P[kind] || {};
  for (const [k, list] of Object.entries(pats)) {
    let best = -1, bestN = -1;
    rows.forEach((r, i) => { const kk = key(r.label); if (list.some((re) => re.test(kk))) { const n = nVals(r); if (n > bestN) { best = i; bestN = n; } } });
    if (best >= 0) map[k] = best;
  }
  return map;
}
const num = (v) => (typeof v === 'number' ? v : null);
/** Chuỗi số theo kỳ của 1 dòng chuẩn (null nếu thiếu). */
function series(st, k) { const i = st.map && st.map[k]; return i == null ? null : st.rows[i].values.map(num); }

module.exports = { detectCandidates, bestFor, parseStatement, mapKeys, series, toNum, norm, key, NAMES, REQUIRED, asPeriod };
