import type { Student } from "@/screens/Students";

export type ExpiryLevel = "expired" | "critical" | "warning" | "ok" | "none";

export interface ExpiryInfo {
  daysRemaining: number | null;
  level: ExpiryLevel;
  dateStr: string;
}

/**
 * Normalizes a date string (YYYY-MM-DD or ISO) to YYYY-MM-DD and computes
 * calendar days remaining relative to today (local midnight).
 */
export function getExpiryInfo(rawDate?: string | null): ExpiryInfo {
  if (!rawDate) {
    return { daysRemaining: null, level: "none", dateStr: "" };
  }
  const dateStr = String(rawDate).split("T")[0].trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) {
    const parsed = new Date(rawDate);
    if (Number.isNaN(parsed.getTime())) {
      return { daysRemaining: null, level: "none", dateStr };
    }
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    parsed.setHours(0, 0, 0, 0);
    const diff = Math.round((parsed.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
    return { daysRemaining: diff, level: classifyDays(diff), dateStr };
  }

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const target = new Date(year, month - 1, day);
  target.setHours(0, 0, 0, 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  return {
    daysRemaining: diffDays,
    level: classifyDays(diffDays),
    dateStr,
  };
}

function classifyDays(diffDays: number): ExpiryLevel {
  if (diffDays < 0) return "expired";
  if (diffDays <= 15) return "critical";
  if (diffDays <= 60) return "warning";
  return "ok";
}

export function getExpiryBadgeClasses(level: ExpiryLevel): string {
  switch (level) {
    case "expired":
    case "critical":
      return "bg-red-100 text-red-700 border-red-200 hover:bg-red-100";
    case "warning":
      return "bg-amber-100 text-amber-800 border-amber-200 hover:bg-amber-100";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-100";
  }
}

export function getExpiryTooltipText(
  info: ExpiryInfo,
  t: (key: string) => string
): string | null {
  if (info.daysRemaining === null) return null;
  if (info.daysRemaining < 0) return t("expired");
  if (info.daysRemaining === 0) return t("expires_today");
  return t("days_left_count").replace("{count}", String(info.daysRemaining));
}

export function isStudentDocumentExpiringSoon(student: Student): boolean {
  const residencyInfo = getExpiryInfo(
    student.residency_expiry || (student as unknown as { iqomah_expiry?: string }).iqomah_expiry
  );
  const passportInfo = getExpiryInfo(student.passport_expiry);

  const residencyExpiring =
    residencyInfo.daysRemaining !== null && residencyInfo.daysRemaining <= 60;
  const passportExpiring =
    passportInfo.daysRemaining !== null && passportInfo.daysRemaining <= 60;

  return residencyExpiring || passportExpiring;
}

export function resolveStudentResidencyType(student: Student): "IQOMAH" | "STUDENT_VISA" {
  if (student.residency_type === "STUDENT_VISA") return "STUDENT_VISA";
  if (student.residency_type === "IQOMAH") return "IQOMAH";
  const num =
    student.residency_number ||
    (student as unknown as { iqomah_number?: string }).iqomah_number ||
    "";
  if (num.startsWith("3") || num.startsWith("4")) return "STUDENT_VISA";
  return "IQOMAH";
}

export function getStudentDisplayName(student: Student, lang: "ar" | "en"): string {
  if (lang === "ar") {
    return student.arabicName || student.full_name || student.englishName || "—";
  }
  return student.englishName || student.full_name || student.arabicName || "—";
}

export type StudentWATemplateType = "missing_docs" | "residency_expiry" | "office_visit";

export function buildStudentWAMessage(
  student: Student,
  template: StudentWATemplateType,
  lang: "ar" | "en"
): string {
  const name = getStudentDisplayName(student, lang);
  const residencyType = resolveStudentResidencyType(student);
  const expiryDate =
    getExpiryInfo(
      student.residency_expiry || (student as unknown as { iqomah_expiry?: string }).iqomah_expiry
    ).dateStr || "—";

  const missingPassport = !student.passport_file_id;
  const missingResidency = !student.residency_file_id;

  if (template === "missing_docs") {
    if (lang === "ar") {
      const missingParts: string[] = [];
      if (missingPassport) missingParts.push("جواز السفر");
      if (missingResidency) {
        missingParts.push(residencyType === "STUDENT_VISA" ? "التأشيرة التعليمية" : "الإقامة");
      }
      const docsLabel =
        missingParts.length > 0 ? missingParts.join(" و") : "جواز السفر والإقامة";
      return `السلام عليكم ورحمة الله وبركاته،\nالأخ الطالب ${name}،\n\nنود تذكيركم بضرورة استكمال رفع صور الوثائق المطلوبة (${docsLabel}) عبر بوابة السكن الجامعي في أقرب وقت ممكن لتحديث ملفكم.\n\nشكراً لتعاونكم،\nإدارة سكن الطلاب الدوليين — جامعة حائل.`;
    }
    const missingParts: string[] = [];
    if (missingPassport) missingParts.push("Passport");
    if (missingResidency) {
      missingParts.push(residencyType === "STUDENT_VISA" ? "Student Visa" : "Iqomah");
    }
    const docsLabel =
      missingParts.length > 0 ? missingParts.join(" & ") : "Passport / Iqomah";
    return `Assalamu Alaikum ${name},\n\nThis is a friendly reminder to complete uploading your required document scan(s) (${docsLabel}) on the UoH Dormitory Portal as soon as possible so we can keep your profile up to date.\n\nThank you for your cooperation,\nUoH International Dormitory Administration.`;
  }

  if (template === "residency_expiry") {
    if (lang === "ar") {
      const docTypeLabel =
        residencyType === "STUDENT_VISA" ? "التأشيرة التعليمية" : "الإقامة";
      return `السلام عليكم ورحمة الله وبركاته،\nالأخ الطالب ${name}،\n\nنود إشعاركم بأن صلاحية ${docTypeLabel} الخاصة بكم ستنتهي بتاريخ ${expiryDate}. نرجو المبادرة برفع طلب التجديد عبر بوابة السكن أو مراجعة إدارة السكن قبل انتهاء الصلاحية تفادياً لأي تأخير أو غرامات.\n\nتحياتنا،\nإدارة سكن الطلاب الدوليين — جامعة حائل.`;
    }
    const docTypeLabel =
      residencyType === "STUDENT_VISA" ? "Student Visa" : "Iqomah";
    return `Assalamu Alaikum ${name},\n\nPlease be reminded that your ${docTypeLabel} is set to expire on ${expiryDate}. Kindly submit a renewal request through the dormitory portal or visit the housing office before the expiry date to avoid any delays.\n\nBest regards,\nUoH International Dormitory Administration.`;
  }

  // office_visit
  if (lang === "ar") {
    return `السلام عليكم ورحمة الله وبركاته،\nالأخ الطالب ${name}،\n\nنرجو منكم التكرم بمراجعة مكتب إدارة السكن / مشرف السكن في أقرب وقت ممكن لأمر يخص ملفكم السكني.\n\nشكراً لتعاونكم،\nإدارة سكن الطلاب الدوليين — جامعة حائل.`;
  }
  return `Assalamu Alaikum ${name},\n\nYou are kindly requested to visit the Dormitory Management Office / Housing Supervisor at your earliest convenience regarding your housing file.\n\nThank you,\nUoH International Dormitory Administration.`;
}
