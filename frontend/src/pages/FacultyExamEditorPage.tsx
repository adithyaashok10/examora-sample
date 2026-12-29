import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { Exam, Question, QuestionType, User } from '../types';
import { MathRenderer } from '../components/MathRenderer';
import { ACADEMIC_YEARS, SEMESTERS } from '../constants/academics';
import { useDialogFocusTrap } from '../accessibility/useDialogFocusTrap';
import {
  FileText, Upload, Plus, Trash2, Save, Users,
  ShieldCheck, AlertCircle, CheckCircle2, Eye,
  RefreshCw, Check, X, Image as ImageIcon, Layers, FileCheck, Minus, Columns, BookOpen, ChevronDown, ChevronUp, ChevronLeft, ChevronRight, Sparkles
} from 'lucide-react';

export const FacultyExamEditorPage: React.FC = () => {
  const { examId } = useParams<{ examId: string }>();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [duration, setDuration] = useState(60);
  const [totalMarks, setTotalMarks] = useState(100);
  const [passMode, setPassMode] = useState<'marks' | 'grade'>('marks');
  const [passingMarks, setPassingMarks] = useState(40);
  const [passGrade, setPassGrade] = useState<'A' | 'B' | 'C' | 'D'>('C');
  const [maxAttempts, setMaxAttempts] = useState(1);
  const [restrictByEnrollment, setRestrictByEnrollment] = useState(true);
  const [targetCourse, setTargetCourse] = useState('');
  const [targetYear, setTargetYear] = useState('');
  const [targetSemester, setTargetSemester] = useState('');
  const [eligibleStudents, setEligibleStudents] = useState<User[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);

  // Document upload & extraction state
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadedDocId, setUploadedDocId] = useState<number | null>(null);
  const [extractedInfo, setExtractedInfo] = useState<any>(null);
  const [applyingImport, setApplyingImport] = useState(false);
  const [reprocessing, setReprocessing] = useState(false);
  const [savingDraftEdits, setSavingDraftEdits] = useState(false);
  const [regeneratingImgIdx, setRegeneratingImgIdx] = useState<number | null>(null);

  // Page Preview Modal state
  const [previewModal, setPreviewModal] = useState<{ pageNum: number; url: string } | null>(null);
  const previewDialogRef = useRef<HTMLDivElement>(null);
  const previewCloseBtnRef = useRef<HTMLButtonElement>(null);
  const closePreviewModal = useCallback(() => setPreviewModal(null), []);
  useDialogFocusTrap(Boolean(previewModal), previewDialogRef, closePreviewModal, previewCloseBtnRef);
  const [selectedPreviewPage, setSelectedPreviewPage] = useState<number>(1);
  const [splitView, setSplitView] = useState<boolean>(true);
  const [zoomLevel, setZoomLevel] = useState<number>(100);
  const [showMetadataDrawer, setShowMetadataDrawer] = useState<boolean>(true);

  // New Question Form state
  const [qText, setQText] = useState('');
  const [qType, setQType] = useState<QuestionType>('mcq');
  const [qMarks, setQMarks] = useState(2.0);
  const [qLatex, setQLatex] = useState('');
  const [qImageUrl, setQImageUrl] = useState('');
  const [qImageAlt, setQImageAlt] = useState('');
  const [qDiagramDesc, setQDiagramDesc] = useState('');
  const [qOptions, setQOptions] = useState<Array<{ option_label: string; option_text: string; is_correct: boolean }>>([
    { option_label: 'A', option_text: '', is_correct: true },
    { option_label: 'B', option_text: '', is_correct: false },
  ]);

  const [loading, setLoading] = useState(false);
  const [savedSuccess, setSavedSuccess] = useState(false);

  useEffect(() => {
    if (examId && examId !== 'new') {
      api.getExam(parseInt(examId)).then((exam) => {
        setTitle(exam.title);
        setSubject(exam.subject);
        setDescription(exam.description);
        setDuration(exam.duration_minutes);
        setTotalMarks(exam.total_marks);
        setPassingMarks(exam.passing_marks ?? 40);
        if (exam.pass_grade && ['A', 'B', 'C', 'D'].includes(exam.pass_grade)) {
          setPassMode('grade');
          setPassGrade(exam.pass_grade as 'A' | 'B' | 'C' | 'D');
        } else {
          setPassMode('marks');
        }
        setMaxAttempts(exam.max_attempts ?? 1);
        setRestrictByEnrollment(Boolean(exam.restrict_by_enrollment));
        setTargetCourse(exam.target_course || '');
        setTargetYear(exam.target_year || '');
        setTargetSemester(exam.target_semester || '');
      });
      api.getExamQuestions(parseInt(examId)).then((qs) => {
        setQuestions(qs);
      });
    }
  }, [examId]);

  useEffect(() => {
    if (typeof api.getStudentsDirectory !== 'function') return;
    const courseFilter = restrictByEnrollment ? (targetCourse.trim() || subject.trim()) : targetCourse.trim();
    api.getStudentsDirectory({
      course: courseFilter || undefined,
      year: targetYear || undefined,
      semester: targetSemester || undefined,
    })
      .then((list) => setEligibleStudents(Array.isArray(list) ? list : []))
      .catch(() => setEligibleStudents([]));
  }, [restrictByEnrollment, targetCourse, subject, targetYear, targetSemester]);

  const handleSaveExamDetails = async () => {
    const gradeMinPct: Record<'A' | 'B' | 'C' | 'D', number> = { A: 80, B: 60, C: 50, D: 40 };
    const effectivePassingMarks =
      passMode === 'grade'
        ? Math.round(totalMarks * (gradeMinPct[passGrade] / 100) * 100) / 100
        : Math.max(0, Math.min(totalMarks, passingMarks));
    const safeMaxAttempts = Math.max(1, Math.min(100, maxAttempts || 1));

    const payload = {
      title,
      subject,
      description,
      duration_minutes: duration,
      total_marks: totalMarks,
      passing_marks: effectivePassingMarks,
      pass_grade: passMode === 'grade' ? passGrade : null,
      max_attempts: safeMaxAttempts,
      target_course: targetCourse.trim() || (restrictByEnrollment ? subject.trim() || null : null),
      target_year: targetYear || null,
      target_semester: targetSemester || null,
      restrict_by_enrollment: restrictByEnrollment,
    };

    setLoading(true);
    try {
      if (examId && examId !== 'new') {
        await api.updateExam(parseInt(examId), payload);
        setSavedSuccess(true);
        setTimeout(() => setSavedSuccess(false), 3000);
      } else {
        const created = await api.createExam(payload);
        navigate(`/faculty/exams/${created.id}/edit`);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to save examination details.');
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async () => {
    if (!uploadFile || !examId || examId === 'new') {
      alert('Please save the examination first before uploading documents.');
      return;
    }

    setUploading(true);
    try {
      const uploadRes = await api.uploadDocument(parseInt(examId), uploadFile);
      const extracted = await api.getExtractedDocumentContent(uploadRes.document_id);
      setUploadedDocId(uploadRes.document_id);
      setExtractedInfo(extracted);
    } catch (err: any) {
      alert(err.message || 'Document processing failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleReprocess = async (forceOcr: boolean) => {
    if (!uploadedDocId) return;
    setReprocessing(true);
    try {
      const refreshed = await api.reprocessDocument(uploadedDocId, forceOcr);
      setExtractedInfo(refreshed);
    } catch (err: any) {
      alert(err.message || 'Reprocessing failed.');
    } finally {
      setReprocessing(false);
    }
  };

  const handleUpdateExtractedQuestion = (idx: number, field: string, value: any) => {
    setExtractedInfo((prev: any) => {
      if (!prev) return prev;
      const newQs = [...prev.questions];
      const updated = { ...newQs[idx], [field]: value };
      if ((field === 'image_alt_text' || field === 'diagram_description') && Array.isArray(updated.images) && updated.images.length > 0) {
        const imgs = [...updated.images];
        imgs[0] = {
          ...imgs[0],
          ...(field === 'image_alt_text' ? { alt_text: value } : { diagram_description: value }),
        };
        updated.images = imgs;
      }
      newQs[idx] = updated;
      return { ...prev, questions: newQs };
    });
  };

  const handleSaveExtractedEdits = async () => {
    if (!uploadedDocId || !extractedInfo?.questions) return;
    setSavingDraftEdits(true);
    try {
      const updated = await api.updateExtractedContent(uploadedDocId, extractedInfo.questions);
      setExtractedInfo(updated);
    } catch (err: any) {
      alert(err.message || 'Failed to save extraction edits.');
    } finally {
      setSavingDraftEdits(false);
    }
  };

  const handleRegenerateImageDescription = async (idx: number) => {
    const q = extractedInfo?.questions?.[idx];
    if (!q) return;
    const imgUrl = q.image_url || q.images?.[0]?.image_url;
    setRegeneratingImgIdx(idx);
    try {
      const res = await api.generateImageDescription(imgUrl, q.question_text);
      setExtractedInfo((prev: any) => {
        if (!prev) return prev;
        const newQs = [...prev.questions];
        const target = { ...newQs[idx] };
        target.image_alt_text = res.suggested_alt_text;
        if (res.suggested_diagram_description) {
          target.diagram_description = res.suggested_diagram_description;
        }
        if (Array.isArray(target.images) && target.images.length > 0) {
          const imgs = [...target.images];
          imgs[0] = {
            ...imgs[0],
            alt_text: res.suggested_alt_text,
            diagram_description: res.suggested_diagram_description || imgs[0].diagram_description,
            color_summary: res.color_summary || imgs[0].color_summary,
            detected_colors: res.detected_colors || imgs[0].detected_colors,
            color_details: res.color_details || imgs[0].color_details,
          };
          target.images = imgs;
        }
        newQs[idx] = target;
        return { ...prev, questions: newQs };
      });
    } catch (err: any) {
      alert(err.message || 'Failed to regenerate image and color description.');
    } finally {
      setRegeneratingImgIdx(null);
    }
  };

  const handleAppendColorInfoToAlt = (idx: number) => {
    const q = extractedInfo?.questions?.[idx];
    const colorSummary = q?.images?.[0]?.color_summary;
    if (!q || !colorSummary) return;
    const currentAlt = (q.image_alt_text || '').trim();
    if (currentAlt.toLowerCase().includes(colorSummary.toLowerCase())) return;
    const nextAlt = currentAlt ? `${currentAlt} ${colorSummary}` : colorSummary;
    handleUpdateExtractedQuestion(idx, 'image_alt_text', nextAlt);
  };

  const handleToggleVerify = (idx: number) => {
    setExtractedInfo((prev: any) => {
      if (!prev) return prev;
      const newQs = [...prev.questions];
      newQs[idx] = { ...newQs[idx], is_verified: !newQs[idx].is_verified };
      const pending = newQs.filter((q) => !q.is_verified).length;
      return { ...prev, questions: newQs, verification_pending_count: pending };
    });
  };

  const handleVerifyAll = () => {
    setExtractedInfo((prev: any) => {
      if (!prev) return prev;
      const newQs = prev.questions.map((q: any) => ({ ...q, is_verified: true }));
      return { ...prev, questions: newQs, verification_pending_count: 0 };
    });
  };

  const handleRemoveExtractedQuestion = (idx: number) => {
    setExtractedInfo((prev: any) => {
      if (!prev) return prev;
      const newQs = prev.questions.filter((_: any, i: number) => i !== idx);
      return { ...prev, questions: newQs, total_questions: newQs.length };
    });
  };

  const handleAddExtractedOption = (qIdx: number) => {
    setExtractedInfo((prev: any) => {
      if (!prev) return prev;
      const newQs = [...prev.questions];
      const curOpts = newQs[qIdx].options || [];
      const nextLabel = String.fromCharCode(65 + curOpts.length);
      newQs[qIdx] = {
        ...newQs[qIdx],
        options: [...curOpts, { option_label: nextLabel, option_text: '', is_correct: false }]
      };
      return { ...prev, questions: newQs };
    });
  };

  const handleUpdateExtractedOption = (qIdx: number, optIdx: number, field: string, val: any) => {
    setExtractedInfo((prev: any) => {
      if (!prev) return prev;
      const newQs = [...prev.questions];
      const curOpts = [...(newQs[qIdx].options || [])];
      curOpts[optIdx] = { ...curOpts[optIdx], [field]: val };
      newQs[qIdx] = { ...newQs[qIdx], options: curOpts };
      return { ...prev, questions: newQs };
    });
  };

  const handleRemoveExtractedOption = (qIdx: number, optIdx: number) => {
    setExtractedInfo((prev: any) => {
      if (!prev) return prev;
      const newQs = [...prev.questions];
      const curOpts = (newQs[qIdx].options || []).filter((_: any, i: number) => i !== optIdx);
      newQs[qIdx] = { ...newQs[qIdx], options: curOpts };
      return { ...prev, questions: newQs };
    });
  };

  const handleAddExtractedSubquestion = (qIdx: number) => {
    setExtractedInfo((prev: any) => {
      if (!prev) return prev;
      const newQs = [...prev.questions];
      const curSub = newQs[qIdx].subquestions || [];
      const nextLabel = '(' + String.fromCharCode(97 + curSub.length) + ')';
      newQs[qIdx] = {
        ...newQs[qIdx],
        subquestions: [...curSub, { label: nextLabel, text: '', marks: 2.0 }]
      };
      return { ...prev, questions: newQs };
    });
  };

  const handleUpdateExtractedSubquestion = (qIdx: number, sIdx: number, field: string, val: any) => {
    setExtractedInfo((prev: any) => {
      if (!prev) return prev;
      const newQs = [...prev.questions];
      const curSub = [...(newQs[qIdx].subquestions || [])];
      curSub[sIdx] = { ...curSub[sIdx], [field]: val };
      newQs[qIdx] = { ...newQs[qIdx], subquestions: curSub };
      return { ...prev, questions: newQs };
    });
  };

  const handleRemoveExtractedSubquestion = (qIdx: number, sIdx: number) => {
    setExtractedInfo((prev: any) => {
      if (!prev) return prev;
      const newQs = [...prev.questions];
      const curSub = (newQs[qIdx].subquestions || []).filter((_: any, i: number) => i !== sIdx);
      newQs[qIdx] = { ...newQs[qIdx], subquestions: curSub };
      return { ...prev, questions: newQs };
    });
  };

  const handleAdoptMetadata = () => {
    if (!extractedInfo?.examination_metadata) return;
    const meta = extractedInfo.examination_metadata;
    if (meta.course_name && !subject) setSubject(meta.course_name);
    if (meta.exam_title && !title) setTitle(meta.exam_title);
    if (meta.duration_minutes) setDuration(meta.duration_minutes);
    if (meta.total_marks) setTotalMarks(meta.total_marks);
  };

  const handleConfirmImport = async (verifiedOnly: boolean = false) => {
    if (!uploadedDocId || !extractedInfo) return;
    const toImport = verifiedOnly
      ? extractedInfo.questions.filter((q: any) => q.is_verified)
      : extractedInfo.questions;

    if (toImport.length === 0) {
      alert('No verified questions selected to import. Mark questions as verified or choose Import All.');
      return;
    }

    setApplyingImport(true);
    try {
      await api.applyExtractedContentToExam(uploadedDocId, toImport);
      const qs = await api.getExamQuestions(parseInt(examId!));
      setQuestions(qs);
      setExtractedInfo(null);
      setUploadedDocId(null);
      setUploadFile(null);
      alert(`Successfully imported ${toImport.length} questions into the examination!`);
    } catch (err: any) {
      alert(err.message || 'Failed to import questions.');
    } finally {
      setApplyingImport(false);
    }
  };

  const handleAddQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!examId || examId === 'new') {
      alert('Please save basic exam details before adding questions.');
      return;
    }

    try {
      const qPayload = {
        question_number: questions.length + 1,
        question_text: qText,
        question_type: qType,
        marks: qMarks,
        page_number: 1,
        latex_content: qLatex || undefined,
        image_url: qImageUrl || undefined,
        image_alt_text: qImageAlt || undefined,
        diagram_description: qDiagramDesc || undefined,
        options: qType === 'mcq' ? qOptions : [],
      };

      const created = await api.addQuestion(parseInt(examId), qPayload);
      setQuestions([...questions, created]);

      // Reset form
      setQText('');
      setQLatex('');
      setQImageUrl('');
      setQImageAlt('');
      setQDiagramDesc('');
      setQOptions([
        { option_label: 'A', option_text: '', is_correct: true },
        { option_label: 'B', option_text: '', is_correct: false },
      ]);
    } catch (err: any) {
      alert(err.message || 'Failed to add question.');
    }
  };

  const handleAddOption = () => {
    const nextLabel = String.fromCharCode(65 + qOptions.length);
    setQOptions([...qOptions, { option_label: nextLabel, option_text: '', is_correct: false }]);
  };

  const handleDeleteQuestion = async (questionId: number) => {
    if (!confirm('Are you sure you want to delete this question?')) return;
    try {
      await api.deleteQuestion(questionId);
      setQuestions(questions.filter((q) => q.id !== questionId));
    } catch (err: any) {
      alert(err.message || 'Failed to delete question.');
    }
  };

  const openPagePreview = (pageNum: number) => {
    if (!uploadedDocId) return;
    // URL relative to backend
    const previewUrl = `/api/documents/${uploadedDocId}/pages/${pageNum}/preview`;
    setPreviewModal({ pageNum, url: previewUrl });
  };

  return (
    <div className="max-w-6xl mx-auto space-y-8 pb-16">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400">
            Faculty Examination Studio
          </span>
          <h1 className="font-display text-2xl md:text-3xl font-black tracking-tight text-slate-900 dark:text-white mt-1">
            {examId === 'new' ? 'Create Examination Paper' : `Edit: ${title || 'Untitled Exam'}`}
          </h1>
        </div>

        {examId && examId !== 'new' && (
          <div className="flex items-center gap-3">
            <button
              onClick={() => navigate(`/faculty/exams/${examId}/preview`)}
              className="px-4 py-2 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl transition-all flex items-center gap-1.5"
            >
              <Eye className="w-4 h-4 text-slate-500" />
              <span>Preview Paper</span>
            </button>
            <button
              onClick={() => navigate(`/faculty/exams/${examId}/accessibility`)}
              className="px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold rounded-xl shadow-sm transition-all flex items-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>Run WCAG Audit</span>
            </button>
          </div>
        )}
      </div>

      {savedSuccess && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 rounded-2xl flex items-center gap-2 text-sm font-semibold">
          <CheckCircle2 className="w-5 h-5 text-emerald-600" />
          <span>Examination details updated successfully!</span>
        </div>
      )}

      {/* Basic Settings Section */}
      <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 md:p-8 border border-slate-200 dark:border-slate-800 shadow-soft space-y-6">
        <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <FileText className="w-5 h-5 text-indigo-700 dark:text-indigo-400" />
          <span>Examination Metadata & Rules</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
              Examination Title
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Midterm Examination: Data Structures & Algorithms"
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-semibold focus:ring-4 focus:ring-indigo-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
              Subject / Course Code
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="e.g. CS-204"
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-semibold focus:ring-4 focus:ring-indigo-400 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
              Duration (Minutes)
            </label>
            <input
              type="number"
              value={duration}
              onChange={(e) => setDuration(parseInt(e.target.value) || 60)}
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-semibold focus:ring-4 focus:ring-indigo-400 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="exam-total-marks" className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
              Total Examination Marks
            </label>
            <input
              id="exam-total-marks"
              type="number"
              min={1}
              value={totalMarks}
              onChange={(e) => setTotalMarks(parseFloat(e.target.value) || 100)}
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-semibold focus:ring-4 focus:ring-indigo-400 focus:outline-none"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                Pass Criteria
              </span>
              <div className="inline-flex rounded-lg border border-slate-300 dark:border-slate-600 overflow-hidden text-[11px] font-bold" role="group" aria-label="Pass threshold type">
                <button
                  type="button"
                  onClick={() => setPassMode('marks')}
                  aria-pressed={passMode === 'marks'}
                  className={`px-2.5 py-1 transition-colors ${
                    passMode === 'marks'
                      ? 'bg-indigo-700 text-white'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  By Marks
                </button>
                <button
                  type="button"
                  onClick={() => setPassMode('grade')}
                  aria-pressed={passMode === 'grade'}
                  className={`px-2.5 py-1 transition-colors ${
                    passMode === 'grade'
                      ? 'bg-indigo-700 text-white'
                      : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  By Grade
                </button>
              </div>
            </div>

            {passMode === 'marks' ? (
              <div>
                <input
                  id="exam-passing-marks"
                  aria-label="Minimum Passing Marks"
                  type="number"
                  min={0}
                  max={totalMarks}
                  step="0.5"
                  value={passingMarks}
                  onChange={(e) => setPassingMarks(Math.max(0, parseFloat(e.target.value) || 0))}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-semibold focus:ring-4 focus:ring-indigo-400 focus:outline-none"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Students need at least <strong>{passingMarks}</strong> / {totalMarks} marks ({totalMarks > 0 ? Math.round((passingMarks / totalMarks) * 100) : 0}%) to pass.
                </p>
              </div>
            ) : (
              <div>
                <select
                  id="exam-pass-grade"
                  aria-label="Minimum Passing Grade"
                  value={passGrade}
                  onChange={(e) => setPassGrade(e.target.value as 'A' | 'B' | 'C' | 'D')}
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-semibold focus:ring-4 focus:ring-indigo-400 focus:outline-none"
                >
                  <option value="A">Grade A (80% and above)</option>
                  <option value="B">Grade B (60% and above)</option>
                  <option value="C">Grade C (50% and above)</option>
                  <option value="D">Grade D (40% and above)</option>
                </select>
                <p className="text-[11px] text-slate-500 mt-1">
                  Students achieving Grade <strong>{passGrade}</strong> or higher will pass.
                </p>
              </div>
            )}
          </div>

          <div>
            <label htmlFor="exam-max-attempts" className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
              Allowed Attempts per Student
            </label>
            <input
              id="exam-max-attempts"
              type="number"
              min={1}
              max={100}
              value={maxAttempts}
              onChange={(e) => setMaxAttempts(Math.max(1, parseInt(e.target.value) || 1))}
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-semibold focus:ring-4 focus:ring-indigo-400 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              Each student can attend this examination up to <strong>{maxAttempts}</strong> {maxAttempts === 1 ? 'time' : 'times'}.
            </p>
          </div>

          <div className="md:col-span-2 p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                  <Users className="w-4 h-4" aria-hidden="true" />
                  <span>Target Student Audience (Course, Year &amp; Semester Restriction)</span>
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5">
                  Only students enrolled in the matching course/subject, academic year, and semester will receive this published exam.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={restrictByEnrollment}
                  onChange={(e) => setRestrictByEnrollment(e.target.checked)}
                  className="w-4 h-4 rounded border-slate-300 text-indigo-700 focus:ring-2 focus:ring-indigo-500"
                />
                <span>Restrict to Course/Subject Students Only</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label htmlFor="exam-target-course" className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Target Course / Subject
                </label>
                <input
                  id="exam-target-course"
                  type="text"
                  value={targetCourse}
                  onChange={(e) => setTargetCourse(e.target.value)}
                  placeholder={subject ? `Defaults to: ${subject}` : 'e.g. Computer Science'}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold focus:ring-2 focus:ring-indigo-400 focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="exam-target-year" className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Target Year / Class
                </label>
                <select
                  id="exam-target-year"
                  value={targetYear}
                  onChange={(e) => setTargetYear(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold focus:ring-2 focus:ring-indigo-400 focus:outline-none"
                >
                  <option value="">All Years / Classes</option>
                  {ACADEMIC_YEARS.map((y) => (
                    <option key={y} value={y}>{y}</option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="exam-target-semester" className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Target Semester
                </label>
                <select
                  id="exam-target-semester"
                  value={targetSemester}
                  onChange={(e) => setTargetSemester(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs font-semibold focus:ring-2 focus:ring-indigo-400 focus:outline-none"
                >
                  <option value="">All Semesters</option>
                  {SEMESTERS.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-300 flex flex-wrap items-center gap-2">
              <strong className="text-indigo-700 dark:text-indigo-300">
                Matching Students ({eligibleStudents.length}):
              </strong>
              {eligibleStudents.length > 0 ? (
                <span>
                  {eligibleStudents.slice(0, 5).map((s) => s.full_name).join(', ')}
                  {eligibleStudents.length > 5 ? ` +${eligibleStudents.length - 5} more` : ''}
                </span>
              ) : (
                <span className="italic text-slate-500">
                  No currently categorized students match these criteria yet. Categorize students from the Faculty or Admin dashboard.
                </span>
              )}
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
              Description / Instructions
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Instructions for students regarding allowed materials, calculators, and accommodations..."
              className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm focus:ring-4 focus:ring-indigo-400 focus:outline-none"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            onClick={handleSaveExamDetails}
            disabled={loading}
            className="px-6 py-2.5 bg-obsidian hover:bg-slate-800 text-white font-bold text-sm rounded-xl shadow-sm transition-all flex items-center gap-2"
          >
            <Save className="w-4 h-4 text-indigo-400" />
            <span>{examId === 'new' ? 'Save & Continue to Questions' : 'Update Details'}</span>
          </button>
        </div>
      </section>

      {/* Advanced Image-Based & Document Upload Section */}
      {examId && examId !== 'new' && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 md:p-8 border border-slate-200 dark:border-slate-800 shadow-soft space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Upload className="w-5 h-5 text-indigo-700 dark:text-indigo-400" />
                <span>Upload Question Paper (Hybrid Text + Image + Scanned PDF OCR)</span>
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Supports scanned pages, questions inside screenshots, diagrams, equations, and tables.
              </p>
            </div>
            {extractedInfo && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleReprocess(false)}
                  disabled={reprocessing}
                  className="px-3 py-1.5 border border-slate-300 dark:border-slate-600 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl flex items-center gap-1.5"
                  title="Re-extract using hybrid engine"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${reprocessing ? 'animate-spin' : ''}`} />
                  <span>Re-extract</span>
                </button>
                <button
                  onClick={() => handleReprocess(true)}
                  disabled={reprocessing}
                  className="px-3 py-1.5 bg-purple-50 dark:bg-purple-950/40 border border-purple-200 dark:border-purple-800 hover:bg-purple-100 text-purple-700 dark:text-purple-300 text-xs font-bold rounded-xl flex items-center gap-1.5"
                  title="Force complete Tesseract OCR on all pages"
                >
                  <Layers className="w-3.5 h-3.5 text-purple-600" />
                  <span>Force Full OCR</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-4 pt-1">
            <input
              type="file"
              accept=".pdf,.docx"
              onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
              className="text-sm file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-bold file:bg-indigo-50 file:text-indigo-700 hover:file:bg-indigo-100"
            />
            <button
              onClick={handleFileUpload}
              disabled={!uploadFile || uploading}
              className="px-5 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-bold rounded-xl shadow-sm disabled:opacity-50 flex items-center gap-2"
            >
              {uploading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Extracting Questions & Running OCR...</span>
                </>
              ) : (
                <>
                  <Layers className="w-4 h-4" />
                  <span>Upload & Process Paper</span>
                </>
              )}
            </button>
          </div>

          {/* Document Processing Status Dashboard */}
          {extractedInfo && (
            <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-700 space-y-5">
              {/* Status Header Banner */}
              <div className="p-4 bg-indigo-50/70 dark:bg-indigo-950/40 rounded-2xl border border-indigo-200 dark:border-indigo-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-black text-indigo-950 dark:text-indigo-200 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-indigo-700 dark:text-indigo-400" />
                      <span>Document Extraction Status: {extractedInfo.extraction_status?.toUpperCase() || 'COMPLETED'}</span>
                    </h3>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {extractedInfo.ocr_applied
                        ? 'Scanned pages detected — PyMuPDF OCR transcribed image content without contaminating questions with headers/metadata.'
                        : 'Native digital text verified. Headers, footers, and administrative metadata successfully separated from questions.'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSplitView(!splitView)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 transition-all ${
                        splitView
                          ? 'bg-indigo-700 text-white border-indigo-700'
                          : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                      }`}
                      title="Toggle Side-by-Side Dual Panel Workspace"
                    >
                      <Columns className="w-3.5 h-3.5" />
                      <span>{splitView ? 'Dual Panel Active' : 'Enable Split View'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveExtractedEdits}
                      disabled={savingDraftEdits}
                      className="px-3.5 py-1.5 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5 disabled:opacity-50"
                      title="Save your edited descriptions and verification status before importing"
                    >
                      <Save className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
                      <span>{savingDraftEdits ? 'Saving...' : 'Save Draft Edits'}</span>
                    </button>
                    <button
                      onClick={handleVerifyAll}
                      className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-sm flex items-center gap-1.5"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Verify All</span>
                    </button>
                    <button
                      onClick={() => handleConfirmImport(true)}
                      disabled={applyingImport}
                      className="px-4 py-1.5 bg-indigo-700 hover:bg-indigo-800 text-white text-xs font-black rounded-xl shadow-sm flex items-center gap-1.5"
                    >
                      <FileCheck className="w-3.5 h-3.5" />
                      <span>Import Verified Only ({extractedInfo.questions?.filter((q: any) => q.is_verified).length || 0})</span>
                    </button>
                    <button
                      onClick={() => handleConfirmImport(false)}
                      disabled={applyingImport}
                      className="px-4 py-1.5 bg-obsidian hover:bg-slate-800 text-indigo-300 text-xs font-bold rounded-xl shadow-sm"
                    >
                      <span>Import All ({extractedInfo.total_questions})</span>
                    </button>
                    <button
                      onClick={() => { setExtractedInfo(null); setUploadedDocId(null); }}
                      className="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl"
                    >
                      Discard
                    </button>
                  </div>
                </div>

                {/* Metrics Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 pt-2 border-t border-indigo-200/60 dark:border-indigo-800/60 text-center">
                  <div className="p-2 bg-white/70 dark:bg-slate-900/60 rounded-xl">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">Total Pages</span>
                    <span className="text-base font-black text-slate-800 dark:text-slate-100">{extractedInfo.total_pages || 1}</span>
                  </div>
                  <div className="p-2 bg-white/70 dark:bg-slate-900/60 rounded-xl">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-purple-600">OCR Pages</span>
                    <span className="text-base font-black text-purple-700 dark:text-purple-300">{extractedInfo.scanned_pages_count || 0}</span>
                  </div>
                  <div className="p-2 bg-white/70 dark:bg-slate-900/60 rounded-xl">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-blue-600">Native Pages</span>
                    <span className="text-base font-black text-blue-700 dark:text-blue-300">{extractedInfo.native_text_pages_count || 1}</span>
                  </div>
                  <div className="p-2 bg-white/70 dark:bg-slate-900/60 rounded-xl">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-indigo-600">Images/Plots</span>
                    <span className="text-base font-black text-indigo-700 dark:text-indigo-300">{extractedInfo.images_extracted_count || 0}</span>
                  </div>
                  <div className="p-2 bg-white/70 dark:bg-slate-900/60 rounded-xl">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-emerald-600">Valid Questions</span>
                    <span className="text-base font-black text-emerald-700 dark:text-emerald-300">{extractedInfo.total_questions || 0}</span>
                  </div>
                  <div className="p-2 bg-white/70 dark:bg-slate-900/60 rounded-xl">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-amber-600">Pending Review</span>
                    <span className="text-base font-black text-amber-700 dark:text-amber-300">
                      {extractedInfo.questions?.filter((q: any) => !q.is_verified).length || 0}
                    </span>
                  </div>
                  <div className="p-2 bg-white/70 dark:bg-slate-900/60 rounded-xl">
                    <span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">Confidence</span>
                    <span className="text-base font-black text-indigo-700 dark:text-indigo-400">
                      {Math.round((extractedInfo.confidence_score || 0.88) * 100)}%
                    </span>
                  </div>
                </div>
              </div>

              {/* Detected Metadata & Instructions Card (Separated from Questions) */}
              {(extractedInfo.examination_metadata || (extractedInfo.instructions && extractedInfo.instructions.length > 0)) && (
                <div className="p-4 bg-slate-50 dark:bg-slate-900/80 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-amber-500" />
                      <h4 className="text-xs font-black uppercase tracking-wider text-slate-800 dark:text-slate-200">
                        Detected Examination Metadata & Instructions
                      </h4>
                      <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 rounded-full">
                        Isolated from Question Bank
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={handleAdoptMetadata}
                        className="px-2.5 py-1 text-xs font-bold text-indigo-700 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300 rounded-lg flex items-center gap-1"
                        title="Copy detected metadata into exam title, subject, duration & marks"
                      >
                        <Save className="w-3 h-3" /> Adopt to Exam Details
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowMetadataDrawer(!showMetadataDrawer)}
                        className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                      >
                        {showMetadataDrawer ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {showMetadataDrawer && (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800 text-xs">
                      {/* Metadata Items */}
                      <div className="space-y-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                          Examination Administrative Header
                        </span>
                        <div className="space-y-1">
                          {extractedInfo.examination_metadata?.institution && (
                            <div className="flex items-start gap-1.5 text-slate-700 dark:text-slate-300">
                              <span className="font-bold text-slate-500 min-w-20">Institution:</span>
                              <span className="font-semibold">{extractedInfo.examination_metadata.institution}</span>
                            </div>
                          )}
                          {extractedInfo.examination_metadata?.exam_title && (
                            <div className="flex items-start gap-1.5 text-slate-700 dark:text-slate-300">
                              <span className="font-bold text-slate-500 min-w-20">Exam Title:</span>
                              <span className="font-semibold">{extractedInfo.examination_metadata.exam_title}</span>
                            </div>
                          )}
                          {(extractedInfo.examination_metadata?.course_name || extractedInfo.examination_metadata?.subject_code) && (
                            <div className="flex items-start gap-1.5 text-slate-700 dark:text-slate-300">
                              <span className="font-bold text-slate-500 min-w-20">Subject/Code:</span>
                              <span>
                                {extractedInfo.examination_metadata.course_name || 'N/A'}{' '}
                                {extractedInfo.examination_metadata.subject_code && (
                                  <span className="px-1.5 py-0.5 bg-slate-200 dark:bg-slate-800 font-mono text-[10px] rounded">
                                    {extractedInfo.examination_metadata.subject_code}
                                  </span>
                                )}
                              </span>
                            </div>
                          )}
                          {extractedInfo.examination_metadata?.duration_minutes && (
                            <div className="flex items-start gap-1.5 text-slate-700 dark:text-slate-300">
                              <span className="font-bold text-slate-500 min-w-20">Duration:</span>
                              <span>{extractedInfo.examination_metadata.duration_minutes} Minutes</span>
                            </div>
                          )}
                          {extractedInfo.examination_metadata?.total_marks && (
                            <div className="flex items-start gap-1.5 text-slate-700 dark:text-slate-300">
                              <span className="font-bold text-slate-500 min-w-20">Max Marks:</span>
                              <span>{extractedInfo.examination_metadata.total_marks}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Instructions Items */}
                      <div className="space-y-1.5">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block">
                          Instructions & Guidelines ({extractedInfo.instructions?.length || 0})
                        </span>
                        {extractedInfo.instructions && extractedInfo.instructions.length > 0 ? (
                          <ul className="space-y-1 list-disc list-inside text-slate-600 dark:text-slate-400">
                            {extractedInfo.instructions.map((inst: string, iIdx: number) => (
                              <li key={iIdx} className="text-[11px] leading-relaxed">
                                {inst}
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="text-[11px] text-slate-400 italic">No general instructions detected.</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Dual-Panel Review Workspace */}
              <div className={`grid gap-6 items-start ${splitView ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1'}`}>
                {/* Left Panel: Interactive PDF Page Viewer */}
                {splitView && uploadedDocId && (
                  <div className="lg:col-span-5 sticky top-4 space-y-3 p-4 bg-obsidian text-white rounded-2xl border border-slate-800 shadow-elevated">
                    <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                      <div className="flex items-center gap-2">
                        <FileText className="w-4 h-4 text-indigo-400" />
                        <h4 className="text-xs font-bold text-white">
                          Document Preview
                        </h4>
                      </div>

                      {/* Zoom Controls */}
                      <div className="flex items-center gap-1 bg-slate-800 px-2 py-1 rounded-xl text-xs">
                        <button
                          type="button"
                          onClick={() => setZoomLevel((z) => Math.max(70, z - 15))}
                          className="p-1 text-slate-300 hover:text-white"
                          title="Zoom out"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                        <span className="font-mono text-[11px] w-10 text-center font-bold">{zoomLevel}%</span>
                        <button
                          type="button"
                          onClick={() => setZoomLevel((z) => Math.min(200, z + 15))}
                          className="p-1 text-slate-300 hover:text-white"
                          title="Zoom in"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Page Navigation */}
                    <div className="flex items-center justify-between text-xs">
                      <button
                        type="button"
                        disabled={selectedPreviewPage <= 1}
                        onClick={() => setSelectedPreviewPage((p) => Math.max(1, p - 1))}
                        className="px-2 py-1 bg-slate-800 disabled:opacity-40 hover:bg-slate-700 rounded-lg flex items-center gap-1"
                      >
                        <ChevronLeft className="w-3 h-3" /> Prev
                      </button>
                      <span className="font-bold text-indigo-400 text-xs">
                        Page {selectedPreviewPage} of {extractedInfo.total_pages || 1}
                      </span>
                      <button
                        type="button"
                        disabled={selectedPreviewPage >= (extractedInfo.total_pages || 1)}
                        onClick={() => setSelectedPreviewPage((p) => Math.min(extractedInfo.total_pages || 1, p + 1))}
                        className="px-2 py-1 bg-slate-800 disabled:opacity-40 hover:bg-slate-700 rounded-lg flex items-center gap-1"
                      >
                        Next <ChevronRight className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Thumbnail pills */}
                    <div className="flex items-center gap-1.5 overflow-x-auto py-1">
                      {Array.from({ length: extractedInfo.total_pages || 1 }, (_, i) => i + 1).map((pNum) => (
                        <button
                          key={pNum}
                          type="button"
                          onClick={() => setSelectedPreviewPage(pNum)}
                          className={`w-7 h-7 rounded-lg text-xs font-bold transition-all flex items-center justify-center ${
                            selectedPreviewPage === pNum
                              ? 'bg-indigo-600 text-white shadow-sm'
                              : 'bg-slate-800 text-slate-400 hover:text-white hover:bg-slate-700'
                          }`}
                        >
                          {pNum}
                        </button>
                      ))}
                    </div>

                    {/* Image Viewport */}
                    <div className="overflow-auto max-h-[600px] rounded-2xl bg-slate-950 p-2 flex items-center justify-center border border-slate-800">
                      <img
                        src={`/api/documents/${uploadedDocId}/pages/${selectedPreviewPage}/preview`}
                        alt={`Document Page ${selectedPreviewPage}`}
                        style={{ transform: `scale(${zoomLevel / 100})`, transformOrigin: 'top center' }}
                        className="max-w-full h-auto rounded-lg shadow-md transition-transform duration-150"
                        onError={(e: any) => {
                          e.target.style.display = 'none';
                        }}
                      />
                    </div>

                    {/* Active Page Questions Quick-Pills */}
                    <div className="pt-2 border-t border-slate-800">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">
                        Questions on this page:
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {extractedInfo.questions
                          ?.filter((q: any) => (q.page_number || 1) === selectedPreviewPage)
                          .map((q: any, i: number) => (
                            <a
                              key={i}
                              href={`#q-extracted-${q.question_number}`}
                              className="px-2 py-0.5 bg-slate-800 hover:bg-indigo-900/50 text-indigo-300 font-mono text-[10px] font-bold rounded border border-slate-700"
                            >
                              Q{q.question_number} ({q.marks}M)
                            </a>
                          ))}
                        {extractedInfo.questions?.filter((q: any) => (q.page_number || 1) === selectedPreviewPage).length === 0 && (
                          <span className="text-[10px] text-slate-500 italic">No questions on this page (metadata/instructions only).</span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* Right Panel: Segmented Questions List */}
                <div className={`${splitView ? 'lg:col-span-7' : 'w-full'} space-y-4 max-h-[780px] overflow-y-auto pr-1`}>
                  {extractedInfo.questions?.map((eq: any, idx: number) => {
                    const isVerified = Boolean(eq.is_verified);
                    const confPct = Math.round((eq.extraction_confidence || 0.85) * 100);

                    return (
                      <div
                        id={`q-extracted-${eq.question_number}`}
                        key={idx}
                        className={`p-5 rounded-2xl border transition-all space-y-4 ${
                          isVerified
                            ? 'bg-emerald-50/30 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800'
                            : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {/* Card Header */}
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2.5 py-1 bg-obsidian text-indigo-400 font-mono text-xs font-bold rounded-lg">
                              Q{eq.question_number}
                            </span>

                            <select
                              value={eq.question_type}
                              onChange={(e) => handleUpdateExtractedQuestion(idx, 'question_type', e.target.value)}
                              className="px-2.5 py-1 text-xs font-bold rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                            >
                              <option value="mcq">MCQ</option>
                              <option value="descriptive">Descriptive</option>
                              <option value="mathematical">Mathematical</option>
                              <option value="programming">Programming</option>
                              <option value="image">Image</option>
                              <option value="diagram">Diagram</option>
                            </select>

                            {/* Source Badge */}
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${
                              eq.source_type === 'scanned_ocr'
                                ? 'bg-purple-100 text-purple-800 dark:bg-purple-950 dark:text-purple-300'
                                : eq.source_type === 'image_ocr'
                                ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300'
                                : 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300'
                            }`}>
                              {eq.source_type || 'native_text'}
                            </span>

                            {/* Examination Part & Module Badges */}
                            {eq.part && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-sky-100 text-sky-800 dark:bg-sky-950 dark:text-sky-300">
                                {eq.part}
                              </span>
                            )}
                            {eq.module && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                                {eq.module}
                              </span>
                            )}
                            {eq.is_or_alternative && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300 border border-amber-300 dark:border-amber-700">
                                OR Alternative
                              </span>
                            )}
                            {eq.pages && eq.pages.length > 1 && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                                Pages {eq.pages.join(', ')}
                              </span>
                            )}

                            {/* Confidence Badge */}
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              confPct >= 90
                                ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            }`}>
                              {confPct}% conf
                            </span>

                            {/* Page Reference button */}
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedPreviewPage(eq.page_number || 1);
                                if (!splitView) openPagePreview(eq.page_number || 1);
                              }}
                              className="px-2 py-0.5 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-md text-[10px] font-bold flex items-center gap-1"
                              title="Inspect original page in PDF preview"
                            >
                              <Eye className="w-3 h-3" />
                              <span>Page {eq.page_number || 1}</span>
                            </button>
                          </div>

                          {/* Right Action Controls */}
                          <div className="flex items-center gap-2">
                            <div className="flex items-center gap-1">
                              <label className="text-xs font-bold text-slate-500">Marks:</label>
                              <input
                                type="number"
                                value={eq.marks}
                                onChange={(e) => handleUpdateExtractedQuestion(idx, 'marks', parseFloat(e.target.value) || 1.0)}
                                className="w-14 px-2 py-1 text-xs font-bold rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200"
                              />
                            </div>

                            {/* Verification Toggle */}
                            <button
                              type="button"
                              onClick={() => handleToggleVerify(idx)}
                              className={`px-3 py-1 rounded-xl text-xs font-bold flex items-center gap-1 transition-all ${
                                isVerified
                                  ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                                  : 'bg-amber-100 text-amber-900 hover:bg-amber-200 dark:bg-amber-950 dark:text-amber-300'
                              }`}
                            >
                              {isVerified ? (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>Verified</span>
                                </>
                              ) : (
                                <>
                                  <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
                                  <span>Verify</span>
                                </>
                              )}
                            </button>

                            {/* Delete Question */}
                            <button
                              type="button"
                              onClick={() => handleRemoveExtractedQuestion(idx)}
                              className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg"
                              title="Exclude Question from import"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* Question Text Editor */}
                        <div>
                          <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                            Question Prompt / Problem Text:
                          </label>
                          <textarea
                            rows={2}
                            value={eq.question_text}
                            onChange={(e) => handleUpdateExtractedQuestion(idx, 'question_text', e.target.value)}
                            className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-slate-100 font-medium"
                          />
                        </div>

                        {/* Subquestions Breakdown Editor */}
                        {((eq.subquestions && eq.subquestions.length > 0) || eq.question_type === 'descriptive') && (
                          <div className="space-y-2 p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
                                <BookOpen className="w-3.5 h-3.5 text-indigo-700 dark:text-indigo-400" />
                                <span>Subquestions / Multi-part Structure ({eq.subquestions?.length || 0})</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => handleAddExtractedSubquestion(idx)}
                                className="text-xs font-bold text-indigo-700 dark:text-indigo-400 hover:underline flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3" /> Add Subquestion
                              </button>
                            </div>

                            {eq.subquestions && eq.subquestions.length > 0 && (
                              <div className="space-y-2 pt-1">
                                {eq.subquestions.map((sub: any, sIdx: number) => (
                                  <div key={sIdx} className="flex items-center gap-2 p-2 bg-slate-50 dark:bg-slate-900/60 rounded-lg border border-slate-200 dark:border-slate-700">
                                    <input
                                      type="text"
                                      value={sub.label}
                                      onChange={(e) => handleUpdateExtractedSubquestion(idx, sIdx, 'label', e.target.value)}
                                      className="w-12 px-2 py-1 text-xs font-bold text-center rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                                      placeholder="(a)"
                                    />
                                    <input
                                      type="text"
                                      value={sub.text}
                                      onChange={(e) => handleUpdateExtractedSubquestion(idx, sIdx, 'text', e.target.value)}
                                      className="flex-1 px-2.5 py-1 text-xs rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                                      placeholder="Subquestion text..."
                                    />
                                    <div className="flex items-center gap-1">
                                      <input
                                        type="number"
                                        value={sub.marks}
                                        onChange={(e) => handleUpdateExtractedSubquestion(idx, sIdx, 'marks', parseFloat(e.target.value) || 1.0)}
                                        className="w-14 px-1.5 py-1 text-xs text-center font-bold rounded border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800"
                                      />
                                      <span className="text-[10px] font-bold text-slate-500">M</span>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => handleRemoveExtractedSubquestion(idx, sIdx)}
                                      className="p-1 text-slate-400 hover:text-rose-500"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}

                        {/* MCQ Options Editor */}
                        {eq.question_type === 'mcq' && (
                          <div className="space-y-2 p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700">
                            <div className="flex items-center justify-between">
                              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                Options & Answers ({eq.options?.length || 0})
                              </span>
                              <button
                                type="button"
                                onClick={() => handleAddExtractedOption(idx)}
                                className="text-xs font-bold text-indigo-700 dark:text-indigo-400 hover:underline flex items-center gap-1"
                              >
                                <Plus className="w-3 h-3" /> Add Option
                              </button>
                            </div>

                            <div className="space-y-2">
                              {eq.options?.map((opt: any, oIdx: number) => (
                                <div key={oIdx} className="flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const updated = (eq.options || []).map((o: any, i: number) => ({
                                        ...o,
                                        is_correct: i === oIdx ? !o.is_correct : o.is_correct
                                      }));
                                      handleUpdateExtractedQuestion(idx, 'options', updated);
                                    }}
                                    className={`w-7 h-7 rounded-lg font-bold text-xs flex items-center justify-center border ${
                                      opt.is_correct
                                        ? 'bg-emerald-600 text-white border-emerald-600'
                                        : 'border-slate-300 text-slate-500 hover:border-slate-400'
                                    }`}
                                    title="Toggle correct option"
                                  >
                                    {opt.option_label}
                                  </button>
                                  <input
                                    type="text"
                                    value={opt.option_text}
                                    onChange={(e) => handleUpdateExtractedOption(idx, oIdx, 'option_text', e.target.value)}
                                    className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs"
                                    placeholder={`Option ${opt.option_label} text`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveExtractedOption(idx, oIdx)}
                                    className="p-1 text-slate-400 hover:text-rose-500"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Mathematical Content & LaTeX preview */}
                        {(eq.latex_content || eq.question_type === 'mathematical') && (
                          <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                            <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500">
                              Mathematical Expression (LaTeX):
                            </label>
                            <input
                              type="text"
                              value={eq.latex_content || ''}
                              onChange={(e) => handleUpdateExtractedQuestion(idx, 'latex_content', e.target.value)}
                              placeholder="e.g. \begin{pmatrix} a & b \\ c & d \end{pmatrix}"
                              className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-xs"
                            />
                            {eq.latex_content && (
                              <div className="p-2 bg-slate-50 dark:bg-slate-900 rounded-lg text-center border border-slate-200 dark:border-slate-700 overflow-x-auto">
                                <span className="text-[10px] text-slate-400 block mb-0.5">Live Math Preview:</span>
                                <MathRenderer latex={eq.latex_content} displayMode={false} />
                              </div>
                            )}
                          </div>
                        )}

                        {/* Associated Extracted Diagrams & Images with Color-Blind & Blind/Low-Vision Descriptions */}
                        {((eq.images && eq.images.length > 0) || eq.image_url) && (() => {
                          const primaryImg = eq.images?.[0] || {};
                          const colorSummary = primaryImg.color_summary || '';
                          const colorDetails: Array<{ color: string; percentage: number; hex: string }> = primaryImg.color_details || [];
                          const ocrLabels = primaryImg.ocr_text || '';
                          const altValue = eq.image_alt_text ?? primaryImg.alt_text ?? '';
                          const diagValue = eq.diagram_description ?? primaryImg.diagram_description ?? '';

                          return (
                            <div className="p-4 bg-white dark:bg-slate-800/80 rounded-xl border-2 border-indigo-200 dark:border-indigo-900 space-y-3">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                                  <ImageIcon className="w-3.5 h-3.5" />
                                  <span>Extracted Image Description &amp; Color Verification (Blind, Low-Vision &amp; Color-Blind Access)</span>
                                </span>
                                <div className="flex items-center gap-2">
                                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                    isVerified
                                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                                      : 'bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-300'
                                  }`}>
                                    {isVerified ? 'Description Verified' : 'Draft — Verify / Edit'}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleRegenerateImageDescription(idx)}
                                    disabled={regeneratingImgIdx === idx}
                                    className="px-2.5 py-1 bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 rounded-lg text-[10px] font-bold flex items-center gap-1 disabled:opacity-50"
                                    title="Re-analyze image colors, OCR labels, and description"
                                  >
                                    <RefreshCw className={`w-3 h-3 ${regeneratingImgIdx === idx ? 'animate-spin' : ''}`} />
                                    <span>{regeneratingImgIdx === idx ? 'Analyzing...' : 'Regenerate Description'}</span>
                                  </button>
                                </div>
                              </div>

                              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-start">
                                {/* Thumbnail preview + Detected Color Chips */}
                                <div className="bg-slate-100 dark:bg-slate-900 p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 flex flex-col items-center space-y-2">
                                  <img
                                    src={eq.image_url || primaryImg.image_url}
                                    alt={altValue || 'Extracted diagram'}
                                    className="max-h-40 object-contain rounded-lg shadow-sm"
                                  />
                                  <span className="text-[10px] font-bold text-slate-500 uppercase">
                                    {primaryImg.image_type || 'Diagram'} (Page {eq.page_number || 1})
                                  </span>
                                  {ocrLabels && (
                                    <div className="w-full p-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] text-slate-600 dark:text-slate-300">
                                      <strong className="block text-[9px] uppercase text-slate-400">Image Labels (OCR):</strong>
                                      <span className="line-clamp-3">{ocrLabels}</span>
                                    </div>
                                  )}
                                </div>

                                {/* Color Info + Editable Alt-text and Visual Description */}
                                <div className="md:col-span-2 space-y-2.5">
                                  {/* Detected Colors Box for Color-Blind Verification */}
                                  <div className="p-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 space-y-1.5">
                                    <div className="flex flex-wrap items-center justify-between gap-1">
                                      <span className="text-[10px] font-extrabold uppercase tracking-wider text-amber-900 dark:text-amber-200">
                                        Detected Image Colors (Color-Blind Recognition)
                                      </span>
                                      {colorSummary && !altValue.toLowerCase().includes(colorSummary.toLowerCase()) && (
                                        <button
                                          type="button"
                                          onClick={() => handleAppendColorInfoToAlt(idx)}
                                          className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 underline hover:no-underline"
                                        >
                                          + Include colors in description
                                        </button>
                                      )}
                                    </div>
                                    {colorDetails.length > 0 ? (
                                      <div className="flex flex-wrap gap-1.5">
                                        {colorDetails.map((c, cIdx) => (
                                          <span
                                            key={cIdx}
                                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-800 dark:text-slate-200"
                                          >
                                            <span
                                              className="w-3 h-3 rounded-full border border-slate-400 shrink-0"
                                              style={{ backgroundColor: c.hex }}
                                              aria-hidden="true"
                                            />
                                            <span>{c.color} ({Math.round(c.percentage)}%)</span>
                                          </span>
                                        ))}
                                      </div>
                                    ) : (
                                      <p className="text-[11px] text-amber-900 dark:text-amber-200">
                                        {colorSummary || 'Click "Regenerate Description" or specify colors manually in the fields below.'}
                                      </p>
                                    )}
                                    {colorSummary && (
                                      <p className="text-[11px] text-amber-950 dark:text-amber-100 font-medium">
                                        {colorSummary}
                                      </p>
                                    )}
                                  </div>

                                  <div>
                                    <label
                                      htmlFor={`extracted-alt-${idx}`}
                                      className="block text-[10px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400 mb-0.5"
                                    >
                                      Image Description for Blind &amp; Low-Vision Students (Includes Colors):
                                    </label>
                                    <textarea
                                      id={`extracted-alt-${idx}`}
                                      rows={2}
                                      value={altValue}
                                      onChange={(e) => handleUpdateExtractedQuestion(idx, 'image_alt_text', e.target.value)}
                                      placeholder="Describe what the image shows, visible labels, and all colors used..."
                                      className="w-full px-3 py-1.5 rounded-lg border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                                    />
                                  </div>

                                  <div>
                                    <label
                                      htmlFor={`extracted-diag-desc-${idx}`}
                                      className="block text-[10px] font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300 mb-0.5"
                                    >
                                      Detailed Visual &amp; Color-Mapping Breakdown (Verify or Edit Errors):
                                    </label>
                                    <textarea
                                      id={`extracted-diag-desc-${idx}`}
                                      rows={3}
                                      value={diagValue}
                                      onChange={(e) => handleUpdateExtractedQuestion(idx, 'diagram_description', e.target.value)}
                                      placeholder="Step-by-step layout, labels, axis values, and color-to-element mapping for color-blind students..."
                                      className="w-full px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-slate-100"
                                    />
                                  </div>
                                </div>
                              </div>
                            </div>
                          );
                        })()}

                        {/* Associated Tabular Matrix / Dataset Table */}
                        {(eq.table_data || (eq.tables && eq.tables.length > 0)) && (() => {
                          const tableObj = eq.table_data || eq.tables[0];
                          return (
                            <div className="p-3 bg-white dark:bg-slate-800/80 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
                              <div className="flex items-center justify-between">
                                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                  Extracted Table Structure {tableObj.table_type === 'dataset' ? '(Attribute / Decision Table)' : ''}
                                </span>
                                <span className="text-[10px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 rounded">
                                  WCAG Tabular Layout
                                </span>
                              </div>
                              <div className="overflow-x-auto">
                                <table className="w-full text-xs text-left border-collapse border border-slate-200 dark:border-slate-700">
                                  {tableObj.headers && (
                                    <thead className="bg-slate-100 dark:bg-slate-900">
                                      <tr>
                                        {tableObj.headers.map((h: string, hIdx: number) => (
                                          <th key={hIdx} className="p-2 border border-slate-200 dark:border-slate-700 font-bold">
                                            {h}
                                          </th>
                                        ))}
                                      </tr>
                                    </thead>
                                  )}
                                  <tbody>
                                    {tableObj.rows?.map((row: string[], rIdx: number) => (
                                      <tr key={rIdx} className="border-b border-slate-200 dark:border-slate-700">
                                        {row.map((cell: string, cIdx: number) => (
                                          <td key={cIdx} className="p-2 border border-slate-200 dark:border-slate-700">
                                            {cell}
                                          </td>
                                        ))}
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          );
                        })()}

                        {/* Pre-audit warnings */}
                        {eq.accessibility_warnings && eq.accessibility_warnings.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {eq.accessibility_warnings.map((w: string, wIdx: number) => (
                              <span key={wIdx} className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 flex items-center gap-1">
                                <AlertCircle className="w-3 h-3 text-amber-600" />
                                {w}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Original PDF Page Preview Modal */}
      {previewModal && (
        <div
          ref={previewDialogRef}
          tabIndex={-1}
          role="dialog"
          aria-modal="true"
          aria-labelledby="pdf-preview-modal-title"
          className="fixed inset-0 z-50 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-white dark:bg-slate-900 rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col shadow-2xl border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-700 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-5 h-5 text-indigo-700 dark:text-indigo-400" />
                <h3 id="pdf-preview-modal-title" className="text-sm font-bold text-slate-900 dark:text-white">
                  Original Document Preview &mdash; Page {previewModal.pageNum}
                </h3>
              </div>
              <button
                ref={previewCloseBtnRef}
                type="button"
                aria-label="Close document preview modal"
                onClick={closePreviewModal}
                className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-white rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-auto p-4 bg-slate-100 dark:bg-slate-950 flex items-center justify-center">
              <img
                src={previewModal.url}
                alt={`Page ${previewModal.pageNum} preview`}
                className="max-w-full h-auto rounded-xl shadow-lg border border-slate-300 dark:border-slate-800"
              />
            </div>
            <div className="p-3 border-t border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 flex justify-end">
              <button
                onClick={() => setPreviewModal(null)}
                className="px-4 py-2 bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-200 text-xs font-bold rounded-xl"
              >
                Close Preview
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Question Authoring Section */}
      {examId && examId !== 'new' && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 md:p-8 border border-slate-200 dark:border-slate-800 shadow-soft space-y-6">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <Plus className="w-5 h-5 text-indigo-700 dark:text-indigo-400" />
            <span>Add Question</span>
          </h2>

          <form onSubmit={handleAddQuestion} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Question Text / Problem Statement
                </label>
                <textarea
                  rows={3}
                  value={qText}
                  onChange={(e) => setQText(e.target.value)}
                  required
                  placeholder="State the academic question clearly..."
                  className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm focus:ring-4 focus:ring-indigo-400 focus:outline-none"
                />
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Question Type
                  </label>
                  <select
                    value={qType}
                    onChange={(e) => setQType(e.target.value as QuestionType)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-semibold focus:ring-4 focus:ring-indigo-400 focus:outline-none"
                  >
                    <option value="mcq">Multiple Choice (MCQ)</option>
                    <option value="descriptive">Descriptive / Essay</option>
                    <option value="mathematical">Mathematical / LaTeX</option>
                    <option value="programming">Programming / Coding</option>
                    <option value="image">Image / Micrograph</option>
                    <option value="diagram">Diagram / Schematic</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                    Marks
                  </label>
                  <input
                    type="number"
                    step="0.5"
                    value={qMarks}
                    onChange={(e) => setQMarks(parseFloat(e.target.value) || 1)}
                    className="w-full px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm font-semibold focus:ring-4 focus:ring-indigo-400 focus:outline-none"
                  />
                </div>
              </div>
            </div>

            {/* LaTeX Equation Editor with Live Preview */}
            <div className="p-4 bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3">
              <label className="block text-xs font-bold uppercase tracking-wider text-slate-500">
                Mathematical Expression (LaTeX)
              </label>
              <input
                type="text"
                value={qLatex}
                onChange={(e) => setQLatex(e.target.value)}
                placeholder="e.g. \frac{-b \pm \sqrt{b^2 - 4ac}}{2a} or T(n) = 2T(n/2) + O(n)"
                className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 font-mono text-sm focus:ring-4 focus:ring-indigo-400 focus:outline-none"
              />
              {qLatex && (
                <div className="p-3 bg-white dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700 text-center">
                  <span className="text-xs font-bold text-slate-400 block mb-1">Live LaTeX Render Preview:</span>
                  <MathRenderer latex={qLatex} displayMode={true} />
                </div>
              )}
            </div>

            {/* Image & Alt Text */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Image URL (Optional)
                </label>
                <input
                  type="text"
                  value={qImageUrl}
                  onChange={(e) => setQImageUrl(e.target.value)}
                  placeholder="https://example.com/figure1.png"
                  className="w-full px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-400 mb-1">
                  Image Alternative Text (Required for WCAG 1.1.1)
                </label>
                <input
                  type="text"
                  value={qImageAlt}
                  onChange={(e) => setQImageAlt(e.target.value)}
                  placeholder="Describe diagram or figure content for blind students"
                  className="w-full px-4 py-2.5 rounded-xl border border-indigo-300 dark:border-indigo-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
            </div>

            {/* MCQ Options Editor */}
            {qType === 'mcq' && (
              <div className="space-y-3 pt-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
                    Multiple Choice Answer Options
                  </span>
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="text-xs font-bold text-indigo-700 dark:text-indigo-400 hover:underline flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Option
                  </button>
                </div>

                <div className="space-y-2">
                  {qOptions.map((opt, oIdx) => (
                    <div key={oIdx} className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => {
                          setQOptions(
                            qOptions.map((o, i) => ({ ...o, is_correct: i === oIdx }))
                          );
                        }}
                        className={`w-8 h-8 rounded-lg font-bold text-xs flex items-center justify-center border-2 ${
                          opt.is_correct
                            ? 'bg-emerald-500 text-white border-emerald-500'
                            : 'border-slate-300 text-slate-500 hover:border-slate-400'
                        }`}
                        title="Mark as correct answer"
                      >
                        {opt.option_label}
                      </button>
                      <input
                        type="text"
                        value={opt.option_text}
                        onChange={(e) => {
                          const updated = [...qOptions];
                          updated[oIdx].option_text = e.target.value;
                          setQOptions(updated);
                        }}
                        placeholder={`Option ${opt.option_label} text`}
                        className="flex-1 px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 text-sm"
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2">
              <button
                type="submit"
                className="px-6 py-2.5 bg-indigo-700 hover:bg-indigo-800 text-white font-bold text-sm rounded-xl shadow-md transition-all flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                <span>Save Question to Paper</span>
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Existing Questions List */}
      {questions.length > 0 && (
        <section className="bg-white dark:bg-slate-900 rounded-2xl p-6 md:p-8 border border-slate-200 dark:border-slate-800 shadow-soft space-y-4">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Questions in Examination ({questions.length})
          </h2>

          <div className="divide-y divide-slate-100 dark:divide-slate-700">
            {questions.map((q, idx) => (
              <div key={q.id} className="py-4 flex items-start justify-between gap-4">
                <div className="space-y-1.5 flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-black text-xs text-indigo-700 dark:text-indigo-400">Q{idx + 1}.</span>
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
                      [{q.question_type}] &bull; {q.marks} Marks
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                    {q.question_text}
                  </p>
                  {q.latex_content && (
                    <div className="py-1">
                      <MathRenderer latex={q.latex_content} displayMode={false} />
                    </div>
                  )}
                  {q.image_url && (
                    <div className="pt-2">
                      <img
                        src={q.image_url}
                        alt={q.image_alt_text || 'Question graphic'}
                        className="max-h-40 rounded-lg border border-slate-200 dark:border-slate-700"
                      />
                      {q.image_alt_text && (
                        <span className="text-[11px] text-slate-500 block mt-0.5">
                          Alt: {q.image_alt_text}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <button
                  onClick={() => handleDeleteQuestion(q.id)}
                  className="p-2 text-rose-500 hover:text-rose-700 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  title="Delete Question"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
