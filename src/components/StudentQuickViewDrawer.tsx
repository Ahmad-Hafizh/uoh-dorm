"use client";

import React from "react";
import {
  Phone,
  Mail,
  Copy,
  MessageCircle,
  Pencil,
  CheckCircle2,
  AlertCircle,
  Building2,
  MapPin,
  Globe,
  GraduationCap,
  Calendar,
  FileText,
  CreditCard,
  ShieldAlert,
  StickyNote,
  ChevronDown,
  FileWarning,
  Clock,
  UserCheck,
} from "lucide-react";
import { useI18n } from "@/context/I18nContext";
import { getCountryLabel } from "@/constants/countries";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FileThumb } from "@/components/FilePreview";
import { buildTelUrl, buildWhatsAppUrl, formatSaudiPhoneForWA } from "@/lib/phone";
import {
  buildStudentWAMessage,
  getExpiryBadgeClasses,
  getExpiryInfo,
  getExpiryTooltipText,
  resolveStudentResidencyType,
} from "@/lib/studentExpiry";
import type { Student } from "@/screens/Students";

interface StudentQuickViewDrawerProps {
  student: Student | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  getProgramDisplay: (val?: string) => string;
  onEdit: (student: Student) => void;
  onCopyPhone: (phone: string) => void;
}

