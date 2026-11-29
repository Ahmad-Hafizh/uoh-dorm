"use client";

import React, { useEffect, useState } from "react";
import axios from "axios";
import { Sliders, Eye, Building } from "lucide-react";
import { toast } from "sonner";
import { api, formatApiError } from "@/lib/api";
import { useI18n } from "@/context/I18nContext";
import { cn } from "@/lib/utils";
import FileUpload, { fileDownloadUrl } from "@/components/FileUpload";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  DEFAULT_SYSTEM_SETTINGS,
  type SystemSettingData,
} from "@/components/StudentPrintDocument";

interface PrintSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  systemSettings: SystemSettingData;
  onSaved: (updated: SystemSettingData) => void;
}

export function PrintSettingsDialog({
  open,
  onOpenChange,
  systemSettings,
  onSaved,
}: PrintSettingsDialogProps) {
  const { t, lang } = useI18n();

  const [printSettingsTab, setPrintSettingsTab] = useState<"editor" | "preview">("editor");
  const [printLayoutStyle, setPrintLayoutStyle] = useState<"standard" | "custom_image">("standard");
  const [printLetterheadUrl, setPrintLetterheadUrl] = useState<string | null>(null);
  const [printLogoUrl, setPrintLogoUrl] = useState<string | null>(null);
  const [printHeaderTitleAr, setPrintHeaderTitleAr] = useState(
    DEFAULT_SYSTEM_SETTINGS.print_header_title_ar || ""
  );
  const [printHeaderSubtitleAr, setPrintHeaderSubtitleAr] = useState(
    DEFAULT_SYSTEM_SETTINGS.print_header_subtitle_ar || ""
  );
  const [printHeaderTitleEn, setPrintHeaderTitleEn] = useState(
    DEFAULT_SYSTEM_SETTINGS.print_header_title_en || ""
  );
  const [printHeaderSubtitleEn, setPrintHeaderSubtitleEn] = useState(
    DEFAULT_SYSTEM_SETTINGS.print_header_subtitle_en || ""
  );
  const [printSignatureName, setPrintSignatureName] = useState(
    DEFAULT_SYSTEM_SETTINGS.print_signature_name || ""
  );
  const [printFooterText, setPrintFooterText] = useState("");
  const [saving, setSaving] = useState(false);

  // Sync local form fields whenever dialog opens
  useEffect(() => {
    if (!open) return;
    setPrintLayoutStyle(
      (systemSettings.print_layout_style as "standard" | "custom_image") || "standard"
    );
    setPrintLetterheadUrl(systemSettings.print_letterhead_url || null);
    setPrintLogoUrl(systemSettings.print_logo_url || null);
    setPrintHeaderTitleAr(
      systemSettings.print_header_title_ar ??
        (DEFAULT_SYSTEM_SETTINGS.print_header_title_ar || "")
    );
    setPrintHeaderSubtitleAr(
      systemSettings.print_header_subtitle_ar ??
        (DEFAULT_SYSTEM_SETTINGS.print_header_subtitle_ar || "")
    );
    setPrintHeaderTitleEn(
      systemSettings.print_header_title_en ??
        (DEFAULT_SYSTEM_SETTINGS.print_header_title_en || "")
    );
    setPrintHeaderSubtitleEn(
      systemSettings.print_header_subtitle_en ??
        (DEFAULT_SYSTEM_SETTINGS.print_header_subtitle_en || "")
    );
    setPrintSignatureName(
      systemSettings.print_signature_name ??
        (DEFAULT_SYSTEM_SETTINGS.print_signature_name || "")
    );
    setPrintFooterText(systemSettings.print_footer_text || "");
    setPrintSettingsTab("editor");
  }, [open, systemSettings]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload = {
        print_layout_style: printLayoutStyle,
        print_letterhead_url: printLetterheadUrl || null,
        print_logo_url: printLogoUrl || null,
        print_header_title_ar: printHeaderTitleAr.trim() || null,
        print_header_subtitle_ar: printHeaderSubtitleAr.trim() || null,
        print_header_title_en: printHeaderTitleEn.trim() || null,
        print_header_subtitle_en: printHeaderSubtitleEn.trim() || null,
        print_signature_name: printSignatureName.trim() || null,
        print_footer_text: printFooterText.trim() || null,
      };
      const res = await api.patch("/settings/system", payload);
      const updated: SystemSettingData = res.data
        ? { ...systemSettings, ...res.data }
        : { ...systemSettings, ...payload };
      onSaved(updated);
      toast.success(t("print_settings_saved"));
      onOpenChange(false);
    } catch (e) {
      toast.error(
        formatApiError(
          axios.isAxiosError(e) ? e.response?.data?.detail : undefined
        )
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-w-4xl max-h-[92vh] flex flex-col p-4 sm:p-6"
        data-testid="print-settings-dialog"
      >
        <DialogHeader className="shrink-0 pb-2">
          <DialogTitle className="flex items-center gap-2 text-lg">
            <Sliders className="h-5 w-5 text-primary" />
            <span>{t("print_settings")}</span>
          </DialogTitle>
        </DialogHeader>

        <Tabs
          value={printSettingsTab}
          onValueChange={(v) => setPrintSettingsTab(v as "editor" | "preview")}
          className="flex-1 overflow-hidden flex flex-col"
        >
          <TabsList className="grid grid-cols-2 mb-4 shrink-0">
            <TabsTrigger
              value="editor"
              className="gap-2"
              data-testid="tab-editor-trigger"
            >
              <Sliders className="h-4 w-4" />
              <span>{t("tab_editor")}</span>
            </TabsTrigger>
            <TabsTrigger
              value="preview"
              className="gap-2"
              data-testid="tab-preview-trigger"
            >
              <Eye className="h-4 w-4" />
              <span>{t("tab_preview")}</span>
            </TabsTrigger>
          </TabsList>

          {/* TAB CONTENT: EDITOR */}
          <TabsContent
            value="editor"
            className="flex-1 overflow-y-auto pr-1 space-y-5 focus-visible:ring-0 mt-0"
            data-testid="tab-editor-content"
          >
            {/* Header Style Radio Selector */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3">
              <div>
                <Label className="text-sm font-bold text-slate-800">
                  {t("print_header_type")}
                </Label>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {lang === "ar"
                    ? "اختر ما إذا كنت ترغب في استخدام ترويسة نظامية ديناميكية أو رفع صورة بنر كاملة"
                    : "Choose whether to use dynamic text & university logo or upload a full letterhead banner image"}
                </p>
              </div>

              <RadioGroup
                value={printLayoutStyle}
                onValueChange={(val) =>
                  setPrintLayoutStyle(val as "standard" | "custom_image")
                }
                className="grid grid-cols-1 sm:grid-cols-2 gap-3"
              >
                <div
                  onClick={() => setPrintLayoutStyle("standard")}
                  className={cn(
                    "flex items-start gap-3 rounded-lg border p-3.5 cursor-pointer transition-colors bg-white",
                    printLayoutStyle === "standard"
                      ? "border-primary bg-primary/5 shadow-sm ring-1 ring-primary/20"
                      : "border-slate-200 hover:border-slate-300"
                  )}
                >
                  <RadioGroupItem
                    value="standard"
                    id="ps_opt_standard"
                    className="mt-1 shrink-0"
                  />
                  <label
                    htmlFor="ps_opt_standard"
                    className="cursor-pointer space-y-1 block"
                  >
                    <span className="font-semibold text-sm text-slate-900 block">
                      {t("print_style_standard")}
                    </span>
                    <span className="text-xs text-muted-foreground block leading-relaxed">
                      {t("print_style_standard_desc")}
                    </span>
                  </label>
                </div>

                <div
                  onClick={() => setPrintLayoutStyle("custom_image")}
                  className={cn(
                    "flex items-start gap-3 rounded-lg border p-3.5 cursor-pointer transition-colors bg-white",
                    printLayoutStyle === "custom_image"
                      ? "border-primary bg-primary/5 shadow-sm ring-1 ring-primary/20"
                      : "border-slate-200 hover:border-slate-300"
                  )}
                >
                  <RadioGroupItem
                    value="custom_image"
                    id="ps_opt_custom_image"
                    className="mt-1 shrink-0"
                  />
                  <label
                    htmlFor="ps_opt_custom_image"
                    className="cursor-pointer space-y-1 block"
                  >
                    <span className="font-semibold text-sm text-slate-900 block">
                      {t("print_style_custom_image")}
                    </span>
                    <span className="text-xs text-muted-foreground block leading-relaxed">
                      {t("print_style_custom_image_desc")}
                    </span>
                  </label>
                </div>
              </RadioGroup>
            </div>

            {/* Conditional Inputs based on Header Style */}
            {printLayoutStyle === "custom_image" ? (
              <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                <Label className="flex items-center gap-1.5 font-bold text-sm text-slate-800">
                  <Building className="h-4 w-4 text-primary" />
                  <span>{t("print_letterhead_image")}</span>
                </Label>
                <p className="text-xs text-muted-foreground">
                  {lang === "ar"
                    ? "قم برفع صورة كليشة كاملة تتضمن شعار الجامعة والترويسة (PNG أو JPG عالي الدقة)."
                    : "Upload a full pre-designed letterhead banner image containing the university logo & headers (high-res PNG or JPG)."}
                </p>
                <FileUpload
                  kind="letterhead"
                  value={printLetterheadUrl}
                  onChange={setPrintLetterheadUrl}
                  label={t("print_letterhead_image")}
                  accept="image/*"
                />
                {printLetterheadUrl && (
                  <div className="rounded border border-slate-200 p-2 bg-slate-50 mt-2">
                    <span className="text-[10px] text-muted-foreground block mb-1">
                      {lang === "ar" ? "معاينة الصورة المرفوعة:" : "Uploaded image preview:"}
                    </span>
                    <img
                      src={fileDownloadUrl(printLetterheadUrl)}
                      alt="Letterhead Preview"
                      className="max-h-24 max-w-full object-contain mx-auto"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {/* Center Logo Upload */}
                <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Label className="flex items-center gap-1.5 font-bold text-sm text-slate-800">
                      <Building className="h-4 w-4 text-primary" />
                      <span>{t("print_logo_label")}</span>
                    </Label>
                    <span className="text-[11px] text-muted-foreground">
                      {t("print_logo_hint")}
                    </span>
                  </div>
                  <FileUpload
                    kind="logo"
                    value={printLogoUrl}
                    onChange={setPrintLogoUrl}
                    label={t("print_logo_label")}
                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  />
                  {printLogoUrl && (
                    <div className="flex items-center gap-3 rounded border border-slate-200 p-2 bg-slate-50 mt-2">
                      <img
                        src={fileDownloadUrl(printLogoUrl)}
                        alt="Logo Preview"
                        className="w-12 h-12 object-contain rounded border bg-white p-1"
                      />
                      <div className="text-xs text-slate-600">
                        <span className="font-semibold block text-slate-800">
                          {lang === "ar" ? "تم اختيار الشعار" : "Logo selected"}
                        </span>
                        <span>
                          {lang === "ar"
                            ? "سيظهر في وسط ترويسة الصفحة الرسمية"
                            : "Will appear in the center of the official letterhead"}
                        </span>
                      </div>
                    </div>
                  )}
                </div>

                {/* Two Columns: Arabic & English Headers */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {/* Arabic Right Header */}
                  <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                    <div className="border-b border-slate-100 pb-2 text-start">
                      <Label className="font-bold text-sm text-slate-800 block">
                        {t("print_header_arabic")}
                      </Label>
                      <span className="text-[11px] text-muted-foreground block">
                        {t("print_header_arabic_desc")}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-start">
                      <Label className="text-xs font-semibold text-slate-700 block">
                        {t("print_header_title_ar_label")}
                      </Label>
                      <Input
                        value={printHeaderTitleAr}
                        onChange={(e) => setPrintHeaderTitleAr(e.target.value)}
                        placeholder="المملكة العربية السعودية"
                        className="font-arabic text-sm text-right"
                        dir="rtl"
                      />
                    </div>

                    <div className="space-y-1.5 text-start">
                      <Label className="text-xs font-semibold text-slate-700 block">
                        {t("print_header_subtitle_ar_label")}
                      </Label>
                      <Textarea
                        rows={3}
                        value={printHeaderSubtitleAr}
                        onChange={(e) => setPrintHeaderSubtitleAr(e.target.value)}
                        placeholder={
                          "وزارة التعليم\nجامعة حائل\nعمادة شؤون الطلاب · إدارة الإسكان الطلابي"
                        }
                        className="font-arabic text-xs text-right leading-relaxed"
                        dir="rtl"
                      />
                      <span className="text-[10px] text-muted-foreground block">
                        {t("print_header_subtitle_hint")}
                      </span>
                    </div>
                  </div>

                  {/* English Left Header */}
                  <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
                    <div className="border-b border-slate-100 pb-2 text-start">
                      <Label className="font-bold text-sm text-slate-800 block">
                        {t("print_header_english")}
                      </Label>
                      <span className="text-[11px] text-muted-foreground block">
                        {t("print_header_english_desc")}
                      </span>
                    </div>

                    <div className="space-y-1.5 text-start">
                      <Label className="text-xs font-semibold text-slate-700 block">
                        {t("print_header_title_en_label")}
                      </Label>
                      <Input
                        value={printHeaderTitleEn}
                        onChange={(e) => setPrintHeaderTitleEn(e.target.value)}
                        placeholder="Kingdom of Saudi Arabia"
                        className="text-sm text-left"
                        dir="ltr"
                      />
                    </div>

                    <div className="space-y-1.5 text-start">
                      <Label className="text-xs font-semibold text-slate-700 block">
                        {t("print_header_subtitle_en_label")}
                      </Label>
                      <Textarea
                        rows={3}
                        value={printHeaderSubtitleEn}
                        onChange={(e) => setPrintHeaderSubtitleEn(e.target.value)}
                        placeholder={
                          "Ministry of Education\nUniversity of Hail\nDeanship of Student Affairs · Housing Admin"
                        }
                        className="text-xs text-left leading-relaxed"
                        dir="ltr"
                      />
                      <span className="text-[10px] text-muted-foreground block">
                        {t("print_header_subtitle_hint")}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Signature Area Customization */}
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-4">
              <div>
                <h4 className="text-sm font-bold text-slate-800">
                  {t("print_signature_section")}
                </h4>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {lang === "ar"
                    ? "تخصيص أسماء ومسميات الاعتماد والتواقيع الرسمية أسفل التقارير والكشوفات المطبوعة"
                    : "Customize supervisor signature name and footer text printed across official documents and student tables"}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-700">
                    {t("print_applicant_label")}
                  </Label>
                  <Input
                    value={lang === "ar" ? "توقيع الطالب / المعد" : "Applicant / Prepared By"}
                    disabled
                    className="bg-slate-100/80 text-slate-500 text-xs cursor-not-allowed"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-700">
                    {t("print_signature_name_label")}
                  </Label>
                  <Input
                    value={printSignatureName}
                    onChange={(e) => setPrintSignatureName(e.target.value)}
                    placeholder="د. فهد الشمري (مشرف الإسكان)"
                    className="text-xs bg-white"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold text-slate-700">
                    {t("print_stamp_label")}
                  </Label>
                  <Input
                    value={lang === "ar" ? "الختم الرسمي والتاريخ" : "Official Stamp & Date"}
                    disabled
                    className="bg-slate-100/80 text-slate-500 text-xs cursor-not-allowed"
                  />
                </div>
              </div>

              {/* Optional Footer Text */}
              <div className="pt-3 border-t border-slate-200 space-y-1.5">
                <Label className="text-xs font-semibold text-slate-700">
                  {t("print_footer_text_label")}
                </Label>
                <Textarea
                  rows={2}
                  placeholder={t("print_footer_text_placeholder")}
                  value={printFooterText}
                  onChange={(e) => setPrintFooterText(e.target.value)}
                  className="text-xs bg-white"
                />
              </div>
            </div>
          </TabsContent>

          {/* TAB CONTENT: PREVIEW */}
          <TabsContent
            value="preview"
            className="flex-1 overflow-y-auto pr-1 focus-visible:ring-0 mt-0"
            data-testid="tab-preview-content"
          >
            <div className="bg-slate-200/70 p-4 sm:p-6 rounded-lg flex flex-col items-center justify-center">
              <div className="mb-3 text-center">
                <span className="text-xs font-bold text-slate-700 block">
                  {t("print_preview_title")}
                </span>
                <span className="text-[11px] text-slate-500 block">
                  {t("print_preview_hint")}
                </span>
              </div>

              {/* Simulated A4 Paper */}
              <div
                className="w-full max-w-[640px] aspect-[1/1.414] bg-white shadow-2xl border border-slate-300 rounded p-6 sm:p-8 text-black flex flex-col justify-between text-[11px] select-none transition-all"
                dir="rtl"
              >
                {/* Top Area: Letterhead Header */}
                <div>
                  {printLayoutStyle === "custom_image" ? (
                    <div className="border-b-2 border-slate-900 pb-3 mb-4 text-center">
                      {printLetterheadUrl ? (
                        <img
                          src={fileDownloadUrl(printLetterheadUrl)}
                          alt="Letterhead Preview"
                          className="w-full max-h-20 object-contain mx-auto"
                        />
                      ) : (
                        <div className="h-16 flex items-center justify-center border-2 border-dashed border-slate-300 rounded text-slate-400 text-xs">
                          لم يتم رفع صورة الكليشة بعد (قم برفعها في تبويب المحرر)
                        </div>
                      )}
                      <div className="text-center mt-2">
                        <h2 className="text-xs font-extrabold uppercase tracking-wide underline decoration-1 underline-offset-2">
                          استمارة طلب وثيقة / كشف رسمي
                        </h2>
                        <div className="text-[9px] font-bold text-slate-700 uppercase tracking-widest mt-0.5">
                          Official University Housing Document
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="border-b-2 border-slate-900 pb-3 mb-4">
                      <div className="flex items-center justify-between gap-2">
                        {/* Arabic Right Header */}
                        <div className="text-right space-y-0.5 max-w-[38%]">
                          <div className="text-xs font-bold font-arabic leading-tight">
                            {printHeaderTitleAr || "المملكة العربية السعودية"}
                          </div>
                          {(
                            printHeaderSubtitleAr ||
                            "وزارة التعليم\nجامعة حائل\nعمادة شؤون الطلاب · إدارة الإسكان الطلابي"
                          )
                            .split("\n")
                            .filter(Boolean)
                            .map((line, idx) => (
                              <div
                                key={idx}
                                className="text-[10px] font-semibold font-arabic leading-tight text-slate-800"
                              >
                                {line}
                              </div>
                            ))}
                        </div>

                        {/* Center Logo */}
                        <div className="text-center px-2 shrink-0">
                          {printLogoUrl ? (
                            <img
                              src={fileDownloadUrl(printLogoUrl)}
                              alt="University Logo"
                              className="w-12 h-12 object-contain mx-auto"
                            />
                          ) : (
                            <div className="w-12 h-12 mx-auto rounded-full border-2 border-slate-800 flex items-center justify-center font-bold text-xs text-slate-900">
                              UoH
                            </div>
                          )}
                          <div className="text-[8px] font-bold uppercase tracking-wider text-slate-700 mt-0.5">
                            University of Hail
                          </div>
                        </div>

                        {/* English Left Header */}
                        <div className="text-left space-y-0.5 max-w-[38%]" dir="ltr">
                          <div className="text-xs font-bold leading-tight">
                            {printHeaderTitleEn || "Kingdom of Saudi Arabia"}
                          </div>
                          {(
                            printHeaderSubtitleEn ||
                            "Ministry of Education\nUniversity of Hail\nDeanship of Student Affairs · Housing Admin"
                          )
                            .split("\n")
                            .filter(Boolean)
                            .map((line, idx) => (
                              <div
                                key={idx}
                                className="text-[10px] font-semibold leading-tight text-slate-800"
                              >
                                {line}
                              </div>
                            ))}
                        </div>
                      </div>

                      <div className="text-center mt-3">
                        <h2 className="text-xs font-extrabold uppercase tracking-wide underline decoration-1 underline-offset-2">
                          استمارة طلب وثيقة / كشف رسمي
                        </h2>
                        <div className="text-[9px] font-bold text-slate-700 uppercase tracking-widest mt-0.5">
                          Official University Housing Document
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Sample Body Placeholder */}
                  <div className="mb-3">
                    <table className="w-full border-collapse border border-slate-300 text-[9px]">
                      <thead className="bg-slate-100">
                        <tr>
                          <th className="border border-slate-300 px-1.5 py-1 text-center w-8">#</th>
                          <th className="border border-slate-300 px-1.5 py-1 text-right">
                            اسم الطالب (Name)
                          </th>
                          <th className="border border-slate-300 px-1.5 py-1 text-center">
                            الرقم الجامعي (ID)
                          </th>
                          <th className="border border-slate-300 px-1.5 py-1 text-center">
                            الغرفة (Room)
                          </th>
                          <th className="border border-slate-300 px-1.5 py-1 text-center w-24">
                            التوقيع
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        <tr>
                          <td className="border border-slate-300 px-1.5 py-2 text-center font-mono">1</td>
                          <td className="border border-slate-300 px-1.5 py-2">
                            عبدالرحمن محمد الشمري
                          </td>
                          <td className="border border-slate-300 px-1.5 py-2 text-center font-mono">
                            441100234
                          </td>
                          <td className="border border-slate-300 px-1.5 py-2 text-center">101</td>
                          <td className="border border-slate-300 px-1.5 py-2" />
                        </tr>
                        <tr className="bg-slate-50/50">
                          <td className="border border-slate-300 px-1.5 py-2 text-center font-mono">2</td>
                          <td className="border border-slate-300 px-1.5 py-2">
                            أحمد يوسف الحربي
                          </td>
                          <td className="border border-slate-300 px-1.5 py-2 text-center font-mono">
                            441100512
                          </td>
                          <td className="border border-slate-300 px-1.5 py-2 text-center">102</td>
                          <td className="border border-slate-300 px-1.5 py-2" />
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Signature Area & Footer */}
                <div>
                  <div className="border-t-2 border-slate-800 pt-3">
                    <div className="grid grid-cols-3 gap-3 text-center text-[9px]">
                      <div className="space-y-6">
                        <div className="font-semibold">
                          توقيع الطالب / المعد
                          <span className="block text-[8px] text-slate-500 font-normal">
                            (Applicant / Prepared By)
                          </span>
                        </div>
                        <div className="border-b border-slate-400 mx-3" />
                        <div className="text-[8px] text-slate-600">
                          ...........................
                        </div>
                      </div>

                      <div className="space-y-6">
                        <div className="font-semibold">
                          مشرف الإسكان / شؤون الجوازات
                          <span className="block text-[8px] text-slate-500 font-normal">
                            (Housing Supervisor)
                          </span>
                        </div>
                        <div className="border-b border-slate-400 mx-3" />
                        <div className="text-[8px] font-semibold text-slate-800">
                          {printSignatureName ? (
                            <span>الاسم والتوقيع: {printSignatureName}</span>
                          ) : (
                            <span>الاسم والتوقيع: ...........................</span>
                          )}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <div className="font-semibold">
                          الختم الرسمي والتاريخ
                          <span className="block text-[8px] text-slate-500 font-normal">
                            (Official Stamp)
                          </span>
                        </div>
                        <div className="w-14 h-14 mx-auto rounded-full border border-dashed border-slate-400 flex items-center justify-center text-[8px] text-slate-400">
                          ختم الإدارة
                        </div>
                      </div>
                    </div>
                  </div>

                  {printFooterText && (
                    <div className="mt-3 pt-1 border-t border-slate-200 text-center text-[8px] text-slate-500 italic">
                      {printFooterText}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="shrink-0 pt-3 border-t border-slate-100 flex items-center justify-between sm:justify-between w-full">
          <div className="text-xs text-muted-foreground hidden sm:block">
            {printSettingsTab === "editor" ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPrintSettingsTab("preview")}
                className="text-xs gap-1 text-primary hover:text-primary"
              >
                <Eye className="h-3.5 w-3.5" />
                <span>{t("tab_preview")}</span>
              </Button>
            ) : (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setPrintSettingsTab("editor")}
                className="text-xs gap-1 text-primary hover:text-primary"
              >
                <Sliders className="h-3.5 w-3.5" />
                <span>{t("tab_editor")}</span>
              </Button>
            )}
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {t("cancel")}
            </Button>
            <Button
              type="button"
              disabled={saving}
              onClick={handleSave}
              data-testid="print-settings-save"
            >
              {saving ? "…" : t("save")}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default PrintSettingsDialog;
