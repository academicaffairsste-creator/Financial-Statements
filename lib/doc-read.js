'use strict';
/** Đọc nội dung chữ của file mô tả công ty (.md/.txt/.docx/.pdf). */
const AdmZip = require('adm-zip');
const dec = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
function docxText(buf) {
  const z = new AdmZip(buf); const e = z.getEntry('word/document.xml'); if (!e) throw new Error('File .docx không hợp lệ');
  return dec(e.getData().toString('utf8').replace(/<\/w:tc>/g, ' | ').replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, '\t').replace(/<w:br[^>]*\/>/g, '\n').replace(/<[^>]+>/g, ''));
}
async function extractText(ext, buf) {
  if (ext === 'md' || ext === 'txt') return buf.toString('utf8');
  if (ext === 'docx') return docxText(buf);
  if (ext === 'pdf') { const pdf = require('pdf-parse/lib/pdf-parse.js'); return (await pdf(buf)).text; }
  throw new Error('Định dạng không hỗ trợ');
}
module.exports = { extractText, docxText };
