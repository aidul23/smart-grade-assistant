import { useState, useCallback } from 'react';
import { AssessmentSetup } from '@/components/AssessmentSetup';
import { AgentWorkflow } from '@/components/AgentWorkflow';
import { EvaluationResults } from '@/components/EvaluationResults';
import { MemoryPanel } from '@/components/MemoryPanel';
import { useAgentPipeline } from '@/hooks/useAgentPipeline';
import { ExamQuestion, StudentAnswer } from '@/types/exam';
import { GraduationCap, Cpu } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog';

const Index = () => {
  const { steps, result, isRunning, run, overrideScore, calibrationNotes, addCalibrationNote } = useAgentPipeline();
  const [noteDialog, setNoteDialog] = useState<{ criterionName: string; original: number; overridden: number } | null>(null);
  const [noteText, setNoteText] = useState('');

  const handleEvaluate = useCallback((question: ExamQuestion, answer: StudentAnswer) => {
    run(question, answer);
  }, [run]);

  const handleOverrideComplete = useCallback((criterionName: string, original: number, overridden: number) => {
    setNoteDialog({ criterionName, original, overridden });
    setNoteText('');
  }, []);

  const saveNote = () => {
    if (noteDialog && noteText.trim()) {
      addCalibrationNote({
        studentName: result?.studentName ?? '',
        criterion: noteDialog.criterionName,
        originalScore: noteDialog.original,
        overriddenScore: noteDialog.overridden,
        note: noteText.trim(),
      });
    }
    setNoteDialog(null);
  };

  return (
    <div className="flex flex-col h-screen bg-background overflow-hidden">
      {/* Header */}
      <header className="flex items-center gap-3 px-6 py-3 border-b border-border/50 bg-card/40 shrink-0">
        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
          <GraduationCap className="w-4 h-4 text-primary" />
        </div>
        <div>
          <h1 className="text-sm font-display font-bold text-gradient-gold">Multi-Agent Exam Evaluator</h1>
          <p className="text-[10px] text-muted-foreground flex items-center gap-1">
            <Cpu className="w-3 h-3" /> Explainable AI Scoring • Human-in-the-Loop
          </p>
        </div>
      </header>

      {/* 4-panel grid */}
      <div className="flex-1 grid grid-cols-[340px_240px_1fr_260px] overflow-hidden">
        {/* 1. Assessment Setup */}
        <div className="border-r border-border/40 p-4 overflow-y-auto">
          <AssessmentSetup onEvaluate={handleEvaluate} isRunning={isRunning} />
        </div>

        {/* 2. Agent Workflow */}
        <div className="border-r border-border/40 p-4 overflow-y-auto">
          <AgentWorkflow steps={steps} />
        </div>

        {/* 3. Evaluation Results */}
        <div className="border-r border-border/40 p-4 overflow-y-auto">
          <EvaluationResults result={result} onOverride={overrideScore} onOverrideComplete={handleOverrideComplete} />
        </div>

        {/* 4. Memory / Calibration */}
        <div className="p-4 overflow-y-auto">
          <MemoryPanel notes={calibrationNotes} />
        </div>
      </div>

      {/* Calibration note dialog */}
      <Dialog open={!!noteDialog} onOpenChange={() => setNoteDialog(null)}>
        <DialogContent className="bg-card border-border">
          <DialogHeader>
            <DialogTitle className="text-foreground">Add Calibration Note</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            You overrode <strong className="text-foreground">{noteDialog?.criterionName}</strong> from {noteDialog?.original} → {noteDialog?.overridden}.
            Add a note to remember this preference.
          </p>
          <Textarea
            value={noteText}
            onChange={e => setNoteText(e.target.value)}
            placeholder="e.g., Student showed partial understanding — partial credit warranted."
            className="bg-muted/30 border-border/50 text-sm min-h-[80px]"
          />
          <DialogFooter>
            <Button variant="ghost" onClick={() => setNoteDialog(null)}>Skip</Button>
            <Button onClick={saveNote} className="bg-primary text-primary-foreground">Save Note</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default Index;
