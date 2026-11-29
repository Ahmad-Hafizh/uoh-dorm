"use client";

import React from "react";
import { fileDownloadUrl } from "@/components/FileUpload";
import type { SystemSettingData } from "@/components/StudentPrintDocument";

export interface PrintQuestion {
  id: string;
  label: string;
  type: string;
  options?: string[] | null;
}

export interface PrintFormResponse {
  id: string;
  user_id?: string;
  user_name: string;
  name_ar?: string | null;
  name_en?: string | null;
  university_id?: string | null;
  room_number?: string | null;
  phone?: string | null;
  submitted_at: string;
  updated_at: string | null;
  answers: Record<string, string | string[] | number | null | undefined>;
}

export interface PrintQuestionSummary {
  question: PrintQuestion;
  isChoice: boolean;
  totalAnswered?: number;
  totalPicks?: number;
  chartData?: { name: string; count: number; percent: number }[];
}

interface FormReportPrintDocumentProps {
  formTitle: string;
  formDescription?: string;
  maxResponses?: number | null;
  questions: PrintQuestion[];
  responses: PrintFormResponse[];
  nonRespondersCount: number;
  summaries: PrintQuestionSummary[];
  systemSettings: SystemSettingData;
  staffName?: string;
  lang: "ar" | "en";
  t: (key: string) => string;
}

const PRINT_COLORS = [
  "#2563EB",
  "#0284C7",
  "#0D9488",
  "#16A34A",
  "#D97706",
  "#7C3AED",
  "#DB2777",
  "#475569",
];

