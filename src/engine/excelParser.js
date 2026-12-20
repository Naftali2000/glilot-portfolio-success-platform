import * as XLSX from 'xlsx';

function normalizeDate(val) {
  if (!val) return '';
  if (typeof val === 'number') {
    const parsed = XLSX.SSF.parse_date_code(val);
    if (parsed) {
      const m = String(parsed.m).padStart(2, '0');
      const d = String(parsed.d).padStart(2, '0');
      return `${parsed.y}-${m}-${d}`;
    }
  }
  const s = String(val).trim();
  const iso = s.match(/^\d{4}-\d{2}-\d{2}/);
  if (iso) return iso[0];
  const dt = new Date(s);
  if (!Number.isNaN(dt.getTime())) return dt.toISOString().slice(0, 10);
  return s;
}

function sheetToCleanRows(wb, sheetName, dateCols = []) {
  const ws = wb.Sheets[sheetName];
  if (!ws) return null;
  const rows = XLSX.utils.sheet_to_json(ws, { defval: '' });
  return rows.map((row) => {
    const cleaned = {};
    for (const [k, v] of Object.entries(row)) {
      const key = String(k).trim();
      cleaned[key] = dateCols.includes(key) ? normalizeDate(v) : String(v).trim();
    }
    return cleaned;
  });
}

export async function parseGlilotWorkbook(file) {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });

  const executives = sheetToCleanRows(wb, 'Executive Profiles', ['Last Interaction Date']);
  const portfolioCompanies = sheetToCleanRows(wb, 'Portfolio Companies');
  const meetingNotes = sheetToCleanRows(wb, 'Meeting Notes', ['Date']);
  const engagements = sheetToCleanRows(wb, 'Engagement History', ['Date']);
  const portfolioRequests = sheetToCleanRows(wb, 'Portfolio Requests', ['Submitted Date']);

  const missing = [];
  if (!executives) missing.push('Executive Profiles');
  if (!portfolioCompanies) missing.push('Portfolio Companies');
  if (!meetingNotes) missing.push('Meeting Notes');
  if (!engagements) missing.push('Engagement History');
  if (!portfolioRequests) missing.push('Portfolio Requests');

  if (missing.length > 0) {
    throw new Error(`Workbook is missing expected sheet(s): ${missing.join(', ')}`);
  }

  return {
    executives,
    portfolioCompanies,
    meetingNotes,
    engagements,
    portfolioRequests,
    sourceFile: file.name
  };
}

export function exportStateToWorkbook(state, filename = 'Glilot_Updated_Dataset.xlsx') {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(state.executives), 'Executive Profiles');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(state.portfolioCompanies), 'Portfolio Companies');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(state.meetingNotes), 'Meeting Notes');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(state.engagements), 'Engagement History');
  XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(state.portfolioRequests), 'Portfolio Requests');
  XLSX.writeFile(wb, filename);
}
