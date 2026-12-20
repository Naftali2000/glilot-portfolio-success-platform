import React, { useState } from 'react';
import {
  Database,
  Upload,
  Download,
  PlusCircle,
  CheckCircle2,
  AlertCircle,
  Sparkles
} from 'lucide-react';
import { parseGlilotWorkbook, exportStateToWorkbook } from '../engine/excelParser';

export default function DataLab({ state, signalStatus, aiConfigured, onAddMeetingNote, onReplaceDataset, onGoToTriage }) {
  const [selectedExecId, setSelectedExecId] = useState(state.executives[6]?.['Executive ID'] || 'E07');
  const [noteDate, setNoteDate] = useState(new Date().toISOString().slice(0, 10));
  const [busy, setBusy] = useState(false);
  const [noteText, setNoteText] = useState('');
  const [uploadStatus, setUploadStatus] = useState(null);
  const [noteAddedBanner, setNoteAddedBanner] = useState(null);

  const selectedExec = state.executives.find((e) => e['Executive ID'] === selectedExecId);
  const execNotes = state.meetingNotes
    .filter((n) => n['Executive ID'] === selectedExecId)
    .sort((a, b) => String(a.Date).localeCompare(String(b.Date)));

  async function handleAddNote(e) {
    e.preventDefault();
    if (!noteText.trim()) return;
    setBusy(true);
    try {
      const { note } = await onAddMeetingNote({ executiveId: selectedExecId, date: noteDate, notes: noteText.trim() });
      setNoteAddedBanner(
        `Added ${note['Note ID']} for ${selectedExec?.Name}. ${aiConfigured ? 'The AI read the new note into signals and' : 'The rule-based reader parsed the note and'} every match and guardrail was recalculated.`
      );
      setNoteText('');
    } catch (err) {
      setNoteAddedBanner(`Could not add note: ${err.message}`);
    }
    setBusy(false);
  }

  function applyQuickDemoScenario(scenario) {
    const today = new Date().toISOString().slice(0, 10);
    setNoteDate(today);
    if (scenario === 'unblock_e07') {
      setSelectedExecId('E07');
      setNoteText('Reorganization completed and Omar reached back out; now actively evaluating Kubernetes cloud runtime visibility with approved budget for January.');
    } else if (scenario === 'block_e01') {
      setSelectedExecId('E01');
      setNoteText('Michael says they extended their current identity vendor through next year, and asked that we hold off on any outreach until he gets in touch.');
    }
  }

  async function handleFileUpload(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadStatus(null);
    try {
      const parsed = await parseGlilotWorkbook(file);
      setBusy(true);
      await onReplaceDataset(parsed);
      setUploadStatus({
        ok: true,
        message: `Loaded "${parsed.sourceFile}" (${parsed.executives.length} execs, ${parsed.meetingNotes.length} notes, ${parsed.portfolioRequests.length} requests). Notes were read into signals and every match was recalculated.`
      });
      setBusy(false);
    } catch (err) {
      setBusy(false);
      setUploadStatus({ ok: false, message: err.message });
    }
  }

  return (
    <div className="space-y-5">
      <div className="bg-card rounded-xl border border-border p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
              <Database className="w-4 h-4 text-emerald-600" />
              Live Data Lab — Test Reactivity &amp; Excel Ingestion
            </h2>
            <p className="text-xs text-muted-foreground mt-1 max-w-3xl">
              Add a meeting note or upload a modified copy of <code>Glilot Assignment Data .xlsx</code>. Each new or edited note is read once
              into structured signals (contact status, hold dates, topics, budget, incumbents); the guardrails only read those signals, so any wording works.
              Saved on the server and shared by all demo accounts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportStateToWorkbook(state)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-input bg-card hover:bg-muted/50 text-xs font-semibold text-foreground/80"
            >
              <Download className="w-3.5 h-3.5" />
              Export Current .xlsx
            </button>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-glilot-navy hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer shadow-xs">
              <Upload className="w-3.5 h-3.5 text-emerald-400" />
              Upload Modified .xlsx
              <input type="file" accept=".xlsx,.xls" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>
        </div>

        <div className="mt-3 text-[11px] text-muted-foreground bg-muted/50 border border-border rounded-lg px-3 py-2">
          {aiConfigured
            ? `Note reader: AI. ${signalStatus ? `${signalStatus.ai} of ${signalStatus.total} notes read by AI${signalStatus.pending ? `, ${signalStatus.pending} using the rule-based fallback for now` : ''}.` : ''}${signalStatus?.error ? ` Last AI error: ${signalStatus.error}` : ''}`
            : 'Note reader: rule-based fallback (no AI key configured). Add GEMINI_API_KEY on the server to switch to AI reading.'}
          {busy && ' Working...'}
        </div>

        {uploadStatus && (
          <div
            className={`mt-4 rounded-lg px-3.5 py-2.5 text-xs flex items-center gap-2 ${
              uploadStatus.ok
                ? 'bg-emerald-50 border border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border border-rose-200 text-rose-900'
            }`}
          >
            {uploadStatus.ok ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{uploadStatus.message}</span>
          </div>
        )}
      </div>

      {/* Live Note Mutator */}
      <div className="grid lg:grid-cols-12 gap-5">
        <form
          onSubmit={handleAddNote}
          className="lg:col-span-6 bg-card rounded-xl border border-border shadow-xs p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">Simulate New Affinity Meeting Note</h3>
            <span className="text-[11px] text-muted-foreground">Live Engine Test</span>
          </div>

          {/* 1-click Reviewer Test Presets */}
          <div className="bg-muted/50 border border-border rounded-lg p-3 space-y-2">
            <div className="text-[11px] font-semibold text-foreground/80 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              1-Click Reactivity Tests for Reviewers:
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => applyQuickDemoScenario('unblock_e07')}
                className="text-[11px] px-2.5 py-1 rounded-sm bg-card border border-input hover:border-emerald-500 text-foreground/80 font-medium"
              >
                E07 reaches back out (unblocks CloudSentinel)
              </button>
              <button
                type="button"
                onClick={() => applyQuickDemoScenario('block_e01')}
                className="text-[11px] px-2.5 py-1 rounded-sm bg-card border border-input hover:border-rose-500 text-foreground/80 font-medium"
              >
                E01 asks for no contact, in new wording (blocks AccessPilot)
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-foreground/80 mb-1">Executive</label>
              <select
                value={selectedExecId}
                onChange={(e) => setSelectedExecId(e.target.value)}
                className="w-full rounded-lg border border-input px-2.5 py-1.5 text-xs"
              >
                {state.executives.map((ex) => (
                  <option key={ex['Executive ID']} value={ex['Executive ID']}>
                    {ex['Executive ID']} — {ex.Name} ({ex.Company})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-foreground/80 mb-1">Note Date</label>
              <input
                type="date"
                value={noteDate}
                onChange={(e) => setNoteDate(e.target.value)}
                className="w-full rounded-lg border border-input px-2.5 py-1.5 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-foreground/80 mb-1">New Meeting Note</label>
            <textarea
              rows={4}
              required
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="Enter a realistic meeting update (e.g., new pain point, budget approval, incumbent renewal, or DNC request)..."
              className="w-full rounded-lg border border-input px-3 py-2 text-xs"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs"
          >
            <PlusCircle className="w-4 h-4" />
            Append Note &amp; Recalculate Live
          </button>

          {noteAddedBanner && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-lg p-3 text-xs text-emerald-900 flex flex-wrap items-center justify-between gap-2">
              <span>{noteAddedBanner}</span>
              <button
                type="button"
                onClick={onGoToTriage}
                className="font-bold text-emerald-800 hover:underline"
              >
                View Updated Matches →
              </button>
            </div>
          )}
        </form>

        {/* Current Timeline Preview */}
        <div className="lg:col-span-6 bg-card rounded-xl border border-border shadow-xs p-5 space-y-3">
          <h3 className="text-sm font-bold text-foreground">
            Current Notes for {selectedExec?.Name} ({selectedExec?.Role}, {selectedExec?.Company})
          </h3>
          <div className="space-y-2.5">
            {execNotes.map((n, idx) => (
              <div
                key={n['Note ID']}
                className={`rounded-lg p-3 text-xs border ${
                  idx === execNotes.length - 1
                    ? 'bg-emerald-50/50 border-emerald-200'
                    : 'bg-muted/50 border-border'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="font-mono font-bold text-foreground/80">{n['Note ID']}</span>
                  <span className="text-[11px] text-muted-foreground">
                    {n.Date} {idx === execNotes.length - 1 ? '· Latest (Highest Weight)' : ''}
                  </span>
                </div>
                <p className="text-foreground/80">{n.Notes}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