export function FormReportPrintDocument({
  formTitle,
  formDescription,
  maxResponses,
  questions,
  responses,
  nonRespondersCount,
  summaries,
  systemSettings,
  staffName,
  lang,
  t,
}: FormReportPrintDocumentProps) {
  const todayDisplay = new Date().toLocaleDateString(
    lang === "ar" ? "ar-SA" : "en-US",
    { year: "numeric", month: "short", day: "numeric" }
  );

  const arTitle =
    systemSettings.print_header_title_ar || "المملكة العربية السعودية";
  const arSubtitleLines = (
    systemSettings.print_header_subtitle_ar ||
    "وزارة التعليم\nجامعة حائل\nعمادة شؤون الطلاب · إدارة الإسكان الطلابي"
  )
    .split("\n")
    .filter(Boolean);

  const enTitle =
    systemSettings.print_header_title_en || "Kingdom of Saudi Arabia";
  const enSubtitleLines = (
    systemSettings.print_header_subtitle_en ||
    "Ministry of Education\nUniversity of Hail\nDeanship of Student Affairs · Housing Admin"
  )
    .split("\n")
    .filter(Boolean);

  const totalCols = 5 + questions.length;
  const tableTextClass =
    totalCols >= 10
      ? "text-[9px] leading-snug"
      : totalCols >= 7
      ? "text-[10px] leading-snug"
      : "text-[11px] leading-snug";

  const formatCellAnswer = (
    q: PrintQuestion,
    val: string | string[] | number | null | undefined
  ): string => {
    if (val == null || val === "") return "—";
    if (Array.isArray(val)) return val.length ? val.join(", ") : "—";
    if (q.type === "file" && typeof val === "string" && val.startsWith("file-")) {
      return lang === "ar" ? "[ملف مرفق]" : "[Attached File]";
    }
    return String(val);
  };

  return (
    <div
      dir={lang === "ar" ? "rtl" : "ltr"}
      className={`bg-white text-black w-full ${lang === "ar" ? "font-arabic" : ""}`}
    >
      {/* 1. Official University Letterhead */}
      <div className="border-b-2 border-slate-900 pb-3 mb-4">
        {systemSettings.print_layout_style === "custom_image" &&
        systemSettings.print_letterhead_url ? (
          <div className="text-center">
            <img
              src={fileDownloadUrl(systemSettings.print_letterhead_url)}
              alt="University Letterhead"
              className="w-full max-h-24 object-contain mx-auto"
            />
          </div>
        ) : (
          <div dir="rtl" className="flex items-center justify-between gap-4">
            {/* Arabic Header (Right) */}
            <div className="text-right space-y-0.5 max-w-[38%]">
              <div className="text-xs sm:text-sm font-bold font-arabic text-slate-950">
                {arTitle}
              </div>
              {arSubtitleLines.map((line, idx) => (
                <div
                  key={idx}
                  className="text-[11px] font-semibold font-arabic text-slate-800 leading-tight"
                >
                  {line}
                </div>
              ))}
            </div>

            {/* Center Logo */}
            <div className="text-center px-2 shrink-0">
              {systemSettings.print_logo_url ? (
                <img
                  src={fileDownloadUrl(systemSettings.print_logo_url)}
                  alt="University Logo"
                  className="w-14 h-14 object-contain mx-auto"
                />
              ) : (
                <div className="w-14 h-14 mx-auto rounded-full border-2 border-slate-800 flex items-center justify-center font-bold text-base text-slate-900">
                  UoH
                </div>
              )}
              <div className="text-[9px] font-bold uppercase tracking-wider text-slate-700 mt-1">
                University of Hail
              </div>
            </div>

            {/* English Header (Left) */}
            <div dir="ltr" className="text-left space-y-0.5 max-w-[38%]">
              <div className="text-xs sm:text-sm font-bold text-slate-950">
                {enTitle}
              </div>
              {enSubtitleLines.map((line, idx) => (
                <div
                  key={idx}
                  className="text-[11px] font-semibold text-slate-800 leading-tight"
                >
                  {line}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* 2. Form Title & Description */}
      <div className="text-center mb-4">
        <h2 className="text-lg font-extrabold text-slate-950 tracking-tight">
          {formTitle}
        </h2>
        {formDescription && (
          <p className="text-xs text-slate-600 font-medium mt-0.5 max-w-2xl mx-auto">
            {formDescription}
          </p>
        )}
      </div>

      {/* 3. Summary Metadata Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-[11px] text-slate-700 bg-slate-50 border border-slate-300 rounded px-3 py-2 mb-4">
        <div className="flex flex-wrap items-center gap-4">
          <div className="font-bold text-slate-900 tabular-nums">
            {t("total_responses_label")}:{" "}
            {maxResponses ? `${responses.length} / ${maxResponses}` : responses.length}
          </div>
          <div className="text-slate-700 tabular-nums">
            <span className="font-semibold">{t("total_not_responded_label")}:</span>{" "}
            {nonRespondersCount}
          </div>
        </div>
        <div className="text-slate-600">
          <span className="font-semibold">{t("printed_on")}:</span>{" "}
          <span className="tabular-nums">{todayDisplay}</span>
        </div>
      </div>

      {/* 4. Visual Summary Breakdown */}
      {summaries.length > 0 && responses.length > 0 && (
        <div className="mb-5 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 border-b border-slate-300 pb-1">
            {t("form_report_summary")}
          </h3>
          <div className="grid grid-cols-2 gap-3">
            {summaries.map((s, idx) => (
              <div
                key={s.question.id}
                className="border border-slate-300 rounded p-2.5 bg-white print-avoid-break"
              >
                <div className="text-[11px] font-bold text-slate-900 mb-2 leading-snug">
                  {idx + 1}. {s.question.label}
                </div>
                {s.isChoice && s.chartData ? (
                  <div className="space-y-1.5">
                    {s.chartData.map((item, i) => (
                      <div key={item.name} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-slate-800 font-medium truncate pe-2">
                            {item.name}
                          </span>
                          <span className="text-slate-600 tabular-nums shrink-0 font-semibold">
                            {item.count} ({item.percent}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden border border-slate-200">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${item.percent}%`,
                              backgroundColor:
                                PRINT_COLORS[i % PRINT_COLORS.length],
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-[10px] text-slate-600 tabular-nums">
                    {s.totalAnswered ?? 0} / {responses.length}{" "}
                    {t("responses_count")}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 5. Pagination-Safe Student Responses Table */}
      <div className="space-y-2">
        <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800 border-b border-slate-300 pb-1">
          {t("form_report_responses_table")} ({responses.length})
        </h3>

        <table
          className={`w-full border-collapse border border-slate-400 ${tableTextClass}`}
        >
          <thead className="bg-slate-100 text-slate-900">
            <tr>
              <th className="border border-slate-400 font-bold py-1.5 px-1.5 text-center w-7">
                #
              </th>
              <th className="border border-slate-400 font-bold py-1.5 px-2 text-start">
                {t("respondent")}
              </th>
              <th className="border border-slate-400 font-bold py-1.5 px-2 text-start whitespace-nowrap">
                {t("university_id")}
              </th>
              <th className="border border-slate-400 font-bold py-1.5 px-1.5 text-center whitespace-nowrap">
                {t("room")}
              </th>
              <th className="border border-slate-400 font-bold py-1.5 px-2 text-start whitespace-nowrap">
                {t("submitted_at")}
              </th>
              {questions.map((q) => (
                <th
                  key={q.id}
                  className="border border-slate-400 font-bold py-1.5 px-2 text-start"
                >
                  {q.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {responses.length === 0 ? (
              <tr>
                <td
                  colSpan={5 + questions.length}
                  className="border border-slate-300 py-8 text-center text-slate-500"
                >
                  {t("no_data")}
                </td>
              </tr>
            ) : (
              responses.map((r, idx) => {
                const displayName =
                  lang === "ar"
                    ? r.name_ar || r.user_name
                    : r.name_en || r.user_name;
                return (
                  <tr
                    key={r.id}
                    className="border-b border-slate-300 even:bg-slate-50/50 break-inside-avoid"
                  >
                    <td className="border border-slate-300 py-1.5 px-1.5 text-center font-mono tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="border border-slate-300 py-1.5 px-2 font-medium text-slate-900">
                      {displayName}
                    </td>
                    <td
                      dir="ltr"
                      className="border border-slate-300 py-1.5 px-2 font-mono tabular-nums text-slate-800"
                    >
                      {r.university_id || "—"}
                    </td>
                    <td className="border border-slate-300 py-1.5 px-1.5 text-center font-mono tabular-nums text-slate-800">
                      {r.room_number || "—"}
                    </td>
                    <td className="border border-slate-300 py-1.5 px-2 tabular-nums text-slate-700 whitespace-nowrap">
                      {new Date(r.updated_at || r.submitted_at).toLocaleDateString(
                        lang === "ar" ? "ar-SA" : "en-US",
                        { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }
                      )}
                    </td>
                    {questions.map((q) => (
                      <td
                        key={q.id}
                        className="border border-slate-300 py-1.5 px-2 text-slate-800 align-top"
                      >
                        {formatCellAnswer(q, r.answers?.[q.id])}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* 6. Official Footer Signature Block */}
      <div className="print-avoid-break mt-8 pt-4 border-t-2 border-slate-800">
        <div className="grid grid-cols-3 gap-6 text-center text-xs">
          {/* Prepared By */}
          <div className="space-y-10">
            <div className="font-semibold text-slate-900">
              {t("prepared_by")}
            </div>
            <div className="border-b border-slate-400 mx-4" />
            <div className="text-[11px] font-medium text-slate-700">
              {staffName || "................................."}
            </div>
          </div>

          {/* Housing Supervisor */}
          <div className="space-y-10">
            <div className="font-semibold text-slate-900">
              {t("housing_supervisor")}
            </div>
            <div className="border-b border-slate-400 mx-4" />
            <div className="text-[11px] font-medium text-slate-700">
              {systemSettings.print_signature_name ||
                "................................."}
            </div>
          </div>

          {/* Official Stamp */}
          <div className="space-y-2">
            <div className="font-semibold text-slate-900">
              {t("official_stamp")}
            </div>
            <div className="w-20 h-20 mx-auto rounded-full border-2 border-dashed border-slate-400 flex items-center justify-center text-[10px] text-slate-400">
              {t("official_stamp")}
            </div>
          </div>
        </div>

        {systemSettings.print_footer_text && (
          <div className="mt-6 pt-2 border-t border-slate-300 text-center text-[10px] text-slate-600 italic">
            {systemSettings.print_footer_text}
          </div>
        )}
      </div>
    </div>
  );
}

export default FormReportPrintDocument;
