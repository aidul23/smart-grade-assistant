import { useCallback } from 'react';
import { AssessmentSetup } from '@/components/AssessmentSetup';
import { AgentWorkflow } from '@/components/AgentWorkflow';
import { EvaluationResults } from '@/components/EvaluationResults';
import { MemoryPanel } from '@/components/MemoryPanel';
import { useAgentPipeline } from '@/hooks/useAgentPipeline';
import { ExamQuestion, StudentAnswer } from '@/types/exam';
import { GraduationCap } from 'lucide-react';

const Index = () => {
  const {
    steps, result, routingInfo, isRunning, run,
    overrideScore, overrideTotal,
    calibrationNotes, addCalibrationNote, removeCalibrationNote,
  } = useAgentPipeline();

  const handleEvaluate = useCallback((question: ExamQuestion, answer: StudentAnswer) => {
    run(question, answer);
  }, [run]);

  const handleSaveNote = useCallback((criterion: string, original: number, overridden: number, reason: string) => {
    addCalibrationNote({
      studentName: result?.studentName ?? '',
      criterion,
      originalScore: original,
      overriddenScore: overridden,
      note: reason,
    });
  }, [addCalibrationNote, result]);

  return (
    <div className="flex flex-col h-screen bg-background">
      {/* Header */}
      <header className="flex items-center gap-3 px-5 py-2.5 border-b border-border bg-card shrink-0">
        <div className="w-7 h-7 rounded-md bg-primary flex items-center justify-center">
          <GraduationCap className="w-4 h-4 text-primary-foreground" />
        </div>
        <div>
          <h1 className="text-sm font-semibold text-foreground">Multi-Agent Exam Evaluator</h1>
          <p className="text-[11px] text-muted-foreground">AI-Powered Scoring · Human-in-the-Loop</p>
        </div>
      </header>

      {/* 4-panel grid */}
      <div className="flex-1 grid grid-cols-[280px_1fr_1fr_220px] min-h-0">
        {/* Setup */}
        <div className="border-r border-border p-4 overflow-y-auto bg-card">
          <AssessmentSetup onEvaluate={handleEvaluate} isRunning={isRunning} />
        </div>

        {/* Workflow */}
        <div className="border-r border-border p-4 overflow-y-auto">
          <AgentWorkflow steps={steps} />
        </div>

        {/* Results */}
        <div className="border-r border-border p-4 overflow-y-auto">
          <EvaluationResults
            result={result}
            routingInfo={routingInfo}
            onOverrideCriterion={overrideScore}
            onOverrideTotal={overrideTotal}
            onSaveNote={handleSaveNote}
          />
        </div>

        {/* Memory */}
        <div className="p-4 overflow-y-auto bg-secondary/30">
          <MemoryPanel
            notes={calibrationNotes}
            onRemove={removeCalibrationNote}
            autoInsights={result?.autoInsights}
          />
        </div>
      </div>
    </div>
  );
};

export default Index;
