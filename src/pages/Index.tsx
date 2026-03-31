import { useCallback, useEffect, useMemo, useState } from 'react';
import { AssessmentSetup } from '@/components/AssessmentSetup';
import { AgentWorkflow } from '@/components/AgentWorkflow';
import { EvaluationResults } from '@/components/EvaluationResults';
import { BatchEvaluationTable } from '@/components/BatchEvaluationTable';
import { MemoryPanel } from '@/components/MemoryPanel';
import { useAgentPipeline } from '@/hooks/useAgentPipeline';
import { ExamQuestion, StudentAnswer } from '@/types/exam';
import { GraduationCap } from 'lucide-react';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import { Button } from '@/components/ui/button';
import {
  createCourse,
  createEvaluation,
  deleteCourse,
  deleteEvaluation,
  listCourses,
  listEvaluationsByCourse,
  updateCourse,
  updateEvaluation,
  type CourseItem,
  type EvaluationItem,
} from '@/lib/api';

const Index = () => {
  const {
    steps, result, routingInfo, isRunning, run,
    overrideScore, overrideTotal,
    calibrationNotes, addCalibrationNote, removeCalibrationNote,
    activeAssessmentId, batchRows, runBatchEvaluation,
    setAssessmentContext,
    batchFilter,
    setBatchFilter,
    bulkEvaluateDescriptiveFromPdfs,
    reviewCategoryFilter,
    setReviewCategoryFilter,
    openBatchDetail,
  } = useAgentPipeline();
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [evaluations, setEvaluations] = useState<EvaluationItem[]>([]);
  const [selectedCourseId, setSelectedCourseId] = useState<number | null>(null);
  const [selectedEvaluationId, setSelectedEvaluationId] = useState<number | null>(null);
  const [courseTitle, setCourseTitle] = useState('');
  const [courseCode, setCourseCode] = useState('');
  const [courseDescription, setCourseDescription] = useState('');
  const [evaluationTitle, setEvaluationTitle] = useState('');
  const [evaluationDescription, setEvaluationDescription] = useState('');
  const [editingCourseId, setEditingCourseId] = useState<number | null>(null);
  const [editingCourseTitle, setEditingCourseTitle] = useState('');
  const [editingCourseCode, setEditingCourseCode] = useState('');
  const [editingCourseDescription, setEditingCourseDescription] = useState('');
  const [editingEvaluationId, setEditingEvaluationId] = useState<number | null>(null);
  const [editingEvaluationTitle, setEditingEvaluationTitle] = useState('');
  const [editingEvaluationDescription, setEditingEvaluationDescription] = useState('');

  const handleEvaluate = useCallback((question: ExamQuestion, answer: StudentAnswer, knowledgeFiles: File[]) => {
    run(question, answer, knowledgeFiles);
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

  const selectedCourse = useMemo(
    () => courses.find((c) => c.id === selectedCourseId) ?? null,
    [courses, selectedCourseId],
  );

  const selectedEvaluation = useMemo(
    () => evaluations.find((e) => e.id === selectedEvaluationId) ?? null,
    [evaluations, selectedEvaluationId],
  );

  const refreshCourses = useCallback(async () => {
    const rows = await listCourses();
    setCourses(rows);
  }, []);

  const refreshEvaluations = useCallback(async (courseId: number) => {
    const rows = await listEvaluationsByCourse(courseId);
    setEvaluations(rows);
  }, []);

  useEffect(() => {
    void refreshCourses();
  }, [refreshCourses]);

  useEffect(() => {
    if (!selectedCourseId) {
      setEvaluations([]);
      return;
    }
    void refreshEvaluations(selectedCourseId);
  }, [selectedCourseId, refreshEvaluations]);

  const handleCreateCourse = useCallback(async () => {
    if (!courseTitle.trim()) return;
    const created = await createCourse({
      title: courseTitle.trim(),
      code: courseCode.trim() || undefined,
      description: courseDescription.trim() || undefined,
    });
    setCourseTitle('');
    setCourseCode('');
    setCourseDescription('');
    await refreshCourses();
    setSelectedCourseId(created.id);
  }, [courseTitle, courseCode, courseDescription, refreshCourses]);

  const handleCreateEvaluation = useCallback(async () => {
    if (!selectedCourseId || !evaluationTitle.trim()) return;
    const created = await createEvaluation({
      courseId: selectedCourseId,
      title: evaluationTitle.trim(),
      description: evaluationDescription.trim() || undefined,
    });
    setEvaluationTitle('');
    setEvaluationDescription('');
    await refreshEvaluations(selectedCourseId);
    setSelectedEvaluationId(created.id);
    setAssessmentContext(created.id);
  }, [selectedCourseId, evaluationTitle, evaluationDescription, refreshEvaluations, setAssessmentContext]);

  const startEditCourse = useCallback((c: CourseItem) => {
    setEditingCourseId(c.id);
    setEditingCourseTitle(c.title);
    setEditingCourseCode(c.code ?? '');
    setEditingCourseDescription(c.description ?? '');
  }, []);

  const saveEditCourse = useCallback(async () => {
    if (!editingCourseId || !editingCourseTitle.trim()) return;
    await updateCourse({
      id: editingCourseId,
      title: editingCourseTitle.trim(),
      code: editingCourseCode.trim() || null,
      description: editingCourseDescription.trim() || null,
    });
    setEditingCourseId(null);
    await refreshCourses();
  }, [editingCourseId, editingCourseTitle, editingCourseCode, editingCourseDescription, refreshCourses]);

  const handleDeleteCourse = useCallback(async (courseId: number) => {
    const ok = window.confirm('Delete this course? Evaluations under it will remain unless removed manually.');
    if (!ok) return;
    await deleteCourse(courseId);
    if (selectedCourseId === courseId) {
      setSelectedCourseId(null);
      setSelectedEvaluationId(null);
      setAssessmentContext(null);
    }
    await refreshCourses();
  }, [selectedCourseId, refreshCourses, setAssessmentContext]);

  const startEditEvaluation = useCallback((e: EvaluationItem) => {
    setEditingEvaluationId(e.id);
    setEditingEvaluationTitle(e.title);
    setEditingEvaluationDescription(e.description ?? '');
  }, []);

  const saveEditEvaluation = useCallback(async () => {
    if (!editingEvaluationId || !editingEvaluationTitle.trim() || !selectedCourseId) return;
    await updateEvaluation({
      id: editingEvaluationId,
      title: editingEvaluationTitle.trim(),
      description: editingEvaluationDescription.trim() || null,
      courseId: selectedCourseId,
    });
    setEditingEvaluationId(null);
    await refreshEvaluations(selectedCourseId);
  }, [editingEvaluationId, editingEvaluationTitle, editingEvaluationDescription, selectedCourseId, refreshEvaluations]);

  const handleDeleteEvaluation = useCallback(async (evaluationId: number) => {
    const ok = window.confirm('Delete this evaluation? This cannot be undone.');
    if (!ok) return;
    await deleteEvaluation(evaluationId);
    if (selectedEvaluationId === evaluationId) {
      setSelectedEvaluationId(null);
      setAssessmentContext(null);
    }
    if (selectedCourseId) await refreshEvaluations(selectedCourseId);
  }, [selectedEvaluationId, selectedCourseId, refreshEvaluations, setAssessmentContext]);

  const openWorkspace = Boolean(selectedCourseId && selectedEvaluationId);

  return (
    <div className="flex flex-col h-screen bg-background">
      {/* Header */}
      <header className="flex items-center gap-3 px-5 py-2.5 border-b border-border bg-card shrink-0">
        <div className="w-7 h-7 rounded-md bg-primary flex items-center justify-center">
          <GraduationCap className="w-4 h-4 text-primary-foreground" />
        </div>
        <div>
          <h1 className="text-sm font-semibold text-foreground">Exam Eval</h1>
          <p className="text-[11px] text-muted-foreground">
            {openWorkspace
              ? `${selectedCourse?.title ?? 'Course'} / ${selectedEvaluation?.title ?? 'Evaluation'}`
              : 'AI-Powered Scoring · Human-in-the-Loop'}
          </p>
        </div>
      </header>

      {!openWorkspace && (
        <div className="flex-1 overflow-y-auto p-6">
          <div className="max-w-6xl mx-auto grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-lg border border-border bg-card p-4 space-y-3 shadow-sm">
              <h2 className="text-xl font-semibold">Create / Select Course</h2>
              <div className="space-y-2">
                <input
                  value={courseTitle}
                  onChange={(e) => setCourseTitle(e.target.value)}
                  placeholder="Course title"
                  className="w-full rounded border border-input bg-background px-3 py-2 text-sm"
                />
                <input
                  value={courseCode}
                  onChange={(e) => setCourseCode(e.target.value)}
                  placeholder="Course code (optional)"
                  className="w-full rounded border border-input bg-background px-3 py-2 text-sm"
                />
                <textarea
                  value={courseDescription}
                  onChange={(e) => setCourseDescription(e.target.value)}
                  placeholder="Course details (optional)"
                  className="w-full rounded border border-input bg-background px-3 py-2 text-sm min-h-[80px]"
                />
                <Button onClick={handleCreateCourse} className="w-full">Create Course</Button>
              </div>
              <div className="space-y-2">
                {courses.map((c) => (
                  <div
                    key={c.id}
                    className={`rounded border px-3 py-2 ${selectedCourseId === c.id ? 'border-primary bg-primary/5' : 'border-border bg-background'}`}
                  >
                    {editingCourseId === c.id ? (
                      <div className="space-y-1.5">
                        <input value={editingCourseTitle} onChange={(e) => setEditingCourseTitle(e.target.value)} className="w-full rounded border border-input px-2 py-1 text-sm" />
                        <input value={editingCourseCode} onChange={(e) => setEditingCourseCode(e.target.value)} className="w-full rounded border border-input px-2 py-1 text-sm" placeholder="Course code" />
                        <textarea value={editingCourseDescription} onChange={(e) => setEditingCourseDescription(e.target.value)} className="w-full rounded border border-input px-2 py-1 text-sm min-h-[56px]" />
                        <div className="flex gap-2">
                          <Button size="sm" onClick={saveEditCourse}>Save</Button>
                          <Button size="sm" variant="outline" onClick={() => setEditingCourseId(null)}>Cancel</Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <button
                          onClick={() => {
                            setSelectedCourseId(c.id);
                            setSelectedEvaluationId(null);
                          }}
                          className="w-full text-left"
                        >
                          <p className="text-sm font-medium">{c.title}</p>
                          <p className="text-xs text-muted-foreground">{c.code ? `Code: ${c.code}` : 'No code'}{c.description ? ` · ${c.description}` : ''}</p>
                        </button>
                        <div className="flex gap-2 mt-2">
                          <Button size="sm" variant="outline" onClick={() => startEditCourse(c)}>Edit</Button>
                          <Button size="sm" variant="destructive" onClick={() => handleDeleteCourse(c.id)}>Delete</Button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-border bg-card p-4 space-y-3 shadow-sm">
              <h2 className="text-xl font-semibold">Create / Select Evaluation</h2>
              {!selectedCourseId ? (
                <p className="text-sm text-muted-foreground">Select a course first.</p>
              ) : (
                <>
                  <div className="space-y-2">
                    <input
                      value={evaluationTitle}
                      onChange={(e) => setEvaluationTitle(e.target.value)}
                      placeholder="Evaluation title (e.g., Midterm 1)"
                      className="w-full rounded border border-input bg-background px-3 py-2 text-sm"
                    />
                    <textarea
                      value={evaluationDescription}
                      onChange={(e) => setEvaluationDescription(e.target.value)}
                      placeholder="Evaluation details (optional)"
                      className="w-full rounded border border-input bg-background px-3 py-2 text-sm min-h-[80px]"
                    />
                    <Button onClick={handleCreateEvaluation} className="w-full">Create Evaluation</Button>
                  </div>
                  <div className="space-y-2">
                    {evaluations.map((e) => (
                      <div
                        key={e.id}
                        className={`rounded border px-3 py-2 ${selectedEvaluationId === e.id ? 'border-primary bg-primary/5' : 'border-border bg-background'}`}
                      >
                        {editingEvaluationId === e.id ? (
                          <div className="space-y-1.5">
                            <input value={editingEvaluationTitle} onChange={(ev) => setEditingEvaluationTitle(ev.target.value)} className="w-full rounded border border-input px-2 py-1 text-sm" />
                            <textarea value={editingEvaluationDescription} onChange={(ev) => setEditingEvaluationDescription(ev.target.value)} className="w-full rounded border border-input px-2 py-1 text-sm min-h-[56px]" />
                            <div className="flex gap-2">
                              <Button size="sm" onClick={saveEditEvaluation}>Save</Button>
                              <Button size="sm" variant="outline" onClick={() => setEditingEvaluationId(null)}>Cancel</Button>
                            </div>
                          </div>
                        ) : (
                          <>
                            <button
                              onClick={() => {
                                setSelectedEvaluationId(e.id);
                                setAssessmentContext(e.id);
                              }}
                              className="w-full text-left"
                            >
                              <p className="text-sm font-medium">{e.title}</p>
                              <p className="text-xs text-muted-foreground">{e.description || 'No description'}</p>
                            </button>
                            <div className="flex gap-2 mt-2">
                              <Button size="sm" variant="outline" onClick={() => startEditEvaluation(e)}>Edit</Button>
                              <Button size="sm" variant="destructive" onClick={() => handleDeleteEvaluation(e.id)}>Delete</Button>
                            </div>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {openWorkspace && (
        <div className="flex-1 min-h-0 flex">
          <PanelGroup direction="horizontal" className="flex min-h-0 w-full">
            <Panel defaultSize={28} minSize={18}>
              <div className="h-full min-h-0 p-4 overflow-y-auto bg-card">
                <div className="mb-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedEvaluationId(null);
                      setAssessmentContext(null);
                    }}
                  >
                    Back to Course/Evaluation
                  </Button>
                </div>
                <AssessmentSetup
                  onEvaluate={handleEvaluate}
                  onBulkEvaluate={bulkEvaluateDescriptiveFromPdfs}
                  isRunning={isRunning}
                />
              </div>
            </Panel>

            <PanelResizeHandle className="w-1 bg-border/30 hover:bg-border cursor-col-resize" aria-label="Resize setup panel" />

            <Panel defaultSize={23} minSize={18}>
              <div className="h-full min-h-0 p-4 overflow-y-auto">
                <AgentWorkflow steps={steps} />
              </div>
            </Panel>

            <PanelResizeHandle className="w-1 bg-border/30 hover:bg-border cursor-col-resize" aria-label="Resize workflow panel" />

            <Panel defaultSize={29} minSize={20}>
              <div className="h-full min-h-0 p-4 overflow-y-auto">
                <EvaluationResults
                  result={result}
                  routingInfo={routingInfo}
                  onOverrideCriterion={overrideScore}
                  onOverrideTotal={overrideTotal}
                  onSaveNote={handleSaveNote}
                />
                <BatchEvaluationTable
                  rows={batchRows}
                  onRunBatch={runBatchEvaluation}
                  canRunBatch={Boolean(activeAssessmentId)}
                  filter={batchFilter}
                  setFilter={setBatchFilter}
                  reviewCategoryFilter={reviewCategoryFilter}
                  setReviewCategoryFilter={setReviewCategoryFilter}
                  onOpenDetail={openBatchDetail}
                />
              </div>
            </Panel>

            <PanelResizeHandle className="w-1 bg-border/30 hover:bg-border cursor-col-resize" aria-label="Resize results panel" />

            <Panel defaultSize={20} minSize={12}>
              <div className="h-full min-h-0 p-4 overflow-y-auto bg-secondary/30">
                <MemoryPanel
                  notes={calibrationNotes}
                  onRemove={removeCalibrationNote}
                  autoInsights={result?.autoInsights}
                />
              </div>
            </Panel>
          </PanelGroup>
        </div>
      )}
    </div>
  );
};

export default Index;