export function StudentQuickViewDrawer({
  student,
  open,
  onOpenChange,
  getProgramDisplay,
  onEdit,
  onCopyPhone,
}: StudentQuickViewDrawerProps) {
  const { t, lang, dir } = useI18n();
  const isRtl = dir === "rtl";

  if (!student) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side={isRtl ? "left" : "right"}
          dir={isRtl ? "rtl" : "ltr"}
          className="w-full sm:max-w-lg"
        >
          <SheetHeader className="text-start">
            <SheetTitle>{t("student_details")}</SheetTitle>
            <SheetDescription>{t("no_data")}</SheetDescription>
          </SheetHeader>
        </SheetContent>
      </Sheet>
    );
  }

  const arabicName = student.arabicName || student.full_name || "—";
  const englishName = student.englishName || "";
  const isInside = (student.residenceStatus || "INSIDE_SAKAN") === "INSIDE_SAKAN";
  const isOnLeave = student.academicStatus === "ON_LEAVE";

  const waPhone = formatSaudiPhoneForWA(student.phone);
  const directWaUrl = buildWhatsAppUrl(student.phone);
  const telUrl = buildTelUrl(student.phone);

  const missingAnyDoc = !student.passport_file_id || !student.residency_file_id;
  const residencyType = resolveStudentResidencyType(student);
  const residencyNumber =
    student.residency_number ||
    (student as unknown as { iqomah_number?: string }).iqomah_number ||
    "—";
  const residencyExpiryInfo = getExpiryInfo(
    student.residency_expiry ||
      (student as unknown as { iqomah_expiry?: string }).iqomah_expiry
  );
  const passportExpiryInfo = getExpiryInfo(student.passport_expiry);

  const residencyTooltip = getExpiryTooltipText(residencyExpiryInfo, t);
  const passportTooltip = getExpiryTooltipText(passportExpiryInfo, t);
  const arrivalDateStr = student.arrivalDate
    ? String(student.arrivalDate).split("T")[0]
    : "";

  const waMissingDocsUrl = buildWhatsAppUrl(
    student.phone,
    buildStudentWAMessage(student, "missing_docs", lang)
  );
  const waResidencyExpiryUrl = buildWhatsAppUrl(
    student.phone,
    buildStudentWAMessage(student, "residency_expiry", lang)
  );
  const waOfficeVisitUrl = buildWhatsAppUrl(
    student.phone,
    buildStudentWAMessage(student, "office_visit", lang)
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={isRtl ? "left" : "right"}
        dir={isRtl ? "rtl" : "ltr"}
        className="w-full sm:max-w-lg flex flex-col p-0 gap-0 overflow-hidden"
        data-testid="student-quick-view-drawer"
      >
        {/* Header */}
        <div className="border-b border-slate-200 bg-slate-50/80 px-6 py-5 pe-12">
          <SheetHeader className="text-start space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <SheetTitle className="text-lg font-bold text-slate-900 leading-snug text-start">
                  {arabicName}
                </SheetTitle>
                {englishName && englishName !== arabicName && (
                  <SheetDescription className="text-sm text-slate-600 mt-0.5 text-start">
                    {englishName}
                  </SheetDescription>
                )}
              </div>
            </div>

            {student.universityId && (
              <div className="text-xs font-mono text-primary font-semibold flex items-center gap-1.5 pt-0.5">
                <span className="text-slate-500 font-sans font-normal">
                  {t("university_id")}:
                </span>
                <span dir="ltr" className="inline-block">
                  {student.universityId}
                </span>
              </div>
            )}

            {/* Status & Room Badges */}
            <div className="flex flex-wrap items-center gap-1.5 pt-2">
              {isOnLeave ? (
                <Badge className="bg-amber-600 hover:bg-amber-600 text-white gap-1 text-[11px]">
                  <AlertCircle className="h-3 w-3" />
                  {t("status_on_leave")}
                </Badge>
              ) : (
                <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white gap-1 text-[11px]">
                  <CheckCircle2 className="h-3 w-3" />
                  {t("status_active")}
                </Badge>
              )}

              {isInside ? (
                <Badge
                  variant="outline"
                  className="border-primary/30 text-primary bg-primary/5 gap-1 text-[11px]"
                >
                  <Building2 className="h-3 w-3" />
                  {t("inside_sakan")}
                  {student.room_number ? (
                    <span className="ms-1 font-semibold">
                      · {t("room")}{" "}
                      <span dir="ltr" className="inline-block font-mono">
                        {student.room_number}
                      </span>
                    </span>
                  ) : null}
                </Badge>
              ) : (
                <Badge
                  variant="outline"
                  className="border-sky-300 text-sky-800 bg-sky-50 gap-1 text-[11px]"
                >
                  <MapPin className="h-3 w-3" />
                  {t("outside_sakan")}
                </Badge>
              )}
            </div>
          </SheetHeader>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-start">
          {/* Quick Contact Bar */}
          <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Phone className="h-3.5 w-3.5 text-emerald-600" />
              {t("quick_contact")}
            </h3>

            <div className="grid gap-2 text-xs">
              <div className="flex items-center justify-between gap-2 py-1 border-b border-slate-100">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 opacity-70" />
                  {t("phone")}
                </span>
                <span
                  dir="ltr"
                  className="font-mono font-medium text-slate-900 inline-block"
                >
                  {student.phone || "—"}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 py-1">
                <span className="text-muted-foreground flex items-center gap-1.5">
                  <Mail className="h-3.5 w-3.5 opacity-70" />
                  {t("email")}
                </span>
                <span
                  dir="ltr"
                  className="font-mono text-slate-800 truncate max-w-[230px] inline-block"
                >
                  {student.email || t("no_email")}
                </span>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {waPhone && directWaUrl ? (
                <>
                  <Button
                    size="sm"
                    asChild
                    className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1.5 h-8 text-xs flex-1 min-w-[110px]"
                    data-testid="drawer-wa-direct"
                  >
                    <a
                      href={directWaUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>{t("send_whatsapp")}</span>
                    </a>
                  </Button>

                  <DropdownMenu dir={isRtl ? "rtl" : "ltr"}>
                    <DropdownMenuTrigger asChild>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 gap-1 h-8 px-2.5 text-xs"
                        title={t("quick_wa_templates")}
                        data-testid="drawer-wa-templates-btn"
                      >
                        <span>{t("quick_wa_templates")}</span>
                        <ChevronDown className="h-3.5 w-3.5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent
                      align={isRtl ? "start" : "end"}
                      className="w-64"
                    >
                      <DropdownMenuLabel className="text-xs text-start">
                        {t("quick_wa_templates")}
                      </DropdownMenuLabel>
                      <DropdownMenuSeparator />
                      {waMissingDocsUrl && (
                        <DropdownMenuItem asChild className="cursor-pointer">
                          <a
                            href={waMissingDocsUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-2 w-full"
                          >
                            <span className="flex items-center gap-2 text-xs">
                              <FileWarning className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                              <span>{t("tpl_missing_docs")}</span>
                            </span>
                            {missingAnyDoc && (
                              <Badge className="bg-red-100 text-red-700 border border-red-200 hover:bg-red-100 text-[10px] px-1.5 py-0 h-4 shrink-0">
                                {t("missing_badge")}
                              </Badge>
                            )}
                          </a>
                        </DropdownMenuItem>
                      )}
                      {waResidencyExpiryUrl && (
                        <DropdownMenuItem asChild className="cursor-pointer">
                          <a
                            href={waResidencyExpiryUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center justify-between gap-2 w-full"
                          >
                            <span className="flex items-center gap-2 text-xs">
                              <Clock className="h-3.5 w-3.5 text-red-600 shrink-0" />
                              <span>{t("tpl_residency_expiry")}</span>
                            </span>
                            {(residencyExpiryInfo.level === "expired" ||
                              residencyExpiryInfo.level === "critical" ||
                              residencyExpiryInfo.level === "warning") && (
                              <Badge
                                className={`text-[10px] px-1.5 py-0 h-4 shrink-0 border ${getExpiryBadgeClasses(
                                  residencyExpiryInfo.level
                                )}`}
                              >
                                {t("expiring_badge")}
                              </Badge>
                            )}
                          </a>
                        </DropdownMenuItem>
                      )}
                      {waOfficeVisitUrl && (
                        <DropdownMenuItem asChild className="cursor-pointer">
                          <a
                            href={waOfficeVisitUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-2 text-xs w-full"
                          >
                            <UserCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                            <span>{t("tpl_office_visit")}</span>
                          </a>
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>

                  {telUrl && (
                    <Button
                      size="sm"
                      variant="outline"
                      asChild
                      className="gap-1.5 h-8 text-xs"
                      data-testid="drawer-call-btn"
                    >
                      <a href={telUrl}>
                        <Phone className="h-3.5 w-3.5" />
                        <span>{t("call_phone")}</span>
                      </a>
                    </Button>
                  )}

                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onCopyPhone(student.phone)}
                    className="gap-1.5 h-8 text-xs"
                    data-testid="drawer-copy-phone-btn"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>{t("copy_phone")}</span>
                  </Button>
                </>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <span tabIndex={0} className="inline-flex">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled
                        className="gap-1.5 h-8 text-xs"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>{t("no_phone_number")}</span>
                      </Button>
                    </span>
                  </TooltipTrigger>
                  <TooltipContent dir={isRtl ? "rtl" : "ltr"}>
                    {t("no_phone_number")}
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          </section>

          {/* Academic & Residence Details */}
          <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <GraduationCap className="h-3.5 w-3.5 text-indigo-600" />
              {t("academic_info")} & {t("residence_info")}
            </h3>

            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-xs">
              <div>
                <dt className="text-muted-foreground flex items-center gap-1">
                  <Globe className="h-3 w-3 opacity-70" />
                  {t("nationality")}
                </dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {getCountryLabel(student.nationality, lang) || "—"}
                </dd>
              </div>

              <div>
                <dt className="text-muted-foreground flex items-center gap-1">
                  <Calendar className="h-3 w-3 opacity-70" />
                  {t("academic_year")}
                </dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  <span dir="ltr" className="inline-block font-mono">
                    {student.academicYear || student.academic_year || "—"}
                  </span>
                </dd>
              </div>

              <div className="col-span-2">
                <dt className="text-muted-foreground flex items-center gap-1">
                  <GraduationCap className="h-3 w-3 opacity-70" />
                  {t("program_study")}
                </dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {getProgramDisplay(student.programStudy || student.program)}
                </dd>
              </div>

              <div>
                <dt className="text-muted-foreground flex items-center gap-1">
                  {isInside ? (
                    <Building2 className="h-3 w-3 opacity-70" />
                  ) : (
                    <MapPin className="h-3 w-3 opacity-70" />
                  )}
                  {isInside ? t("room_number") : t("residence_address")}
                </dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {isInside ? (
                    student.room_number ? (
                      <span dir="ltr" className="inline-block font-mono">
                        {student.building
                          ? `${student.building}-${student.room_number}`
                          : student.room_number}
                      </span>
                    ) : (
                      "—"
                    )
                  ) : (
                    student.address || "—"
                  )}
                </dd>
              </div>

              <div>
                <dt className="text-muted-foreground flex items-center gap-1">
                  <Calendar className="h-3 w-3 opacity-70" />
                  {t("arrival_date")}
                </dt>
                <dd className="font-medium text-slate-900 mt-0.5">
                  {arrivalDateStr ? (
                    <span dir="ltr" className="inline-block font-mono">
                      {arrivalDateStr}
                    </span>
                  ) : (
                    "—"
                  )}
                </dd>
              </div>
            </dl>

            {student.adminNotes && (
              <div className="pt-2 border-t border-slate-100 text-xs">
                <div className="text-muted-foreground flex items-center gap-1 mb-1">
                  <StickyNote className="h-3 w-3 opacity-70" />
                  {t("admin_notes")}
                </div>
                <p className="text-slate-700 bg-slate-50 rounded-md p-2.5 border border-slate-100 whitespace-pre-wrap">
                  {student.adminNotes}
                </p>
              </div>
            )}
          </section>

          {/* Identity & Documents */}
          <section className="rounded-lg border border-slate-200 bg-white p-4 space-y-3.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <CreditCard className="h-3.5 w-3.5 text-blue-600" />
              {t("identity_and_documents")}
            </h3>

            {/* Passport Box */}
            <div className="rounded-md border border-slate-100 bg-slate-50/60 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-slate-500" />
                  {t("passport_document")}
                </span>
                {passportExpiryInfo.dateStr ? (
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className={`text-[11px] font-mono tabular-nums ${getExpiryBadgeClasses(
                        passportExpiryInfo.level
                      )}`}
                    >
                      <span dir="ltr" className="inline-block">
                        {passportExpiryInfo.dateStr}
                      </span>
                    </Badge>
                    {(passportExpiryInfo.level === "expired" ||
                      passportExpiryInfo.level === "critical" ||
                      passportExpiryInfo.level === "warning") &&
                      passportTooltip && (
                        <span
                          className={`text-[10px] font-medium ${
                            passportExpiryInfo.level === "warning"
                              ? "text-amber-700"
                              : "text-red-600"
                          }`}
                        >
                          ({passportTooltip})
                        </span>
                      )}
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">{t("col_passport_no")}</span>
                <span dir="ltr" className="font-mono font-medium text-slate-900">
                  {student.passport_number || "—"}
                </span>
              </div>
            </div>

            {/* Residency / Iqomah / Visa Box */}
            <div className="rounded-md border border-slate-100 bg-slate-50/60 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div className="flex items-center gap-1.5">
                  <ShieldAlert className="h-3.5 w-3.5 text-blue-600" />
                  <span className="text-xs font-semibold text-slate-800">
                    {t("residency_document")}
                  </span>
                  <Badge
                    variant="outline"
                    className={`text-[10px] px-1.5 py-0 h-4 ${
                      residencyType === "STUDENT_VISA"
                        ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                        : "border-blue-300 bg-blue-50 text-blue-700"
                    }`}
                  >
                    {residencyType === "STUDENT_VISA"
                      ? t("residency_student_visa")
                      : t("residency_iqomah")}
                  </Badge>
                </div>

                {residencyExpiryInfo.dateStr ? (
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant="outline"
                      className={`text-[11px] font-mono tabular-nums ${getExpiryBadgeClasses(
                        residencyExpiryInfo.level
                      )}`}
                    >
                      <span dir="ltr" className="inline-block">
                        {residencyExpiryInfo.dateStr}
                      </span>
                    </Badge>
                    {(residencyExpiryInfo.level === "expired" ||
                      residencyExpiryInfo.level === "critical" ||
                      residencyExpiryInfo.level === "warning") &&
                      residencyTooltip && (
                        <span
                          className={`text-[10px] font-medium ${
                            residencyExpiryInfo.level === "warning"
                              ? "text-amber-700"
                              : "text-red-600"
                          }`}
                        >
                          ({residencyTooltip})
                        </span>
                      )}
                  </div>
                ) : (
                  <span className="text-xs text-muted-foreground">—</span>
                )}
              </div>

              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">
                  {t("residency_number_label")}
                </span>
                <span dir="ltr" className="font-mono font-medium text-slate-900">
                  {residencyNumber}
                </span>
              </div>
            </div>

            {/* Uploaded Document Scans Preview */}
            <div className="pt-1 space-y-2">
              <div className="text-xs font-medium text-slate-700">
                {t("uploaded_documents")}
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div className="rounded-md border border-slate-200 p-2.5 flex flex-col gap-1.5 bg-white">
                  <span className="text-[11px] text-muted-foreground">
                    {t("passport_file")}
                  </span>
                  {student.passport_file_id ? (
                    <FileThumb
                      fileId={student.passport_file_id}
                      label={t("passport")}
                      testid={`drawer-passport-${student.id}`}
                    />
                  ) : (
                    <Badge
                      variant="outline"
                      className="w-fit text-[10px] border-red-200 bg-red-50 text-red-700"
                    >
                      {t("not_uploaded")}
                    </Badge>
                  )}
                </div>

                <div className="rounded-md border border-slate-200 p-2.5 flex flex-col gap-1.5 bg-white">
                  <span className="text-[11px] text-muted-foreground">
                    {t("residency_scan")}
                  </span>
                  {student.residency_file_id ? (
                    <FileThumb
                      fileId={student.residency_file_id}
                      label={
                        residencyType === "STUDENT_VISA"
                          ? t("residency_student_visa")
                          : t("residency_iqomah")
                      }
                      testid={`drawer-residency-${student.id}`}
                    />
                  ) : (
                    <Badge
                      variant="outline"
                      className="w-fit text-[10px] border-red-200 bg-red-50 text-red-700"
                    >
                      {t("not_uploaded")}
                    </Badge>
                  )}
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Footer */}
        <SheetFooter className="border-t border-slate-200 bg-slate-50/80 px-6 py-3.5 flex flex-row items-center justify-end gap-2 sm:space-x-0">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onOpenChange(false)}
          >
            {t("close")}
          </Button>
          <Button
            type="button"
            size="sm"
            className="gap-1.5"
            onClick={() => {
              onOpenChange(false);
              onEdit(student);
            }}
            data-testid="drawer-edit-profile-btn"
          >
            <Pencil className="h-3.5 w-3.5" />
            <span>{t("edit_profile")}</span>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
