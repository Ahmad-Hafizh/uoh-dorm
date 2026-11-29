"use client";

import React, { useEffect, useMemo, useState } from "react";
import {
  Printer,
  FileSpreadsheet,
  SlidersHorizontal,
  Eye,
  FileSignature,
  Users,
  ShieldCheck,
  Check,
  Loader2,
  Columns3,
  Filter,
  LayoutTemplate,
  PenLine,
  Sliders,
} from "lucide-react";
import { toast } from "sonner";
import type { Student, StudyProgram } from "@/screens/Students";
import { useI18n } from "@/context/I18nContext";
import { useAuth } from "@/context/AuthContext";
import { getCountryLabel } from "@/constants/countries";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  StudentPrintDocument,
  type PrintColumnDef,
  type SystemSettingData,
} from "@/components/StudentPrintDocument";
import { PrintSettingsDialog } from "@/components/PrintSettingsDialog";

type ColumnKey =
  | "row_number"
  | "arabic_name"
  | "english_name"
  | "university_id"
  | "nationality"
  | "room_number"
  | "phone"
  | "program"
  | "academic_year"
  | "passport"
  | "residency";

type PresetId = "handover" | "roster" | "immigration" | "custom";
type DataScope = "selected" | "filtered" | "all";
type BuilderSortBy = "room" | "name" | "universityId";

interface StudentTablePrintBuilderProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  allStudents: Student[];
  filteredStudents: Student[];
  selectedIds: Set<string>;
  programs: StudyProgram[];
  systemSettings: SystemSettingData;
  onSystemSettingsChange?: (updated: SystemSettingData) => void;
  initialScope?: DataScope;
}

const HANDOVER_COLUMNS: Record<ColumnKey, boolean> = {
  row_number: true,
  arabic_name: true,
  english_name: true,
  university_id: true,
  nationality: false,
  room_number: true,
  phone: false,
  program: false,
  academic_year: false,
  passport: false,
  residency: false,
};

const ROSTER_COLUMNS: Record<ColumnKey, boolean> = {
  row_number: true,
  arabic_name: true,
  english_name: true,
  university_id: true,
  nationality: true,
  room_number: true,
  phone: true,
  program: true,
  academic_year: true,
  passport: true,
  residency: true,
};

const IMMIGRATION_COLUMNS: Record<ColumnKey, boolean> = {
  row_number: true,
  arabic_name: true,
  english_name: true,
  university_id: false,
  nationality: true,
  room_number: false,
  phone: false,
  program: false,
  academic_year: false,
  passport: true,
  residency: true,
};

function getResidencyNumber(s: Student): string {
  return (
    s.residency_number ||
    (s as unknown as { iqomah_number?: string }).iqomah_number ||
    ""
  );
}

function getResidencyExpiry(s: Student): string {
  const raw =
    s.residency_expiry ||
    (s as unknown as { iqomah_expiry?: string }).iqomah_expiry ||
    "";
  return raw ? String(raw).split("T")[0] : "";
}

function getPassportExpiry(s: Student): string {
  return s.passport_expiry ? String(s.passport_expiry).split("T")[0] : "";
}

function resolveResidencyType(s: Student): "IQOMAH" | "STUDENT_VISA" {
  if (s.residency_type === "STUDENT_VISA") return "STUDENT_VISA";
  if (s.residency_type === "IQOMAH") return "IQOMAH";
  const num = getResidencyNumber(s);
  if (num.startsWith("3") || num.startsWith("4")) return "STUDENT_VISA";
  return "IQOMAH";
}

