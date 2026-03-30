import { useCallback } from 'react';
import { AssessmentSetup } from '@/components/AssessmentSetup';
import { AgentWorkflow } from '@/components/AgentWorkflow';
import { EvaluationResults } from '@/components/EvaluationResults';
import { MemoryPanel } from '@/components/MemoryPanel';
import { useAgentPipeline } from '@/hooks/useAgentPipeline';
import { ExamQuestion, StudentAnswer } from '@/types/exam';
import { GraduationCap, Cpu } from 'lucide-react';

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
    <div className="flex flex-col h-screen bg-background overflow-hidden">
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

      <div className="flex-1 grid grid-cols-[300px_1fr_1fr_240px] overflow-hidden">
        <div className="border-r border-border/40 p-4 overflow-y-auto">
          <AssessmentSetup onEvaluate={handleEvaluate} isRunning={isRunning} />
        </div>
        <div className="border-r border-border/40 p-4 overflow-y-auto">
          <AgentWorkflow steps={steps} />
        </div>
        <div className="border-r border-border/40 p-4 overflow-y-auto">
          <EvaluationResults
            result={result}
            routingInfo={routingInfo}
            onOverrideCriterion={overrideScore}
            onOverrideTotal={overrideTotal}
            onSaveNote={handleSaveNote}
          />
        </div>
        <div className="p-4 overflow-y-auto">
          <MemoryPanel notes={calibrationNotes} onRemove={removeCalibrationNote} />
        </div>
      </div>
    </div>
  );
};

export default Index;
