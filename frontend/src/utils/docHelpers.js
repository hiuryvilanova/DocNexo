/** Detecta planilhas por mime, flag do backend ou extensão do arquivo. */
export function isSpreadsheet(doc) {
  if (!doc) return false;
  const mime = (doc.mime_type || "").toLowerCase();
  const name = (doc.filename || "").toLowerCase();
  return (
    doc.has_data === true ||
    mime.includes("sheet") ||
    mime.includes("csv") ||
    mime.includes("excel") ||
    mime.includes("spreadsheet") ||
    /\.(csv|xlsx?|xls)$/i.test(name)
  );
}

export function isTextDocument(doc) {
  return doc && !isSpreadsheet(doc);
}
