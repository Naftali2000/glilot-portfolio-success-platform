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
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { parseGlilotWorkbook, exportStateToWorkbook } from '../engine/excelParser';

export default function DataLab({ state, signalStatus, aiConfigured, onAddMeetingNote, onReplaceDataset, onGoToTriage, canReplace = true }) {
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
    if (file.size > 2 * 1024 * 1024) {
      setUploadStatus({ ok: false, message: 'That file is over 2 MB. The demo accepts the assignment workbook or similar, up to 2 MB.' });
      return;
    }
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
              Try it with your own data
            </h2>
            <p className="text-xs text-muted-foreground mt-1 max-w-3xl">
              Add a meeting note or upload a modified copy of <code>Glilot Assignment Data .xlsx</code>. Each new or edited note is read once
              into structured signals (contact status, hold dates, topics, budget, incumbents); the guardrails only read those signals, so any wording works.
              Saved on the server and shared by all demo accounts.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => exportStateToWorkbook(state)}>
              <Download />
              Download current .xlsx
            </Button>
            {canReplace ? (
              <Button asChild size="sm">
                <label className="cursor-pointer">
                  <Upload />
                  Upload a changed .xlsx
                  <input type="file" accept=".xlsx,.xls" onChange={handleFileUpload} className="sr-only" />
                </label>
              </Button>
            ) : (
              <span className="text-xs text-muted-foreground">Only the Value Creation Lead can upload a whole workbook. You can add meeting notes below.</span>
            )}
          </div>
        </div>

        <div className="mt-3 text-[11px] text-muted-foreground bg-muted/50 border border-border rounded-lg px-3 py-2">
          {aiConfigured
            ? `Note reader: AI. ${signalStatus ? `${signalStatus.ai} of ${signalStatus.total} notes read by AI${signalStatus.pending ? `, ${signalStatus.pending} using the rule-based fallback for now` : ''}.` : ''}${signalStatus?.error ? ` Last AI error: ${signalStatus.error}` : ''}`
            : 'Note reader: rule-based fallback (no AI key configured). Add GEMINI_API_KEY on the server to switch to AI reading.'}
          {busy && ' Working...'}
        </div>

        {uploadStatus && (
          <Alert variant={uploadStatus.ok ? 'default' : 'destructive'} className="mt-4">
            {uploadStatus.ok ? <CheckCircle2 className="text-emerald-600" /> : <AlertCircle />}
            <AlertDescription>{uploadStatus.message}</AlertDescription>
          </Alert>
        )}
      </div>

      {/* Live Note Mutator */}
      <div className="grid lg:grid-cols-2 gap-5 items-start">
        <form
          onSubmit={handleAddNote}
          className="min-w-0 bg-card rounded-xl border border-border shadow-xs p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-foreground">Add a meeting note</h3>
            <span className="text-[11px] text-muted-foreground">Updates matches instantly</span>
          </div>

          {/* 1-click Reviewer Test Presets */}
          <div className="bg-muted/50 border border-border rounded-lg p-3 space-y-2">
            <div className="text-[11px] font-semibold text-foreground/80 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              Quick tests:
            </div>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" size="xs" onClick={() => applyQuickDemoScenario('unblock_e07')} className="h-auto max-w-full shrink py-1 whitespace-normal text-left">
                E07 reaches back out (unblocks CloudSentinel)
              </Button>
              <Button type="button" variant="outline" size="xs" onClick={() => applyQuickDemoScenario('block_e01')} className="h-auto max-w-full shrink py-1 whitespace-normal text-left">
                E01 asks for no contact, in new wording (blocks AccessPilot)
              </Button>
            </div>
          </div>

          <div className="grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="note-exec">Executive</Label>
              <NativeSelect id="note-exec" className="w-full" value={selectedExecId} onChange={(e) => setSelectedExecId(e.target.value)}>
                {state.executives.map((ex) => (
                  <NativeSelectOption key={ex['Executive ID']} value={ex['Executive ID']}>
                    {ex['Executive ID']}: {ex.Name} ({ex.Company})
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="note-date">Meeting date</Label>
              <Input id="note-date" type="date" className="w-fit" value={noteDate} onChange={(e) => setNoteDate(e.target.value)} />
            </div>
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="note-text">What happened in the meeting</Label>
            <Textarea
              id="note-text"
              rows={4}
              required
              value={noteText}
              onChange={(e) => setNoteText(e.target.value)}
              placeholder="For example: budget approved for Q1, renewed with their current vendor, or asked us not to reach out until March"
            />
          </div>

          <Button type="submit" className="w-fit">
            <PlusCircle />
            Add note and recalculate
          </Button>

          {noteAddedBanner && (
            <Alert>
              <CheckCircle2 className="text-emerald-600" />
              <AlertDescription className="flex flex-wrap items-center justify-between gap-2">
                <span>{noteAddedBanner}</span>
                <Button type="button" variant="link" size="sm" className="px-0" onClick={onGoToTriage}>
                  See the updated matches
                </Button>
              </AlertDescription>
            </Alert>
          )}
        </form>

        {/* Current Timeline Preview */}
        <div className="min-w-0 bg-card rounded-xl border border-border shadow-xs p-5 space-y-3">
          <h3 className="text-sm font-bold text-foreground">
            Current Notes for {selectedExec?.Name} ({selectedExec?.Role}, {selectedExec?.Company})
          </h3>
          <div className="space-y-2.5">
            {execNotes.map((n, idx) => (
              <div
                key={n['Note ID']}
                className={`rounded-lg p-3 text-xs border ${
                  idx === execNotes.length - 1
                    ? 'bg-card border-border border-l-2 border-l-brand'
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
