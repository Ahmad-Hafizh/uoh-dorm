"use client";

import React from "react";
import type { Student, StudyProgram } from "@/screens/Students";
import { fileDownloadUrl } from "@/components/FileUpload";

export interface SystemSettingData {
  id?: string;
  is_ticket_window_open?: boolean;
  print_letterhead_url?: string | null;
  print_logo_url?: string | null;
  print_header_title_ar?: string | null;
  print_header_subtitle_ar?: string | null;
  print_header_title_en?: string | null;
  print_header_subtitle_en?: string | null;
  print_layout_style?: "standard" | "custom_image" | string;
  print_signature_name?: string | null;
  print_footer_text?: string | null;
  updated_at?: string;
}

export const DEFAULT_SYSTEM_SETTINGS: SystemSettingData = {
  is_ticket_window_open: false,
  print_letterhead_url: null,
  print_logo_url: null,
  print_header_title_ar: "المملكة العربية السعودية",
  print_header_subtitle_ar:
    "وزارة التعليم\nجامعة حائل\nعمادة شؤون الطلاب · إدارة الإسكان الطلابي",
  print_header_title_en: "Kingdom of Saudi Arabia",
  print_header_subtitle_en:
    "Ministry of Education\nUniversity of Hail\nDeanship of Student Affairs · Housing Admin",
  print_layout_style: "standard",
  print_signature_name: "د. فهد الشمري (مشرف الإسكان)",
  print_footer_text: null,
};

export interface PrintColumnDef {
  id: string;
  header: string;
  getValue: (student: Student, index: number) => string;
  align?: "start" | "center" | "end";
  dir?: "ltr" | "rtl";
  mono?: boolean;
  minWidthClass?: string;
  excelWidth?: number;
  isBlank?: boolean;
}

interface StudentPrintDocumentProps {
  students: Student[];
  columns: PrintColumnDef[];
  title: string;
  subtitle: string;
  orientation: "portrait" | "landscape";
  rowDensity: "compact" | "spacious";
  showLetterhead: boolean;
  showFooterSignature: boolean;
  systemSettings: SystemSettingData;
  programs?: StudyProgram[];
  staffName?: string;
  lang: "ar" | "en";
  t: (key: string) => string;
  isPreview?: boolean;
}

export function StudentPrintDocument({
  students,
  columns,
  title,
  subtitle,
  orientation,
  rowDensity,
  showLetterhead,
  showFooterSignature,
  systemSettings,
  staffName,
  lang,
  t,
  isPreview = false,
}: StudentPrintDocumentProps) {
  const colCount = columns.length;
  const tableTextClass =
    colCount >= 11
      ? "text-[10px] leading-snug"
      : colCount >= 8
      ? "text-[11px] leading-snug"
      : "text-xs leading-snug";

  const cellPaddingClass =
    rowDensity === "spacious" ? "py-3.5 px-2.5" : "py-1.5 px-2";

  const headerPaddingClass =
    rowDensity === "spacious" ? "py-2.5 px-2.5" : "py-2 px-2";

  const todayDisplay = new Date().toLocaleDateString(
    lang === "ar" ? "ar-SA" : "en-US",
    { year: "numeric", month: "short", day: "numeric" }
  );

  const wrapperClass = isPreview
    ? `bg-white text-black shadow-lg border border-slate-300 mx-auto ${
        orientation === "landscape"
          ? "w-[1060px] min-h-[740px] p-7"
          : "w-[760px] min-h-[1060px] p-8"
      }`
    : "bg-white text-black w-full";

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

  return (
    <div
      dir={lang === "ar" ? "rtl" : "ltr"}
      className={`${wrapperClass} ${lang === "ar" ? "font-arabic" : ""}`}
    >
      {/* 1. Optional Official University Letterhead */}
      {showLetterhead && (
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
            /* Keep standard Saudi 3-column letterhead layout: Arabic Right | Logo Center | English Left */
            <div
              dir="rtl"
              className="flex items-center justify-between gap-4"
            >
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

              {/* Center Logo / Seal */}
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
      )}

      {/* 2. Document Title & Subtitle */}
      <div className="text-center mb-4">
        <h2 className="text-base sm:text-lg font-extrabold text-slate-950 tracking-tight">
          {title.trim() || t("default_handover_title")}
        </h2>
        {subtitle.trim() && (
          <p className="text-xs text-slate-600 font-medium mt-0.5">
            {subtitle.trim()}
          </p>
        )}
      </div>

      {/* 3. Summary Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-700 bg-slate-50 border border-slate-300 rounded px-3 py-1.5 mb-3">
        <div className="font-bold text-slate-900">
          {t("total_students_summary").replace(
            "{count}",
            String(students.length)
          )}
        </div>
        <div className="text-slate-600">
          <span className="font-semibold">{t("printed_on")}:</span>{" "}
          <span className="tabular-nums">{todayDisplay}</span>
        </div>
      </div>

      {/* 4. Printable Student Table (Pagination-safe) */}
      {columns.length === 0 ? (
        <div className="border border-dashed border-slate-300 rounded-md py-12 text-center text-xs text-slate-500">
          {t("at_least_one_column")}
        </div>
      ) : (
        <table
          className={`w-full border-collapse border border-slate-400 ${tableTextClass}`}
        >
          <thead className="bg-slate-100 text-slate-900">
            <tr>
              {columns.map((col) => (
                <th
                  key={col.id}
                  className={`border border-slate-400 font-bold whitespace-nowrap ${headerPaddingClass} ${
                    col.align === "center"
                      ? "text-center"
                      : col.align === "end"
                      ? "text-end"
                      : "text-start"
                  } ${col.minWidthClass || ""}`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {students.length === 0 ? (
              <tr>
                <td
                  colSpan={columns.length}
                  className="border border-slate-300 py-10 text-center text-slate-500"
                >
                  {t("no_students_match_builder")}
                </td>
              </tr>
            ) : (
              students.map((student, idx) => (
                <tr
                  key={student.id}
                  className="border-b border-slate-300 even:bg-slate-50/50 break-inside-avoid"
                >
                  {columns.map((col) => {
                    const value = col.getValue(student, idx);
                    return (
                      <td
                        key={col.id}
                        dir={col.dir}
                        className={`border border-slate-300 align-middle text-slate-900 ${cellPaddingClass} ${
                          col.align === "center"
                            ? "text-center"
                            : col.align === "end"
                            ? "text-end"
                            : "text-start"
                        } ${col.mono ? "font-mono tabular-nums" : ""} ${
                          col.minWidthClass || ""
                        }`}
                      >
                        {col.isBlank ? (
                          <span className="inline-block w-full">&nbsp;</span>
                        ) : (
                          value || "—"
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))
            )}
          </tbody>
        </table>
      )}

      {/* 5. Optional Footer Signature Block */}
      {showFooterSignature && (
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
      )}
    </div>
  );
}

export default StudentPrintDocument;
