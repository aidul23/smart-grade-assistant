import { useState, useCallback } from 'react';
import { ExamInputPanel } from '@/components/ExamInputPanel';
import { AgentActivityFeed } from '@/components/AgentActivityFeed';
import { EvaluationResultsPanel } from '@/components/EvaluationResultsPanel';
import { useAgentPipeline } from '@/hooks/useAgentPipeline';
import { ExamQuestion, StudentAnswer } from '@/types/exam';
import { GraduationCap, Cpu } from 'lucide-react';

const Index = () => {
  const { steps, results, isEvaluating, runPipeline, setResults } = useAgentPipeline();

  const handleEvaluate = useCallback((question: ExamQuestion, answers: StudentAnswer[]) => {
    runPipeline(question, answers);
  }, [runPipeline]);

  const handleOverrideScore = useCallback((studentId: string, criterionId: string, newScore: number) => {
    setResults(prev =>
      prev.map(r => {
        if (r.studentId !== studentId) return r;
        const newCriteria = r.criterionScores.map(cs =>
          cs.criterionId === criterionId
            ? { ...cs, overridden: true, overriddenScore: newScore }
            : cs
        );
        const newTotal = newCriteria.reduce((sum, cs) => sum + (cs.overridden ? cs.overriddenScore! : cs.score), 0);
        return { ...r, criterionScores: newCriteria, totalScore: newTotal };
      })
    );
  }, [setResults]);

  return (
    <div className="flex flex-col h-screen bg-background overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-3 border-b border-border/50 bg-card/50 backdrop-blur-sm shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center">
            <GraduationCap className="w-5 h-5 text-primary" />
          </div>
          <div>
            <h1 className="text-base font-display font-bold text-gradient-gold leading-tight">
              Multi-Agent Exam Evaluator
            </h1>
            <p className="text-[11px] text-muted-foreground flex items-center gap-1">
              <Cpu className="w-3 h-3" /> AI-Powered • Explainable • Human-in-the-Loop
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
            System Ready
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left Panel - Input */}
        <div className="w-[380px] border-r border-border/50 p-4 overflow-hidden flex flex-col shrink-0">
          <ExamInputPanel onEvaluate={handleEvaluate} isEvaluating={isEvaluating} />
        </div>

        {/* Right Panel - Agent Feed + Results */}
        <div className="flex-1 flex flex-col overflow-hidden">
          {/* Agent Activity Feed */}
          <div className="h-[45%] border-b border-border/50 p-4 overflow-hidden">
            <AgentActivityFeed steps={steps} />
          </div>

          {/* Results */}
          <div className="flex-1 p-4 overflow-hidden">
            <EvaluationResultsPanel results={results} onOverrideScore={handleOverrideScore} />
          </div>
        </div>
      </div>
    </div>
  );
};

export default Index;
