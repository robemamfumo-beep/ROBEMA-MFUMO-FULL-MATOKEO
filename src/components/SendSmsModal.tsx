import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertTriangle,
  CheckCircle2,
  Loader2,
  MessageSquareText,
  Phone,
  Search,
  Send,
  X,
  XCircle,
} from 'lucide-react';
import {
  ComputedStudentResult,
  NextSmsStatus,
  SchoolState,
  SmsSendItemResult,
  SmsSendPayloadItem,
  SmsSendResponse,
  SubjectItem,
} from '../types/school';
import { Lang, TRANSLATIONS } from '../i18n/translations';
import { makeExamKey } from '../utils/grading';
import { buildVerifyReportUrl } from '../utils/qr';
import {
  buildStudentResultSmsMessage,
  countSmsSegments,
  normalizeNextSmsPhoneClient,
} from '../utils/sms';

interface SendSmsModalProps {
  open: boolean;
  lang: Lang;
  schoolName: string;
  state: SchoolState;
  rows: ComputedStudentResult[];
  subjects: SubjectItem[];
  initialSelectedIds?: number[];
  smsStatus: NextSmsStatus;
  verifyCodes?: Record<number, string>;
  onSendSms: (messages: SmsSendPayloadItem[]) => Promise<SmsSendResponse>;
  onClose: () => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type PhoneFilterMode = 'all' | 'with_phone' | 'missing_phone';

export const SendSmsModal: React.FC<SendSmsModalProps> = ({
  open,
  lang,
  schoolName,
  state,
  rows,
  subjects,
  initialSelectedIds,
  smsStatus,
  verifyCodes,
  onSendSms,
  onClose,
  onNotify,
}) => {
  const t = TRANSLATIONS[lang];
  const examKey = useMemo(
    () => makeExamKey(state.set.mwaka, state.ui.e, state.ui.k, state.ui.c),
    [state.set.mwaka, state.ui.e, state.ui.k, state.ui.c]
  );

  const [phoneEdits, setPhoneEdits] = useState<Record<number, string>>({});
  const [selectedIds, setSelectedIds] = useState<Record<number, boolean>>({});
  const [includeSubjects, setIncludeSubjects] = useState(true);
  const [includeParentLink, setIncludeParentLink] = useState(false);
  const [extraNote, setExtraNote] = useState('');
  const [search, setSearch] = useState('');
  const [filterMode, setFilterMode] = useState<PhoneFilterMode>('all');
  const [sending, setSending] = useState(false);
  const [gatewayError, setGatewayError] = useState<string | null>(null);
  const [resultMap, setResultMap] = useState<Record<number, SmsSendItemResult>>({});
  const [previewStudentId, setPreviewStudentId] = useState<number | null>(null);

  const totalCandidates = useMemo(
    () => rows.filter((r) => r.n > 0).length || rows.length,
    [rows]
  );

  useEffect(() => {
    if (!open) return;
    const remarksMap = state.remarks?.[examKey] || {};
    const nextPhones: Record<number, string> = {};
    const nextSelected: Record<number, boolean> = {};
    const presetSet = initialSelectedIds ? new Set(initialSelectedIds) : null;

    for (const row of rows) {
      const initialPhone = String(
        remarksMap[row.s.id]?.parentPhone || row.s.phone || ''
      ).trim();
      nextPhones[row.s.id] = initialPhone;
      const valid = Boolean(normalizeNextSmsPhoneClient(initialPhone));
      if (presetSet) {
        nextSelected[row.s.id] = presetSet.has(row.s.id);
      } else {
        nextSelected[row.s.id] = valid && row.n > 0;
      }
    }

    setPhoneEdits(nextPhones);
    setSelectedIds(nextSelected);
    setGatewayError(null);
    setResultMap({});
    setSearch('');
    setFilterMode('all');
    setPreviewStudentId(
      initialSelectedIds && initialSelectedIds.length > 0
        ? initialSelectedIds[0]
        : rows[0]?.s.id ?? null
    );
  }, [open, rows, state.remarks, examKey, initialSelectedIds]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (evt: KeyboardEvent) => {
      if (evt.key === 'Escape' && !sending) {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [open, sending, onClose]);

  const enrichedRows = useMemo(() => {
    return rows.map((row) => {
      const rawPhone = phoneEdits[row.s.id] ?? '';
      const normalizedPhone = normalizeNextSmsPhoneClient(rawPhone);
      return {
        row,
        rawPhone,
        normalizedPhone,
        hasValidPhone: Boolean(normalizedPhone),
      };
    });
  }, [rows, phoneEdits]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return enrichedRows.filter((item) => {
      if (
        q &&
        !item.row.s.n.toLowerCase().includes(q) &&
        !(item.row.s.regNo && item.row.s.regNo.toLowerCase().includes(q)) &&
        !item.rawPhone.toLowerCase().includes(q)
      ) {
        return false;
      }
      if (filterMode === 'with_phone' && !item.hasValidPhone) return false;
      if (filterMode === 'missing_phone' && item.hasValidPhone) return false;
      return true;
    });
  }, [enrichedRows, search, filterMode]);

  const counts = useMemo(() => {
    let withPhone = 0;
    let missingPhone = 0;
    let readySelected = 0;
    for (const item of enrichedRows) {
      if (item.hasValidPhone) withPhone += 1;
      else missingPhone += 1;
      if (selectedIds[item.row.s.id] && item.hasValidPhone) {
        readySelected += 1;
      }
    }
    return { total: enrichedRows.length, withPhone, missingPhone, readySelected };
  }, [enrichedRows, selectedIds]);

  const previewTarget = useMemo(() => {
    if (previewStudentId != null) {
      const exact = enrichedRows.find((r) => r.row.s.id === previewStudentId);
      if (exact) return exact;
    }
    return (
      enrichedRows.find((r) => selectedIds[r.row.s.id]) ||
      enrichedRows[0] ||
      null
    );
  }, [enrichedRows, previewStudentId, selectedIds]);

  const previewMessage = useMemo(() => {
    if (!previewTarget) return '';
    const vCode = includeParentLink ? verifyCodes?.[previewTarget.row.s.id] : undefined;
    const parentLink = vCode ? buildVerifyReportUrl(vCode) : undefined;
    return buildStudentResultSmsMessage({
      lang,
      schoolName,
      className: state.ui.c,
      examType: state.ui.e,
      periodLabel: state.ui.k,
      year: state.set.mwaka,
      totalStudents: totalCandidates,
      row: previewTarget.row,
      subjects,
      thresholds: state.set.thresholds,
      gradeSystem: state.set.gradeSystem || 'A-E',
      includeSubjects,
      extraNote,
      parentLink,
    });
  }, [
    previewTarget,
    lang,
    schoolName,
    state.ui.c,
    state.ui.e,
    state.ui.k,
    state.set.mwaka,
    state.set.thresholds,
    state.set.gradeSystem,
    totalCandidates,
    subjects,
    includeSubjects,
    includeParentLink,
    verifyCodes,
    extraNote,
  ]);

  const previewSegments = useMemo(
    () => countSmsSegments(previewMessage),
    [previewMessage]
  );

  if (!open || typeof document === 'undefined') return null;

  const handlePhoneChange = (studentId: number, value: string) => {
    setPhoneEdits((prev) => ({ ...prev, [studentId]: value }));
    const valid = Boolean(normalizeNextSmsPhoneClient(value));
    if (valid) {
      setSelectedIds((prev) => ({ ...prev, [studentId]: true }));
    }
  };

  const handleSelectAllValid = () => {
    const next: Record<number, boolean> = {};
    for (const item of enrichedRows) {
      next[item.row.s.id] = item.hasValidPhone;
    }
    setSelectedIds(next);
  };

  const handleClearSelection = () => {
    setSelectedIds({});
  };

  const handleDispatch = async () => {
    const payload: SmsSendPayloadItem[] = [];
    for (const item of enrichedRows) {
      if (!selectedIds[item.row.s.id]) continue;
      if (!item.normalizedPhone) continue;
      const vCode = includeParentLink ? verifyCodes?.[item.row.s.id] : undefined;
      const parentLink = vCode ? buildVerifyReportUrl(vCode) : undefined;
      const text = buildStudentResultSmsMessage({
        lang,
        schoolName,
        className: state.ui.c,
        examType: state.ui.e,
        periodLabel: state.ui.k,
        year: state.set.mwaka,
        totalStudents: totalCandidates,
        row: item.row,
        subjects,
        thresholds: state.set.thresholds,
        gradeSystem: state.set.gradeSystem || 'A-E',
        includeSubjects,
        extraNote,
        parentLink,
      });
      payload.push({
        studentId: item.row.s.id,
        to: item.normalizedPhone,
        text,
      });
    }

    if (payload.length === 0) {
      onNotify(t.sms.noRecipientError, 'error');
      return;
    }

    setSending(true);
    setGatewayError(null);
    try {
      const response = await onSendSms(payload);
      const nextMap: Record<number, SmsSendItemResult> = {};
      for (const item of response.results || []) {
        nextMap[item.studentId] = item;
      }
      setResultMap(nextMap);
      if (response.gatewayError) {
        setGatewayError(response.gatewayError);
      }

      if (response.sentCount > 0 && response.failedCount === 0) {
        onNotify(
          `${t.sms.sentSummary}: ${response.sentCount}/${payload.length} SMS`,
          'success'
        );
      } else if (response.sentCount > 0) {
        onNotify(
          `${t.sms.sentSummary}: ${response.sentCount}, ${t.sms.failedSummary}: ${response.failedCount}`,
          'error'
        );
      } else {
        const firstDetail = response.gatewayError || response.results?.[0]?.detail;
        onNotify(
          firstDetail || `${t.sms.failedSummary}: ${response.failedCount}`,
          'error'
        );
      }
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : lang === 'sw'
            ? 'Imeshindikana kutuma SMS kupitia NextSMS.'
            : 'Failed to send SMS via NextSMS.';
      setGatewayError(message);
      onNotify(message, 'error');
    } finally {
      setSending(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/65 backdrop-blur-[2px] p-3 sm:p-5 no-print"
      role="dialog"
      aria-modal="true"
      aria-labelledby="nextsms-modal-title"
      onClick={() => {
        if (!sending) onClose();
      }}
    >
      <div
        className="w-full max-w-4xl max-h-[92vh] flex flex-col rounded-2xl border border-slate-200 dark:border-emerald-500/35 bg-white dark:bg-[#0B1715] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200 dark:border-emerald-900/60 bg-slate-50/80 dark:bg-[#071F1A]">
          <div className="flex items-start gap-3 min-w-0">
            <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-[#026C52] to-[#0B8A6A] text-white flex items-center justify-center shrink-0 shadow-sm">
              <MessageSquareText className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="nextsms-modal-title"
                className="text-base sm:text-lg font-extrabold text-slate-900 dark:text-white truncate"
              >
                {t.sms.modalTitle}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">
                {t.sms.modalSub}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={sending}
            aria-label={t.common.cancel}
            className="h-9 w-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#102420] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#16312C] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          {/* Gateway Status Banner */}
          <div
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              smsStatus.configured
                ? 'border-emerald-300 dark:border-emerald-500/40 bg-emerald-50 dark:bg-emerald-950/35 text-emerald-900 dark:text-emerald-200'
                : 'border-amber-300 dark:border-amber-500/45 bg-amber-50 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200'
            }`}
          >
            <div className="flex items-center gap-2 min-w-0">
              {smsStatus.configured ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
              )}
              <span className="font-semibold">
                {smsStatus.configured ? t.sms.gatewayReady : t.sms.gatewayNotConfigured}
              </span>
            </div>
            <div className="font-mono text-[11px] font-bold px-2.5 py-1 rounded-lg bg-white/80 dark:bg-black/25 border border-current/15">
              {t.sms.senderLabel}: {smsStatus.senderId || 'NEXTSMS'}
            </div>
          </div>

          {/* Options Row: Format & Extra Note */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 dark:border-slate-700/70 bg-slate-50/70 dark:bg-[#0E201D] p-3 space-y-2">
              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
                <input
                  type="radio"
                  name="sms-format"
                  checked={includeSubjects}
                  onChange={() => setIncludeSubjects(true)}
                  className="accent-[#026C52] h-4 w-4"
                />
                <span>{t.sms.includeSubjectsLabel}</span>
              </label>
              <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 dark:text-slate-100 cursor-pointer">
                <input
                  type="radio"
                  name="sms-format"
                  checked={!includeSubjects}
                  onChange={() => setIncludeSubjects(false)}
                  className="accent-[#026C52] h-4 w-4"
                />
                <span>{t.sms.summaryOnlyLabel}</span>
              </label>
              {verifyCodes && Object.keys(verifyCodes).length > 0 && (
                <label className="flex items-center gap-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 cursor-pointer pt-1 border-t border-slate-200/80 dark:border-slate-700/70">
                  <input
                    type="checkbox"
                    checked={includeParentLink}
                    onChange={(e) => setIncludeParentLink(e.target.checked)}
                    className="accent-[#026C52] h-4 w-4 rounded"
                  />
                  <span>
                    {lang === 'sw'
                      ? 'Weka kiungo cha ripoti halisi kwa Mzazi'
                      : 'Include parent report verification link'}
                  </span>
                </label>
              )}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-700/70 bg-slate-50/70 dark:bg-[#0E201D] p-3 flex flex-col justify-center">
              <label className="text-[11px] font-bold text-slate-700 dark:text-slate-200 mb-1">
                {t.sms.extraNoteLabel}
              </label>
              <input
                type="text"
                value={extraNote}
                maxLength={120}
                onChange={(e) => setExtraNote(e.target.value)}
                placeholder={t.sms.extraNotePlaceholder}
                className="h-9 w-full rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-[#071513] px-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#026C52] focus:outline-none"
              />
            </div>
          </div>

          {/* Live SMS Sample Preview */}
          {previewTarget && (
            <div className="rounded-xl border border-teal-200 dark:border-teal-500/35 bg-teal-50/60 dark:bg-[#07201C] p-3 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-bold text-teal-900 dark:text-teal-200">
                <span>
                  {t.sms.previewTitle} — {previewTarget.row.s.n}
                </span>
                <span className="font-mono tabular-nums">
                  {previewSegments.chars} {t.sms.charsLabel} · {previewSegments.parts}{' '}
                  {t.sms.partsLabel}
                </span>
              </div>
              <p className="text-xs leading-relaxed font-mono text-slate-800 dark:text-slate-100 bg-white/85 dark:bg-[#041210] rounded-lg border border-teal-200/70 dark:border-teal-700/40 p-2.5 break-words">
                {previewMessage}
              </p>
            </div>
          )}

          {/* Filter & Selection Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: `${t.sms.filterAll} (${counts.total})` },
                  { id: 'with_phone', label: `${t.sms.filterWithPhone} (${counts.withPhone})` },
                  {
                    id: 'missing_phone',
                    label: `${t.sms.filterMissingPhone} (${counts.missingPhone})`,
                  },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterMode(tab.id)}
                  className={`h-8 rounded-lg px-2.5 text-xs font-bold border transition-colors cursor-pointer ${
                    filterMode === tab.id
                      ? 'border-[#026C52] bg-[#026C52] text-white'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-[#102420] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#17322D]'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t.markEntry.searchPlaceholder}
                  className="h-8 w-44 sm:w-52 pl-8 pr-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#071513] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:border-[#026C52] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={handleSelectAllValid}
                className="h-8 rounded-lg border border-emerald-500/50 bg-emerald-500/10 hover:bg-emerald-500/20 px-2.5 text-xs font-bold text-[#025C47] dark:text-emerald-300 cursor-pointer"
              >
                {t.sms.selectAllValid}
              </button>
              <button
                type="button"
                onClick={handleClearSelection}
                className="h-8 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#102420] hover:bg-slate-50 dark:hover:bg-[#17322D] px-2.5 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                {t.sms.clearSelection}
              </button>
            </div>
          </div>

          {/* Gateway Error Diagnostic Banner */}
          {gatewayError && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-300 dark:border-red-500/45 bg-red-50 dark:bg-red-950/35 px-3.5 py-2.5 text-xs text-red-900 dark:text-red-200">
              <XCircle className="h-4 w-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
              <div className="leading-relaxed font-medium">{gatewayError}</div>
            </div>
          )}

          {/* Recipients Table */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-700/70 overflow-hidden">
            <div className="max-h-[300px] overflow-y-auto">
              <table className="w-full text-xs border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-100 dark:bg-[#0B231E] text-slate-700 dark:text-emerald-100 border-b border-slate-200 dark:border-emerald-900/60">
                  <tr>
                    <th className="w-10 px-3 py-2.5 text-center">#</th>
                    <th className="px-3 py-2.5 text-left">{t.students.fullName}</th>
                    <th className="px-2.5 py-2.5 text-center whitespace-nowrap">
                      {lang === 'sw' ? 'Wastani / Dar.' : 'Avg / Grade'}
                    </th>
                    <th className="px-3 py-2.5 text-left min-w-[175px]">
                      {t.adminHub.phoneLabel}
                    </th>
                    <th className="px-3 py-2.5 text-left min-w-[120px]">
                      {lang === 'sw' ? 'Hali' : 'Status'}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-[#081311]">
                  {filteredRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="px-4 py-8 text-center text-slate-500 dark:text-slate-400"
                      >
                        {t.results.emptyMsg}
                      </td>
                    </tr>
                  ) : (
                    filteredRows.map((item) => {
                      const sid = item.row.s.id;
                      const isChecked = Boolean(selectedIds[sid]);
                      const itemResult = resultMap[sid];
                      return (
                        <tr
                          key={sid}
                          onClick={() => setPreviewStudentId(sid)}
                          className={`transition-colors cursor-pointer ${
                            previewTarget?.row.s.id === sid
                              ? 'bg-emerald-50/60 dark:bg-emerald-950/25'
                              : 'hover:bg-slate-50 dark:hover:bg-[#0D1E1B]'
                          }`}
                        >
                          <td
                            className="px-3 py-2 text-center"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={!item.hasValidPhone || sending}
                              onChange={(e) =>
                                setSelectedIds((prev) => ({
                                  ...prev,
                                  [sid]: e.target.checked,
                                }))
                              }
                              className="h-4 w-4 accent-[#026C52] cursor-pointer disabled:opacity-40"
                            />
                          </td>
                          <td className="px-3 py-2">
                            <div className="font-bold text-slate-900 dark:text-white">
                              {item.row.s.n}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                              {item.row.s.regNo || `ID-${sid}`}
                              {item.row.n === 0 && (
                                <span className="ml-2 text-amber-600 dark:text-amber-400 font-sans font-semibold">
                                  · {t.sms.noMarksBadge}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="px-2.5 py-2 text-center font-mono tabular-nums">
                            {item.row.n > 0 ? (
                              <span className="font-bold text-slate-800 dark:text-slate-100">
                                {item.row.a?.toFixed(1) ?? '—'} ({item.row.g || '—'})
                              </span>
                            ) : (
                              <span className="text-slate-400">ABS</span>
                            )}
                          </td>
                          <td
                            className="px-3 py-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="relative">
                              <Phone className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="tel"
                                value={item.rawPhone}
                                disabled={sending}
                                onChange={(e) => handlePhoneChange(sid, e.target.value)}
                                placeholder={t.sms.phonePlaceholder}
                                className={`h-8 w-full pl-8 pr-2.5 rounded-lg border font-mono text-xs bg-white dark:bg-[#05100E] text-slate-900 dark:text-white focus:outline-none ${
                                  item.rawPhone.trim() && !item.hasValidPhone
                                    ? 'border-red-400 dark:border-red-500/70'
                                    : item.hasValidPhone
                                      ? 'border-emerald-400/70 dark:border-emerald-500/50'
                                      : 'border-slate-300 dark:border-slate-700'
                                }`}
                              />
                            </div>
                          </td>
                          <td className="px-3 py-2">
                            {itemResult ? (
                              itemResult.status === 'sent' ? (
                                <span className="inline-flex items-center gap-1 font-bold text-emerald-700 dark:text-emerald-300">
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                  <span>{t.sms.statusSent}</span>
                                </span>
                              ) : (
                                <span
                                  className="inline-flex items-center gap-1 font-bold text-red-600 dark:text-red-400"
                                  title={itemResult.detail}
                                >
                                  <XCircle className="h-3.5 w-3.5 shrink-0" />
                                  <span className="truncate max-w-[140px]">
                                    {itemResult.detail || t.sms.statusFailed}
                                  </span>
                                </span>
                              )
                            ) : item.hasValidPhone ? (
                              <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-300">
                                +{item.normalizedPhone}
                              </span>
                            ) : (
                              <span className="text-[11px] text-slate-400">—</span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-t border-slate-200 dark:border-emerald-900/60 bg-slate-50/80 dark:bg-[#071F1A]">
          <div className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {lang === 'sw'
              ? `Waliochaguliwa kutumiwa: ${counts.readySelected}`
              : `Selected ready to send: ${counts.readySelected}`}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={sending}
              className="h-9.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#102420] px-4 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#17322D] cursor-pointer disabled:opacity-40"
            >
              {t.common.cancel}
            </button>
            <button
              type="button"
              onClick={handleDispatch}
              disabled={sending || counts.readySelected === 0}
              className="h-9.5 inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#026C52] to-[#0E8F6E] hover:brightness-110 px-4 text-xs font-bold text-white shadow-sm disabled:opacity-45 transition-all cursor-pointer"
            >
              {sending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>{t.sms.sending}</span>
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  <span>
                    {t.sms.sendNow} ({counts.readySelected})
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
