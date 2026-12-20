// Data lab upload: a workbook downloaded from the app and uploaded again must
// give the same matches, and an edited workbook must change them, with no
// rules tied to the original sentences.
import { describe, it, expect } from 'vitest';
import * as XLSX from 'xlsx';
import seed from '../server/seed.js';
import { parseGlilotWorkbook } from '../src/engine/excelParser.js';
import { makeContext, matchRequestAgainstNetwork } from '../src/engine/matchingEngine.js';

const AS_OF = '2026-12-20';
const SHEETS = [
  ['executives', 'Executive Profiles'],
  ['portfolioCompanies', 'Portfolio Companies'],
  ['meetingNotes', 'Meeting Notes'],
  ['engagements', 'Engagement History'],
  ['portfolioRequests', 'Portfolio Requests']
];

// Build an .xlsx in memory the same way "Download current .xlsx" does, and
// wrap it like the File the browser hands to the parser.
function toFile(state, name = 'Glilot Assignment Data.xlsx') {
  const wb = XLSX.utils.book_new();
  for (const [key, sheet] of SHEETS) XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(state[key]), sheet);
  const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  return { name, arrayBuffer: async () => buf };
}

const eligibleByRequest = (state) => {
  const ctx = makeContext(state, AS_OF);
  return Object.fromEntries(
    state.portfolioRequests.map((r) => [r['Request ID'], matchRequestAgainstNetwork(r, state, ctx).eligible.map((e) => e.executive['Executive ID']).sort()])
  );
};

describe('Data lab workbook upload', () => {
  const base = () => JSON.parse(JSON.stringify({ ...seed, obertQueue: [] }));

  it('round-trips the dataset without changing any match', async () => {
    const original = base();
    const parsed = await parseGlilotWorkbook(toFile(original));
    expect(parsed.meetingNotes).toHaveLength(original.meetingNotes.length);
    expect(eligibleByRequest({ ...base(), ...parsed })).toEqual(eligibleByRequest(original));
  });

  it('applies a reworded note from an edited workbook', async () => {
    const edited = base();
    edited.meetingNotes.push({
      'Note ID': 'N999',
      'Executive ID': 'E01',
      Date: '2026-12-19',
      Notes: 'Please stop reaching out to me altogether; I do not want further contact from Glilot.'
    });
    const parsed = await parseGlilotWorkbook(toFile(edited));
    const after = eligibleByRequest({ ...base(), ...parsed });
    expect(eligibleByRequest(base()).R01).toContain('E01');
    expect(after.R01).not.toContain('E01');
  });

  it('rejects a workbook with a missing sheet', async () => {
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(seed.executives), 'Executive Profiles');
    const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
    await expect(parseGlilotWorkbook({ name: 'x.xlsx', arrayBuffer: async () => buf })).rejects.toThrow(/missing expected sheet/);
  });
});