export function StudentTablePrintBuilder({
  open,
  onOpenChange,
  allStudents,
  filteredStudents,
  selectedIds,
  programs,
  systemSettings,
  onSystemSettingsChange,
  initialScope,
}: StudentTablePrintBuilderProps) {
  const { t, lang } = useI18n();
  const { user } = useAuth();

  const [activeTab, setActiveTab] = useState<"settings" | "preview">("settings");
  const [letterheadSettingsOpen, setLetterheadSettingsOpen] = useState(false);
  const [dataScope, setDataScope] = useState<DataScope>("filtered");
  const [activePreset, setActivePreset] = useState<PresetId>("handover");

  // Document metadata
  const [docTitle, setDocTitle] = useState("");
  const [docSubtitle, setDocSubtitle] = useState("");

  // Quick filters & sort inside builder
  const [residenceFilter, setResidenceFilter] = useState<
    "ALL" | "INSIDE_SAKAN" | "OUTSIDE_SAKAN"
  >("ALL");
  const [nationalityFilter, setNationalityFilter] = useState<string>("ALL");
  const [residencyTypeFilter, setResidencyTypeFilter] = useState<
    "ALL" | "IQOMAH" | "STUDENT_VISA"
  >("ALL");
  const [sortBy, setSortBy] = useState<BuilderSortBy>("room");

  // Columns
  const [selectedColumns, setSelectedColumns] =
    useState<Record<ColumnKey, boolean>>(HANDOVER_COLUMNS);
  const [includeSignature, setIncludeSignature] = useState<boolean>(true);
  const [includeNotes, setIncludeNotes] = useState<boolean>(false);
  const [customBlankTitle, setCustomBlankTitle] = useState<string>("");

  // Layout & Print Options
  const [orientation, setOrientation] = useState<"portrait" | "landscape">(
    "portrait"
  );
  const [rowDensity, setRowDensity] = useState<"compact" | "spacious">(
    "spacious"
  );
  const [showLetterhead, setShowLetterhead] = useState<boolean>(true);
  const [showFooterSignature, setShowFooterSignature] = useState<boolean>(true);
  const [exportingExcel, setExportingExcel] = useState<boolean>(false);

  // Sync defaults when modal opens
  useEffect(() => {
    if (!open) return;

    if (initialScope) {
      setDataScope(initialScope);
    } else if (selectedIds.size > 0) {
      setDataScope("selected");
    } else {
      setDataScope("filtered");
    }

    setDocTitle((prev) => prev || t("default_handover_title"));
    setDocSubtitle((prev) => {
      if (prev) return prev;
      return new Date().toLocaleDateString(
        lang === "ar" ? "ar-SA" : "en-US",
        { year: "numeric", month: "long", day: "numeric" }
      );
    });
  }, [open, initialScope, selectedIds.size, lang, t]);

  // If all selections are cleared while scope is "selected", fall back to "filtered"
  useEffect(() => {
    if (dataScope === "selected" && selectedIds.size === 0) {
      setDataScope("filtered");
    }
  }, [dataScope, selectedIds.size]);

  const applyPreset = (preset: Exclude<PresetId, "custom">) => {
    const presetDefaultTitles = new Set([
      "",
      t("default_handover_title"),
      t("default_roster_title"),
      t("default_immigration_title"),
    ]);
    const shouldReplaceTitle = presetDefaultTitles.has(docTitle.trim());

    setActivePreset(preset);
    if (preset === "handover") {
      setSelectedColumns({ ...HANDOVER_COLUMNS });
      setIncludeSignature(true);
      setIncludeNotes(false);
      setRowDensity("spacious");
      setOrientation("portrait");
      if (shouldReplaceTitle) setDocTitle(t("default_handover_title"));
    } else if (preset === "roster") {
      setSelectedColumns({ ...ROSTER_COLUMNS });
      setIncludeSignature(false);
      setIncludeNotes(false);
      setRowDensity("compact");
      setOrientation("landscape");
      if (shouldReplaceTitle) setDocTitle(t("default_roster_title"));
    } else if (preset === "immigration") {
      setSelectedColumns({ ...IMMIGRATION_COLUMNS });
      setIncludeSignature(false);
      setIncludeNotes(false);
      setRowDensity("compact");
      setOrientation("landscape");
      if (shouldReplaceTitle) setDocTitle(t("default_immigration_title"));
    }
  };

  const toggleColumn = (key: ColumnKey) => {
    setActivePreset("custom");
    setSelectedColumns((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Base students by scope
  const baseStudents = useMemo(() => {
    if (dataScope === "selected" && selectedIds.size > 0) {
      return allStudents.filter((s) => selectedIds.has(s.id));
    }
    if (dataScope === "filtered") {
      return filteredStudents;
    }
    return allStudents;
  }, [dataScope, allStudents, filteredStudents, selectedIds]);

  // Unique nationalities available in dataset
  const availableNationalities = useMemo(() => {
    const set = new Set<string>();
    for (const s of allStudents) {
      if (s.nationality) set.add(s.nationality);
    }
    return Array.from(set).sort((a, b) =>
      getCountryLabel(a, lang).localeCompare(
        getCountryLabel(b, lang),
        lang === "ar" ? "ar" : "en"
      )
    );
  }, [allStudents, lang]);

  // Program display helper
  const getProgramDisplay = useMemo(() => {
    return (val?: string) => {
      if (!val) return "—";
      const found = programs.find(
        (p) => p.id === val || p.name_ar === val || p.name_en === val
      );
      if (!found) return val;
      return lang === "ar" ? found.name_ar : found.name_en;
    };
  }, [programs, lang]);

  // Apply builder quick filters & sorting
  const builderStudents = useMemo(() => {
    const list = baseStudents.filter((s) => {
      if (residenceFilter !== "ALL") {
        const st = s.residenceStatus || "INSIDE_SAKAN";
        if (st !== residenceFilter) return false;
      }
      if (nationalityFilter !== "ALL") {
        if ((s.nationality || "") !== nationalityFilter) return false;
      }
      if (residencyTypeFilter !== "ALL") {
        if (resolveResidencyType(s) !== residencyTypeFilter) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === "room") {
        const roomA = (a.room_number || "").trim();
        const roomB = (b.room_number || "").trim();
        if (!roomA && roomB) return 1;
        if (roomA && !roomB) return -1;
        const cmp = roomA.localeCompare(roomB, "en", {
          numeric: true,
          sensitivity: "base",
        });
        if (cmp !== 0) return cmp;
        // Tie-breaker by name
        const nameA =
          (lang === "ar"
            ? a.arabicName || a.full_name
            : a.englishName || a.full_name) || "";
        const nameB =
          (lang === "ar"
            ? b.arabicName || b.full_name
            : b.englishName || b.full_name) || "";
        return nameA.localeCompare(nameB, lang === "ar" ? "ar" : "en");
      }

      if (sortBy === "universityId") {
        return String(a.universityId || "").localeCompare(
          String(b.universityId || ""),
          "en",
          { numeric: true, sensitivity: "base" }
        );
      }

      // sortBy === "name"
      const nameA =
        (lang === "ar"
          ? a.arabicName || a.full_name
          : a.englishName || a.full_name) || "";
      const nameB =
        (lang === "ar"
          ? b.arabicName || b.full_name
          : b.englishName || b.full_name) || "";
      return nameA.localeCompare(nameB, lang === "ar" ? "ar" : "en", {
        numeric: true,
        sensitivity: "base",
      });
    });
  }, [
    baseStudents,
    residenceFilter,
    nationalityFilter,
    residencyTypeFilter,
    sortBy,
    lang,
  ]);

  // Build ordered active columns definition
  const activeColumns = useMemo<PrintColumnDef[]>(() => {
    const cols: PrintColumnDef[] = [];

    if (selectedColumns.row_number) {
      cols.push({
        id: "row_number",
        header: "#",
        getValue: (_s, idx) => String(idx + 1),
        align: "center",
        mono: true,
        minWidthClass: "w-9",
        excelWidth: 6,
      });
    }
    if (selectedColumns.arabic_name) {
      cols.push({
        id: "arabic_name",
        header: t("col_arabic_name"),
        getValue: (s) => s.arabicName || s.full_name || "—",
        dir: "rtl",
        minWidthClass: "min-w-[130px]",
        excelWidth: 26,
      });
    }
    if (selectedColumns.english_name) {
      cols.push({
        id: "english_name",
        header: t("col_english_name"),
        getValue: (s) => s.englishName || s.full_name || "—",
        dir: "ltr",
        minWidthClass: "min-w-[130px]",
        excelWidth: 26,
      });
    }
    if (selectedColumns.university_id) {
      cols.push({
        id: "university_id",
        header: t("university_id"),
        getValue: (s) => (s.universityId ? String(s.universityId) : "—"),
        align: "center",
        dir: "ltr",
        mono: true,
        excelWidth: 16,
      });
    }
    if (selectedColumns.nationality) {
      cols.push({
        id: "nationality",
        header: t("nationality"),
        getValue: (s) => getCountryLabel(s.nationality, lang) || "—",
        excelWidth: 18,
      });
    }
    if (selectedColumns.room_number) {
      cols.push({
        id: "room_number",
        header: t("room_number"),
        getValue: (s) => {
          const isInside = (s.residenceStatus || "INSIDE_SAKAN") === "INSIDE_SAKAN";
          if (isInside) return s.room_number || "—";
          return s.address || t("outside_sakan");
        },
        align: "center",
        excelWidth: 16,
      });
    }
    if (selectedColumns.phone) {
      cols.push({
        id: "phone",
        header: t("phone"),
        getValue: (s) => s.phone || "—",
        align: "center",
        dir: "ltr",
        mono: true,
        excelWidth: 17,
      });
    }
    if (selectedColumns.program) {
      cols.push({
        id: "program",
        header: t("program_study"),
        getValue: (s) => getProgramDisplay(s.programStudy || s.program),
        excelWidth: 24,
      });
    }
    if (selectedColumns.academic_year) {
      cols.push({
        id: "academic_year",
        header: t("academic_year"),
        getValue: (s) => s.academicYear || s.academic_year || "—",
        align: "center",
        dir: "ltr",
        mono: true,
        excelWidth: 14,
      });
    }
    if (selectedColumns.passport) {
      cols.push({
        id: "passport_no",
        header: t("col_passport_no"),
        getValue: (s) => s.passport_number || "—",
        align: "center",
        dir: "ltr",
        mono: true,
        excelWidth: 16,
      });
      cols.push({
        id: "passport_expiry",
        header: t("col_passport_expiry"),
        getValue: (s) => getPassportExpiry(s) || "—",
        align: "center",
        dir: "ltr",
        mono: true,
        excelWidth: 15,
      });
    }
    if (selectedColumns.residency) {
      cols.push({
        id: "residency_no_type",
        header: t("col_residency_no_type"),
        getValue: (s) => {
          const num = getResidencyNumber(s);
          const typeLabel =
            resolveResidencyType(s) === "STUDENT_VISA"
              ? t("residency_student_visa")
              : t("residency_iqomah");
          return num ? `${num} (${typeLabel})` : typeLabel;
        },
        align: "center",
        mono: true,
        excelWidth: 24,
      });
      cols.push({
        id: "residency_expiry",
        header: t("col_residency_expiry"),
        getValue: (s) => getResidencyExpiry(s) || "—",
        align: "center",
        dir: "ltr",
        mono: true,
        excelWidth: 15,
      });
    }

    // Custom blank columns for handwritten entries
    if (includeNotes) {
      cols.push({
        id: "blank_notes",
        header: t("notes_header"),
        getValue: () => "",
        minWidthClass: "min-w-[120px]",
        excelWidth: 24,
        isBlank: true,
      });
    }
    if (customBlankTitle.trim()) {
      cols.push({
        id: "blank_custom",
        header: customBlankTitle.trim(),
        getValue: () => "",
        minWidthClass: "min-w-[120px]",
        excelWidth: Math.max(20, customBlankTitle.trim().length + 8),
        isBlank: true,
      });
    }
    if (includeSignature) {
      cols.push({
        id: "blank_signature",
        header: t("signature_header"),
        getValue: () => "",
        align: "center",
        minWidthClass: "min-w-[140px]",
        excelWidth: 26,
        isBlank: true,
      });
    }

    return cols;
  }, [
    selectedColumns,
    includeNotes,
    customBlankTitle,
    includeSignature,
    lang,
    t,
    getProgramDisplay,
  ]);

  const handlePrint = () => {
    if (activeColumns.length === 0) {
      toast.error(t("at_least_one_column"));
      return;
    }
    // Wait one tick so print DOM & styles are fully flushed
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  const handleExportExcel = async () => {
    if (activeColumns.length === 0) {
      toast.error(t("at_least_one_column"));
      return;
    }

    setExportingExcel(true);
    try {
      const ExcelJSModule = await import("exceljs");
      const ExcelJS = ExcelJSModule.default || ExcelJSModule;

      const workbook = new ExcelJS.Workbook();
      workbook.creator = "UoH Dormitory Management System";
      workbook.created = new Date();

      const safeSheetName =
        (docTitle.trim() || "Students")
          .replace(/[*?:\\/[\]]/g, "")
          .slice(0, 31) || "Students";

      const worksheet = workbook.addWorksheet(safeSheetName, {
        views: [{ rightToLeft: lang === "ar" }],
        pageSetup: {
          paperSize: 9, // A4
          orientation,
          fitToPage: true,
          fitToWidth: 1,
          fitToHeight: 0,
        },
      });

      const totalCols = activeColumns.length;

      // Row 1: Document Title
      const titleRow = worksheet.addRow([
        docTitle.trim() || t("default_handover_title"),
      ]);
      if (totalCols > 1) {
        worksheet.mergeCells(1, 1, 1, totalCols);
      }
      titleRow.font = { bold: true, size: 14, color: { argb: "FF0F172A" } };
      titleRow.alignment = { vertical: "middle", horizontal: "center" };
      titleRow.height = 28;

      // Row 2: Subtitle + Summary count
      const summaryText = t("total_students_summary").replace(
        "{count}",
        String(builderStudents.length)
      );
      const subtitleLine = docSubtitle.trim()
        ? `${docSubtitle.trim()}  •  ${summaryText}`
        : summaryText;
      const subRow = worksheet.addRow([subtitleLine]);
      if (totalCols > 1) {
        worksheet.mergeCells(2, 1, 2, totalCols);
      }
      subRow.font = { italic: true, size: 10, color: { argb: "FF475569" } };
      subRow.alignment = { vertical: "middle", horizontal: "center" };
      subRow.height = 20;

      // Row 3: Blank spacer
      const spacerRow = worksheet.addRow([]);
      spacerRow.height = 8;

      // Row 4: Table Headers
      const headerRow = worksheet.addRow(activeColumns.map((c) => c.header));
      headerRow.height = 26;
      headerRow.eachCell((cell) => {
        cell.font = { bold: true, size: 11, color: { argb: "FFFFFFFF" } };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FF1E293B" },
        };
        cell.alignment = {
          vertical: "middle",
          horizontal: "center",
          wrapText: true,
        };
        cell.border = {
          top: { style: "thin", color: { argb: "FF334155" } },
          bottom: { style: "medium", color: { argb: "FF0F172A" } },
          left: { style: "thin", color: { argb: "FF475569" } },
          right: { style: "thin", color: { argb: "FF475569" } },
        };
      });

      // Track max lengths per column for auto-width
      const maxLens = activeColumns.map((c) =>
        Math.max(c.header.length + 4, c.excelWidth || 14)
      );

      // Data Rows
      builderStudents.forEach((student, idx) => {
        const values = activeColumns.map((col, colIdx) => {
          const val = col.isBlank ? "" : col.getValue(student, idx);
          const len = String(val || "").length + 4;
          if (!col.isBlank && len > maxLens[colIdx]) {
            maxLens[colIdx] = Math.min(len, 42);
          }
          return val;
        });

        const addedRow = worksheet.addRow(values);
        addedRow.height = rowDensity === "spacious" ? 30 : 21;
        const isEven = idx % 2 === 1;

        addedRow.eachCell({ includeEmpty: true }, (cell, colNumber) => {
          const colDef = activeColumns[colNumber - 1];
          cell.font = { size: 10, color: { argb: "FF0F172A" } };
          if (isEven) {
            cell.fill = {
              type: "pattern",
              pattern: "solid",
              fgColor: { argb: "FFF8FAFC" },
            };
          }
          const horizontalAlign =
            colDef?.align === "center"
              ? "center"
              : colDef?.align === "end"
              ? lang === "ar"
                ? "left"
                : "right"
              : lang === "ar"
              ? "right"
              : "left";
          cell.alignment = {
            vertical: "middle",
            horizontal: horizontalAlign,
            wrapText: true,
          };
          cell.border = {
            top: { style: "thin", color: { argb: "FFCBD5E1" } },
            bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
            left: { style: "thin", color: { argb: "FFCBD5E1" } },
            right: { style: "thin", color: { argb: "FFCBD5E1" } },
          };
        });
      });

      // Apply auto-widths
      activeColumns.forEach((col, idx) => {
        const wsCol = worksheet.getColumn(idx + 1);
        wsCol.width = col.isBlank
          ? Math.max(col.excelWidth || 22, 22)
          : Math.max(10, Math.min(maxLens[idx], 44));
      });

      // Generate & download file
      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      const safeFile = (docTitle.trim() || "students_table")
        .replace(/[/\\?%*:|"<>]/g, "_")
        .replace(/\s+/g, "_");
      const stamp = new Date().toISOString().slice(0, 10);
      link.href = url;
      link.download = `${safeFile}_${stamp}.xlsx`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);

      toast.success(t("excel_exported_success"));
    } catch (err) {
      console.error("Excel export error:", err);
      toast.error(
        lang === "ar"
          ? "تعذر تصدير ملف Excel. حاول مرة أخرى."
          : "Failed to export Excel file. Please try again."
      );
    } finally {
      setExportingExcel(false);
    }
  };

  const columnCheckboxes: { key: ColumnKey; label: string }[] = [
    { key: "row_number", label: t("col_row_number") },
    { key: "arabic_name", label: t("col_arabic_name") },
    { key: "english_name", label: t("col_english_name") },
    { key: "university_id", label: t("university_id") },
    { key: "nationality", label: t("nationality") },
    { key: "room_number", label: t("room_number") },
    { key: "phone", label: t("phone") },
    { key: "program", label: t("program_study") },
    { key: "academic_year", label: t("academic_year") },
    { key: "passport", label: t("col_passport_details") },
    { key: "residency", label: t("col_residency_details") },
  ];

  // Dynamic @page & pagination-safe print stylesheet (active only while modal is open)
  const dynamicPrintCss = useMemo(() => {
    const pageMargin = orientation === "landscape" ? "10mm 8mm" : "12mm 10mm";
    return `
      @page {
        size: A4 ${orientation};
        margin: ${pageMargin};
      }
      @media print {
        html, body {
          overflow: visible !important;
          height: auto !important;
          min-height: 0 !important;
          margin: 0 !important;
          padding: 0 !important;
          background: #ffffff !important;
          -webkit-print-color-adjust: exact !important;
          print-color-adjust: exact !important;
        }
        [data-radix-portal],
        [data-sonner-toaster],
        [role="dialog"] {
          display: none !important;
        }
        #student-table-print-root {
          display: block !important;
          position: static !important;
          width: 100% !important;
          overflow: visible !important;
        }
        #student-table-print-root table {
          border-collapse: collapse !important;
          width: 100% !important;
        }
        #student-table-print-root thead {
          display: table-header-group !important;
        }
        #student-table-print-root tfoot {
          display: table-footer-group !important;
        }
        #student-table-print-root tr {
          break-inside: avoid !important;
          page-break-inside: avoid !important;
        }
        #student-table-print-root .print-avoid-break {
          break-inside: avoid !important;
          page-break-inside: avoid !important;
        }
      }
    `;
  }, [orientation]);

  return (
    <>
      {/* Dynamic @page + Pagination Safety CSS (mounted while builder is open) */}
      {open && (
        <style
          id="student-table-print-style"
          dangerouslySetInnerHTML={{ __html: dynamicPrintCss }}
        />
      )}

      {/* Print-Only Normal-Flow A4 Container (hidden on screen, multi-page safe in print) */}
      {open && (
        <div
          id="student-table-print-root"
          className="hidden print:block"
          data-testid="student-table-print-root"
        >
          <StudentPrintDocument
            students={builderStudents}
            columns={activeColumns}
            title={docTitle}
            subtitle={docSubtitle}
            orientation={orientation}
            rowDensity={rowDensity}
            showLetterhead={showLetterhead}
            showFooterSignature={showFooterSignature}
            systemSettings={systemSettings}
            programs={programs}
            staffName={user ? user.name : undefined}
            lang={lang}
            t={t}
            isPreview={false}
          />
        </div>
      )}

      {/* Main Builder Modal */}
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent
          className="max-w-5xl w-[95vw] max-h-[92vh] p-0 flex flex-col overflow-hidden gap-0"
          data-testid="print-builder-dialog"
        >
          {/* Modal Header */}
          <DialogHeader className="px-6 py-4 border-b border-slate-200 bg-slate-50/70 shrink-0">
            <div className="flex flex-wrap items-center justify-between gap-3 pe-7">
              <div className="space-y-0.5 text-start">
                <DialogTitle className="text-lg font-bold flex items-center gap-2 text-slate-900">
                  <Printer className="h-5 w-5 text-primary shrink-0" />
                  <span>{t("print_table_builder")}</span>
                </DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  {t("print_table_builder_desc")}
                </DialogDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="secondary"
                  className="bg-primary/10 text-primary font-semibold text-xs px-2.5 py-1 tabular-nums"
                  data-testid="builder-total-badge"
                >
                  {t("total_students_summary").replace(
                    "{count}",
                    String(builderStudents.length)
                  )}
                </Badge>
                <Badge
                  variant="outline"
                  className="bg-white text-slate-700 font-medium text-xs px-2.5 py-1 tabular-nums"
                >
                  {t("columns_count_badge").replace(
                    "{count}",
                    String(activeColumns.length)
                  )}
                </Badge>
              </div>
            </div>
          </DialogHeader>

          {/* Two-Tab Navigation (Configuration vs Live Preview A4) */}
          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as "settings" | "preview")}
            className="flex-1 flex flex-col min-h-0 overflow-hidden"
          >
            <div className="px-6 py-2.5 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
              <TabsList className="bg-slate-100 h-9">
                <TabsTrigger
                  value="settings"
                  className="gap-1.5 text-xs px-4"
                  data-testid="builder-tab-settings"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>{t("tab_builder_settings")}</span>
                </TabsTrigger>
                <TabsTrigger
                  value="preview"
                  className="gap-1.5 text-xs px-4"
                  data-testid="builder-tab-preview"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{t("tab_builder_preview")}</span>
                </TabsTrigger>
              </TabsList>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setLetterheadSettingsOpen(true)}
                  className="gap-1.5 text-xs text-slate-600 hover:text-primary"
                  title={t("edit_letterhead_settings")}
                  data-testid="builder-toolbar-print-settings-btn"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t("print_settings")}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleExportExcel}
                  disabled={exportingExcel || activeColumns.length === 0}
                  className="gap-1.5 text-xs border-emerald-300 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
                  data-testid="builder-export-excel-btn"
                >
                  {exportingExcel ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileSpreadsheet className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {exportingExcel ? t("exporting_excel") : t("export_excel")}
                  </span>
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={handlePrint}
                  disabled={activeColumns.length === 0}
                  className="gap-1.5 text-xs"
                  data-testid="builder-print-pdf-btn"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>{t("print_save_pdf")}</span>
                </Button>
              </div>
            </div>

            {/* ── TAB 1: CONFIGURATION ─────────────────────────────────── */}
            <TabsContent
              value="settings"
              className="flex-1 overflow-y-auto p-6 mt-0 space-y-6 bg-slate-50/40"
            >
              {/* Data Scope Selector (All vs Filtered vs Selected) */}
              <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wide">
                  <Users className="h-4 w-4 text-primary" />
                  <span>{t("data_source")}</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <button
                    type="button"
                    disabled={selectedIds.size === 0}
                    onClick={() => setDataScope("selected")}
                    data-testid="scope-selected-btn"
                    className={`flex items-center justify-between rounded-md border px-3 py-2 text-xs font-medium transition-all text-start ${
                      dataScope === "selected"
                        ? "border-primary bg-primary/5 text-primary ring-1 ring-primary"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                    } ${
                      selectedIds.size === 0
                        ? "opacity-45 cursor-not-allowed"
                        : "cursor-pointer"
                    }`}
                  >
                    <span>{t("scope_selected")}</span>
                    <Badge
                      variant="secondary"
                      className="text-[10px] tabular-nums"
                    >
                      {selectedIds.size}
                    </Badge>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDataScope("filtered")}
                    data-testid="scope-filtered-btn"
                    className={`flex items-center justify-between rounded-md border px-3 py-2 text-xs font-medium transition-all text-start cursor-pointer ${
                      dataScope === "filtered"
                        ? "border-primary bg-primary/5 text-primary ring-1 ring-primary"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                    }`}
                  >
                    <span>{t("scope_filtered")}</span>
                    <Badge
                      variant="secondary"
                      className="text-[10px] tabular-nums"
                    >
                      {filteredStudents.length}
                    </Badge>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDataScope("all")}
                    data-testid="scope-all-btn"
                    className={`flex items-center justify-between rounded-md border px-3 py-2 text-xs font-medium transition-all text-start cursor-pointer ${
                      dataScope === "all"
                        ? "border-primary bg-primary/5 text-primary ring-1 ring-primary"
                        : "border-slate-200 bg-white text-slate-700 hover:border-slate-300"
                    }`}
                  >
                    <span>{t("scope_all")}</span>
                    <Badge
                      variant="secondary"
                      className="text-[10px] tabular-nums"
                    >
                      {allStudents.length}
                    </Badge>
                  </button>
                </div>
              </div>

              {/* Quick Presets */}
              <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-3">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wide">
                  <LayoutTemplate className="h-4 w-4 text-primary" />
                  <span>{t("quick_presets")}</span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  {/* Preset 1: Signature / Handover Sheet */}
                  <button
                    type="button"
                    onClick={() => applyPreset("handover")}
                    data-testid="preset-handover-btn"
                    className={`relative rounded-lg border p-3.5 text-start transition-all hover:border-primary/50 ${
                      activePreset === "handover"
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    {activePreset === "handover" && (
                      <span className="absolute top-2.5 end-2.5 grid h-5 w-5 place-items-center rounded-full bg-primary text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                    <div className="flex items-center gap-2 font-semibold text-xs text-slate-900 pe-6">
                      <FileSignature className="h-4 w-4 text-primary shrink-0" />
                      <span>{t("preset_handover")}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1.5 leading-relaxed">
                      {t("preset_handover_desc")}
                    </p>
                  </button>

                  {/* Preset 2: Full Student Roster */}
                  <button
                    type="button"
                    onClick={() => applyPreset("roster")}
                    data-testid="preset-roster-btn"
                    className={`relative rounded-lg border p-3.5 text-start transition-all hover:border-primary/50 ${
                      activePreset === "roster"
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    {activePreset === "roster" && (
                      <span className="absolute top-2.5 end-2.5 grid h-5 w-5 place-items-center rounded-full bg-primary text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                    <div className="flex items-center gap-2 font-semibold text-xs text-slate-900 pe-6">
                      <Users className="h-4 w-4 text-indigo-600 shrink-0" />
                      <span>{t("preset_full_roster")}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1.5 leading-relaxed">
                      {t("preset_full_roster_desc")}
                    </p>
                  </button>

                  {/* Preset 3: Immigration & Docs List */}
                  <button
                    type="button"
                    onClick={() => applyPreset("immigration")}
                    data-testid="preset-immigration-btn"
                    className={`relative rounded-lg border p-3.5 text-start transition-all hover:border-primary/50 ${
                      activePreset === "immigration"
                        ? "border-primary bg-primary/5 ring-1 ring-primary"
                        : "border-slate-200 bg-white"
                    }`}
                  >
                    {activePreset === "immigration" && (
                      <span className="absolute top-2.5 end-2.5 grid h-5 w-5 place-items-center rounded-full bg-primary text-white">
                        <Check className="h-3 w-3" />
                      </span>
                    )}
                    <div className="flex items-center gap-2 font-semibold text-xs text-slate-900 pe-6">
                      <ShieldCheck className="h-4 w-4 text-emerald-600 shrink-0" />
                      <span>{t("preset_immigration")}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1.5 leading-relaxed">
                      {t("preset_immigration_desc")}
                    </p>
                  </button>
                </div>
              </div>

              {/* Document Title & Subtitle + Filter & Sort */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Document Details */}
                <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wide">
                    <PenLine className="h-4 w-4 text-primary" />
                    <span>{t("document_details")}</span>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">
                      {t("document_title")}
                    </Label>
                    <Input
                      value={docTitle}
                      onChange={(e) => setDocTitle(e.target.value)}
                      placeholder={t("document_title_placeholder")}
                      className="text-xs h-9"
                      data-testid="builder-doc-title"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-medium">
                      {t("document_subtitle")}
                    </Label>
                    <Input
                      value={docSubtitle}
                      onChange={(e) => setDocSubtitle(e.target.value)}
                      className="text-xs h-9"
                      data-testid="builder-doc-subtitle"
                    />
                  </div>
                </div>

                {/* Filter & Sort */}
                <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wide">
                    <Filter className="h-4 w-4 text-primary" />
                    <span>{t("filter_and_sort")}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium">
                        {t("residence_status")}
                      </Label>
                      <Select
                        value={residenceFilter}
                        onValueChange={(v) =>
                          setResidenceFilter(
                            v as "ALL" | "INSIDE_SAKAN" | "OUTSIDE_SAKAN"
                          )
                        }
                      >
                        <SelectTrigger
                          className="h-9 text-xs"
                          data-testid="builder-filter-residence"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ALL">{t("all")}</SelectItem>
                          <SelectItem value="INSIDE_SAKAN">
                            {t("inside_sakan")}
                          </SelectItem>
                          <SelectItem value="OUTSIDE_SAKAN">
                            {t("outside_sakan")}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium">
                        {t("nationality")}
                      </Label>
                      <Select
                        value={nationalityFilter}
                        onValueChange={setNationalityFilter}
                      >
                        <SelectTrigger
                          className="h-9 text-xs"
                          data-testid="builder-filter-nationality"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent className="max-h-60">
                          <SelectItem value="ALL">
                            {t("all_nationalities")}
                          </SelectItem>
                          {availableNationalities.map((nat) => (
                            <SelectItem key={nat} value={nat}>
                              {getCountryLabel(nat, lang)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium">
                        {t("residency_type_label")}
                      </Label>
                      <Select
                        value={residencyTypeFilter}
                        onValueChange={(v) =>
                          setResidencyTypeFilter(
                            v as "ALL" | "IQOMAH" | "STUDENT_VISA"
                          )
                        }
                      >
                        <SelectTrigger
                          className="h-9 text-xs"
                          data-testid="builder-filter-residency"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ALL">
                            {t("all_residency_types")}
                          </SelectItem>
                          <SelectItem value="IQOMAH">
                            {t("residency_iqomah")}
                          </SelectItem>
                          <SelectItem value="STUDENT_VISA">
                            {t("residency_student_visa")}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label className="text-xs font-medium">
                        {t("sort_by")}
                      </Label>
                      <Select
                        value={sortBy}
                        onValueChange={(v) => setSortBy(v as BuilderSortBy)}
                      >
                        <SelectTrigger
                          className="h-9 text-xs"
                          data-testid="builder-sort-by"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="room">
                            {t("sort_room_asc")}
                          </SelectItem>
                          <SelectItem value="name">
                            {t("sort_name_asc")}
                          </SelectItem>
                          <SelectItem value="universityId">
                            {t("sort_id_asc")}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>
              </div>

              {/* Column Selector (Student Data + Custom Blank Columns) */}
              <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wide">
                    <Columns3 className="h-4 w-4 text-primary" />
                    <span>{t("columns_selector")}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 text-[11px] px-2"
                      onClick={() => {
                        setActivePreset("custom");
                        setSelectedColumns({ ...ROSTER_COLUMNS });
                      }}
                    >
                      {t("enable_all")}
                    </Button>
                  </div>
                </div>

                {/* Student Data Columns Checkbox Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
                  {columnCheckboxes.map((col) => {
                    const checked = selectedColumns[col.key];
                    return (
                      <label
                        key={col.key}
                        className={`flex items-center gap-2.5 rounded-md border px-3 py-2 text-xs cursor-pointer transition-colors select-none ${
                          checked
                            ? "border-primary/40 bg-primary/5 text-slate-900 font-medium"
                            : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                        }`}
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={() => toggleColumn(col.key)}
                          data-testid={`col-toggle-${col.key}`}
                        />
                        <span className="truncate">{col.label}</span>
                      </label>
                    );
                  })}
                </div>

                {/* Custom Blank Columns (for Handwriting) */}
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div className="text-xs font-semibold text-slate-700">
                    {t("custom_blank_columns")}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                    <div className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2.5 bg-slate-50/60">
                      <Label
                        htmlFor="toggle-signature-col"
                        className="text-xs font-medium cursor-pointer"
                      >
                        {t("signature_column")}
                      </Label>
                      <Switch
                        id="toggle-signature-col"
                        checked={includeSignature}
                        onCheckedChange={(v) => {
                          setActivePreset("custom");
                          setIncludeSignature(v);
                        }}
                        data-testid="toggle-signature-column"
                      />
                    </div>

                    <div className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2.5 bg-slate-50/60">
                      <Label
                        htmlFor="toggle-notes-col"
                        className="text-xs font-medium cursor-pointer"
                      >
                        {t("notes_column")}
                      </Label>
                      <Switch
                        id="toggle-notes-col"
                        checked={includeNotes}
                        onCheckedChange={(v) => {
                          setActivePreset("custom");
                          setIncludeNotes(v);
                        }}
                        data-testid="toggle-notes-column"
                      />
                    </div>

                    <div className="space-y-1">
                      <Label className="text-xs font-medium">
                        {t("custom_blank_column")}
                      </Label>
                      <Input
                        value={customBlankTitle}
                        onChange={(e) => {
                          setActivePreset("custom");
                          setCustomBlankTitle(e.target.value);
                        }}
                        placeholder={t("custom_blank_column_placeholder")}
                        className="h-9 text-xs"
                        data-testid="custom-blank-col-input"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Layout & Print Options */}
              <div className="bg-white rounded-lg border border-slate-200 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800 uppercase tracking-wide">
                    <SlidersHorizontal className="h-4 w-4 text-primary" />
                    <span>{t("layout_print_options")}</span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setLetterheadSettingsOpen(true)}
                    className="h-7 gap-1.5 text-[11px] border-primary/30 text-primary hover:bg-primary/5 hover:text-primary"
                    data-testid="builder-edit-letterhead-btn"
                  >
                    <Sliders className="h-3.5 w-3.5" />
                    <span>{t("edit_letterhead_settings")}</span>
                  </Button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Paper Orientation */}
                  <div className="space-y-2">
                    <Label className="text-xs font-medium">
                      {t("paper_orientation")}
                    </Label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setOrientation("portrait")}
                        data-testid="orientation-portrait-btn"
                        className={`flex items-center justify-center gap-2 rounded-md border py-2 px-3 text-xs font-medium transition-all ${
                          orientation === "portrait"
                            ? "border-primary bg-primary/10 text-primary ring-1 ring-primary"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <span className="inline-block w-3 h-4 border-2 border-current rounded-[2px]" />
                        <span>{t("orientation_portrait")}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setOrientation("landscape")}
                        data-testid="orientation-landscape-btn"
                        className={`flex items-center justify-center gap-2 rounded-md border py-2 px-3 text-xs font-medium transition-all ${
                          orientation === "landscape"
                            ? "border-primary bg-primary/10 text-primary ring-1 ring-primary"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        <span className="inline-block w-4 h-3 border-2 border-current rounded-[2px]" />
                        <span>{t("orientation_landscape")}</span>
                      </button>
                    </div>
                  </div>

                  {/* Row Padding / Density */}
                  <div className="space-y-2">
                    <Label className="text-xs font-medium">
                      {t("row_density")}
                    </Label>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setRowDensity("compact")}
                        data-testid="density-compact-btn"
                        className={`rounded-md border py-2 px-3 text-xs font-medium transition-all ${
                          rowDensity === "compact"
                            ? "border-primary bg-primary/10 text-primary ring-1 ring-primary"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {t("row_density_compact")}
                      </button>
                      <button
                        type="button"
                        onClick={() => setRowDensity("spacious")}
                        data-testid="density-spacious-btn"
                        className={`rounded-md border py-2 px-3 text-xs font-medium transition-all ${
                          rowDensity === "spacious"
                            ? "border-primary bg-primary/10 text-primary ring-1 ring-primary"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                        }`}
                      >
                        {t("row_density_spacious")}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Letterhead & Footer Toggles */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2.5">
                    <Label
                      htmlFor="toggle-letterhead"
                      className="text-xs font-medium cursor-pointer"
                    >
                      {t("show_letterhead")}
                    </Label>
                    <Switch
                      id="toggle-letterhead"
                      checked={showLetterhead}
                      onCheckedChange={setShowLetterhead}
                      data-testid="toggle-letterhead"
                    />
                  </div>

                  <div className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2.5">
                    <Label
                      htmlFor="toggle-footer-signature"
                      className="text-xs font-medium cursor-pointer"
                    >
                      {t("show_footer_signature")}
                    </Label>
                    <Switch
                      id="toggle-footer-signature"
                      checked={showFooterSignature}
                      onCheckedChange={setShowFooterSignature}
                      data-testid="toggle-footer-signature"
                    />
                  </div>
                </div>
              </div>
            </TabsContent>

            {/* ── TAB 2: LIVE PREVIEW A4 ───────────────────────────────── */}
            <TabsContent
              value="preview"
              className="flex-1 overflow-auto p-6 mt-0 bg-slate-200/70"
              data-testid="builder-live-preview"
            >
              <div className="min-w-fit pb-6">
                <StudentPrintDocument
                  students={builderStudents}
                  columns={activeColumns}
                  title={docTitle}
                  subtitle={docSubtitle}
                  orientation={orientation}
                  rowDensity={rowDensity}
                  showLetterhead={showLetterhead}
                  showFooterSignature={showFooterSignature}
                  systemSettings={systemSettings}
                  programs={programs}
                  staffName={user ? user.name : undefined}
                  lang={lang}
                  t={t}
                  isPreview={true}
                />
              </div>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* Shared Letterhead & Print Settings Modal */}
      <PrintSettingsDialog
        open={letterheadSettingsOpen}
        onOpenChange={setLetterheadSettingsOpen}
        systemSettings={systemSettings}
        onSaved={(updated) => onSystemSettingsChange?.(updated)}
      />
    </>
  );
}

export default StudentTablePrintBuilder;
