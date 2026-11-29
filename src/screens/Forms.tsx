"use client";

import axios from "axios";
import { useEffect, useState, useMemo, useCallback } from "react";
import { api, API, formatApiError } from "@/lib/api";
import { formatSaudiPhoneForWA } from "@/lib/phone";
import { useI18n } from "@/context/I18nContext";
import { useAuth } from "@/context/AuthContext";
import { useNotifications } from "@/context/NotificationsContext";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Plus,
  ClipboardList,
  Trash2,
  Pencil,
  MessageSquare,
  MessageCircle,
  Check,
  X,
  GripVertical,
  FileEdit,
  Download,
  Copy,
  Clock,
  AlertTriangle,
  BarChart3,
  ListFilter,
  ExternalLink,
  ArrowUp,
  ArrowDown,
  Search,
  Eye,
  Wrench,
  Users,
  UserX,
  Printer,
  LayoutGrid,
  Table2,
  Phone,
  ClipboardCopy,
  RotateCcw,
  Megaphone,
  Lock,
  Unlock,
  CheckCircle2,
  FileUp,
  DoorOpen,
  Hash,
} from "lucide-react";
import {
  PieChart,
  Pie,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
  Cell,
} from "recharts";
import { toast } from "sonner";
import FileUpload from "@/components/FileUpload";
import { FileViewButton } from "@/components/FilePreview";
import {
  DEFAULT_SYSTEM_SETTINGS,
  type SystemSettingData,
} from "@/components/StudentPrintDocument";
import {
  FormReportPrintDocument,
  type PrintQuestionSummary,
} from "@/components/FormReportPrintDocument";

export type QuestionType =
  | "text"
  | "textarea"
  | "single_choice"
  | "multi_choice"
  | "dropdown"
  | "number"
  | "date"
  | "time"
  | "file";

export type AnnouncementCategory =
  | "GENERAL"
  | "TRANSPORT"
  | "EVENT"
  | "IMMIGRATION"
  | "URGENT";

export interface Question {
  id: string;
  label: string;
  type: QuestionType;
  required: boolean;
  is_required?: boolean;
  options?: string[] | null;
  order_index?: number;
  order?: number;
}

export interface FormRecord {
  id: string;
  title: string;
  description: string;
  is_active: boolean;
  closes_at?: string | null;
  is_closed?: boolean;
  max_responses?: number | null;
  auto_announce?: boolean;
  announcement_category?: AnnouncementCategory | string;
  questions: Question[];
  response_count: number;
  my_submitted?: boolean;
}

type Answer = string | string[];

export interface FormResponse {
  id: string;
  form_id?: string;
  user_id?: string;
  user_name: string;
  name_ar?: string | null;
  name_en?: string | null;
  university_id?: string | null;
  room_number?: string | null;
  phone?: string | null;
  submitted_at: string;
  updated_at: string | null;
  answers: Record<string, Answer>;
}

export interface NonResponder {
  id: string;
  user_id: string;
  name_ar: string;
  name_en: string;
  university_id: string;
  room_number: string;
  phone: string;
}

type BuilderQuestion = Omit<Question, "options"> & {
  options: string[];
  optionsRaw: string;
};

const QUESTION_TYPES: QuestionType[] = [
  "text",
  "textarea",
  "single_choice",
  "multi_choice",
  "dropdown",
  "number",
  "date",
  "time",
  "file",
];

const ANNOUNCEMENT_CATEGORIES: { value: AnnouncementCategory; labelKey: string }[] = [
  { value: "GENERAL", labelKey: "cat_general" },
  { value: "TRANSPORT", labelKey: "cat_transport" },
  { value: "EVENT", labelKey: "cat_event" },
  { value: "IMMIGRATION", labelKey: "cat_immigration" },
  { value: "URGENT", labelKey: "cat_urgent" },
];

const CHART_COLORS = [
  "#2563EB",
  "#0284C7",
  "#0D9488",
  "#16A34A",
  "#D97706",
  "#7C3AED",
  "#DB2777",
  "#475569",
];

function uid() {
  return "q_" + Math.random().toString(36).slice(2, 10);
}

function toDatetimeLocal(iso?: string | null): string {
  if (!iso) return "";
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    const YYYY = d.getFullYear();
    const MM = pad(d.getMonth() + 1);
    const DD = pad(d.getDate());
    const hh = pad(d.getHours());
    const mm = pad(d.getMinutes());
    return `${YYYY}-${MM}-${DD}T${hh}:${mm}`;
  } catch {
    return "";
  }
}

function isFormQuotaReached(f: FormRecord): boolean {
  return Boolean(
    typeof f.max_responses === "number" &&
      f.max_responses > 0 &&
      (f.response_count || 0) >= f.max_responses
  );
}

function isFormEffectivelyClosed(f: FormRecord): boolean {
  if (!f.is_active) return true;
  if (f.is_closed) return true;
  if (f.closes_at && new Date(f.closes_at).getTime() < Date.now()) return true;
  if (isFormQuotaReached(f)) return true;
  return false;
}

function formatQuestionCount(
  count: number,
  lang: "ar" | "en",
  t: (key: string) => string
): string {
  if (lang === "ar") {
    if (count === 1) return `1 ${t("question_singular")}`;
    if (count === 2) return "سؤالان";
    if (count >= 3 && count <= 10) return `${count} ${t("question_plural")}`;
    return `${count} ${t("question_singular")}`;
  }
  return `${count} ${count === 1 ? t("question_singular") : t("question_plural")}`;
}

function formatResponseCount(
  count: number,
  maxResponses: number | null | undefined,
  lang: "ar" | "en",
  t: (key: string) => string
): string {
  if (typeof maxResponses === "number" && maxResponses > 0) {
    if (lang === "ar") {
      return `${count} / ${maxResponses} ${t("response_singular")}`;
    }
    return `${count} / ${maxResponses} ${t("response_plural")}`;
  }
  if (lang === "ar") {
    if (count === 1) return `1 ${t("response_singular")}`;
    if (count === 2) return "ردان";
    if (count >= 3 && count <= 10) return `${count} ${t("response_plural")}`;
    return `${count} ${t("response_singular")}`;
  }
  return `${count} ${count === 1 ? t("response_singular") : t("response_plural")}`;
}

export default function Forms() {
  const { t, lang } = useI18n();
  const { user } = useAuth();
  const { refresh: refreshNotifications } = useNotifications();
  const isStaff = !!user && (user.role === "admin" || user.role === "staff");

  const [rows, setRows] = useState<FormRecord[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "closed">("all");
  const [openBuilder, setOpenBuilder] = useState(false);
  const [editing, setEditing] = useState<FormRecord | null>(null);
  const [cloneSource, setCloneSource] = useState<FormRecord | null>(null);
  const [openFill, setOpenFill] = useState<FormRecord | null>(null);
  const [openResponses, setOpenResponses] = useState<FormRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<FormRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [systemSettings, setSystemSettings] = useState<SystemSettingData>(
    DEFAULT_SYSTEM_SETTINGS
  );

  const load = useCallback(async () => {
    try {
      const res = await api.get("/forms");
      setRows(res.data);
      refreshNotifications();
    } catch (e) {
      toast.error(
        formatApiError(axios.isAxiosError(e) ? e.response?.data?.detail : undefined)
      );
    }
  }, [refreshNotifications]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!isStaff) return;
    api
      .get("/settings/system")
      .then((res) => {
        if (res.data) {
          setSystemSettings({ ...DEFAULT_SYSTEM_SETTINGS, ...res.data });
        }
      })
      .catch(() => {});
  }, [isStaff]);

  useEffect(() => {
    if (typeof window === "undefined" || rows.length === 0) return;
    const formId = new URLSearchParams(window.location.search).get("formId");
    if (!formId) return;
    const target = rows.find((f) => f.id === formId);
    if (target) {
      if (isStaff) {
        setOpenResponses(target);
      } else {
        const closed = isFormEffectivelyClosed(target);
        if (!closed) {
          setOpenFill(target);
        }
      }
    }
  }, [rows, isStaff]);

  // Keep openResponses synced with updated form metadata (e.g. response_count)
  useEffect(() => {
    if (!openResponses) return;
    const updated = rows.find((r) => r.id === openResponses.id);
    if (updated && updated.response_count !== openResponses.response_count) {
      setOpenResponses(updated);
    }
  }, [rows, openResponses]);

  const statusCounts = useMemo(() => {
    let active = 0;
    let closed = 0;
    for (const f of rows) {
      if (isFormEffectivelyClosed(f)) closed++;
      else active++;
    }
    return { all: rows.length, active, closed };
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return rows.filter((f) => {
      const closed = isFormEffectivelyClosed(f);
      if (statusFilter === "active" && closed) return false;
      if (statusFilter === "closed" && !closed) return false;
      if (q) {
        const matchTitle = (f.title || "").toLowerCase().includes(q);
        const matchDesc = (f.description || "").toLowerCase().includes(q);
        if (!matchTitle && !matchDesc) return false;
      }
      return true;
    });
  }, [rows, searchQuery, statusFilter]);

  const openNew = () => {
    setEditing(null);
    setCloneSource(null);
    setOpenBuilder(true);
  };

  const openEdit = (f: FormRecord) => {
    setEditing(f);
    setCloneSource(null);
    setOpenBuilder(true);
  };

  const openClone = (f: FormRecord) => {
    setEditing(null);
    setCloneSource(f);
    setOpenBuilder(true);
  };

  const confirmDeleteForm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/forms/${deleteTarget.id}`);
      toast.success(t("form_deleted"));
      setDeleteTarget(null);
      load();
    } catch (e) {
      toast.error(
        formatApiError(axios.isAxiosError(e) ? e.response?.data?.detail : undefined)
      );
    } finally {
      setDeleting(false);
    }
  };

  const toggleActive = async (f: FormRecord) => {
    try {
      await api.patch(`/forms/${f.id}`, { is_active: !f.is_active });
      toast.success(t("form_status_updated"));
      load();
    } catch (e) {
      toast.error(
        formatApiError(axios.isAxiosError(e) ? e.response?.data?.detail : undefined)
      );
    }
  };

  return (
    <TooltipProvider delayDuration={200}>
      <>
        <div className="space-y-6 print:hidden" data-testid="forms-page">
          {/* Header */}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900">
                {t("forms")}
              </h1>
              <p className="text-muted-foreground mt-1 text-sm tabular-nums">
                {rows.length} {t("forms").toLowerCase()}
              </p>
            </div>
            {isStaff && (
              <Button onClick={openNew} className="gap-2" data-testid="new-form-btn">
                <Plus className="h-4 w-4" /> {t("new_form")}
              </Button>
            )}
          </div>

          {/* Search Bar & Status Filter Tabs */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3.5 bg-white rounded-lg border border-slate-200 shadow-sm">
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t("search_forms")}
                className="ps-9 pe-8 h-9 text-sm"
                data-testid="search-forms-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute end-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-slate-900"
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <Tabs
              value={statusFilter}
              onValueChange={(v) => setStatusFilter(v as "all" | "active" | "closed")}
              className="w-full sm:w-auto"
            >
              <TabsList className="grid grid-cols-3 w-full sm:w-auto bg-slate-100 h-9">
                <TabsTrigger
                  value="all"
                  className="text-xs px-3 gap-1.5"
                  data-testid="filter-forms-all"
                >
                  <span>{t("all")}</span>
                  <span className="text-[10px] opacity-75 tabular-nums">
                    ({statusCounts.all})
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="active"
                  className="text-xs px-3 gap-1.5"
                  data-testid="filter-forms-active"
                >
                  <span>{t("form_active")}</span>
                  <span className="text-[10px] opacity-75 tabular-nums">
                    ({statusCounts.active})
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="closed"
                  className="text-xs px-3 gap-1.5"
                  data-testid="filter-forms-closed"
                >
                  <span>{t("form_closed")}</span>
                  <span className="text-[10px] opacity-75 tabular-nums">
                    ({statusCounts.closed})
                  </span>
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {/* Forms Grid */}
          <div className="grid gap-4 md:grid-cols-2">
            {filteredRows.length === 0 && (
              <Card className="p-10 border-slate-200 text-center text-muted-foreground border-dashed col-span-full">
                <ClipboardList className="h-8 w-8 mx-auto mb-2 opacity-50" />
                {rows.length === 0 ? t("no_data") : t("no_matching_forms")}
              </Card>
            )}
            {filteredRows.map((f) => {
              const quotaFull = isFormQuotaReached(f);
              const isClosed = isFormEffectivelyClosed(f);
              const studentCanEdit =
                !isStaff &&
                Boolean(f.my_submitted) &&
                f.is_active &&
                !(f.closes_at && new Date(f.closes_at).getTime() < Date.now());
              const studentDisabled = isClosed && !studentCanEdit;

              return (
                <Card
                  key={f.id}
                  className={`p-5 border-slate-200 hover:border-primary/40 transition-colors flex flex-col justify-between ${
                    isClosed ? "opacity-80 bg-slate-50/50" : ""
                  }`}
                  data-testid={`form-card-${f.id}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        {!f.is_active ? (
                          <Badge className="bg-slate-100 text-slate-700 hover:bg-slate-100 text-[10px]">
                            {t("form_closed")}
                          </Badge>
                        ) : isClosed ? (
                          <Badge variant="destructive" className="text-[10px]">
                            {quotaFull ? t("quota_full") : t("form_closed")}
                          </Badge>
                        ) : (
                          <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 text-[10px]">
                            {t("form_active")}
                          </Badge>
                        )}

                        {f.my_submitted && (
                          <Badge className="bg-primary/10 text-primary hover:bg-primary/15 text-[10px] gap-1">
                            <Check className="h-3 w-3" />
                            {t("submitted")}
                          </Badge>
                        )}

                        {f.closes_at && (
                          <Badge
                            variant="outline"
                            className="text-[10px] gap-1 font-mono text-muted-foreground"
                          >
                            <Clock className="h-3 w-3" />
                            {new Date(f.closes_at).toLocaleDateString(
                              lang === "ar" ? "ar-SA" : "en-US",
                              {
                                month: "short",
                                day: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              }
                            )}
                          </Badge>
                        )}
                      </div>

                      <h3 className="text-lg font-semibold mt-2 text-slate-900">
                        {f.title}
                      </h3>
                      {f.description && (
                        <p className="text-sm text-slate-600 mt-1.5 leading-relaxed line-clamp-2">
                          {f.description}
                        </p>
                      )}
                      <div className="text-xs text-muted-foreground mt-2.5 tabular-nums flex items-center flex-wrap gap-2">
                        <span>
                          {formatQuestionCount(f.questions?.length || 0, lang, t)}
                        </span>
                        <span>·</span>
                        <span
                          className={
                            quotaFull ? "text-destructive font-semibold" : ""
                          }
                        >
                          {formatResponseCount(
                            f.response_count || 0,
                            f.max_responses,
                            lang,
                            t
                          )}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer Actions */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                    {!isStaff && (
                      <Button
                        size="sm"
                        disabled={studentDisabled}
                        onClick={() => setOpenFill(f)}
                        className="gap-1.5"
                        data-testid={`fill-form-${f.id}`}
                      >
                        <FileEdit className="h-3.5 w-3.5" />
                        {studentDisabled
                          ? quotaFull
                            ? t("quota_full")
                            : t("form_closed")
                          : f.my_submitted
                          ? t("edit_response")
                          : t("fill_form")}
                      </Button>
                    )}

                    {isStaff && (
                      <>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setOpenResponses(f)}
                          className="gap-1.5 me-auto"
                          data-testid={`view-responses-${f.id}`}
                        >
                          <MessageSquare className="h-3.5 w-3.5" />
                          <span>{t("view_responses")}</span>
                          <Badge
                            variant="secondary"
                            className="ms-0.5 px-1.5 py-0 text-[10px] tabular-nums"
                          >
                            {f.response_count || 0}
                          </Badge>
                        </Button>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-slate-600 hover:text-primary"
                              onClick={() => openClone(f)}
                              data-testid={`clone-form-${f.id}`}
                              aria-label={t("clone_form")}
                            >
                              <Copy className="h-3.5 w-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{t("clone_form")}</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-slate-600 hover:text-primary"
                              onClick={() => openEdit(f)}
                              data-testid={`edit-form-${f.id}`}
                              aria-label={t("edit_form")}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{t("edit_form")}</TooltipContent>
                        </Tooltip>

                        <Tooltip>
                          <TooltipTrigger asChild>
                            <Button
                              size="icon"
                              variant="ghost"
                              className={`h-8 w-8 ${
                                f.is_active
                                  ? "text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                                  : "text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                              }`}
                              onClick={() => toggleActive(f)}
                              data-testid={`toggle-form-${f.id}`}
                              aria-label={
                                f.is_active ? t("close_form") : t("reopen_form")
                              }
                            >
                              {f.is_active ? (
                                <Lock className="h-3.5 w-3.5" />
                              ) : (
                                <Unlock className="h-3.5 w-3.5" />
                              )}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>
                            {f.is_active ? t("close_form") : t("reopen_form")}
                          </TooltipContent>
                        </Tooltip>

                        {user && user.role === "admin" && (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8 text-destructive hover:text-destructive hover:bg-red-50"
                                onClick={() => setDeleteTarget(f)}
                                data-testid={`delete-form-${f.id}`}
                                aria-label={t("delete_form")}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </TooltipTrigger>
                            <TooltipContent>{t("delete_form")}</TooltipContent>
                          </Tooltip>
                        )}
                      </>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </div>

        {/* Form Builder Modal */}
        {openBuilder && (
          <FormBuilder
            open={openBuilder}
            onOpenChange={(o) => {
              setOpenBuilder(o);
              if (!o) {
                setEditing(null);
                setCloneSource(null);
              }
            }}
            initial={editing}
            cloneSource={cloneSource}
            onSaved={() => {
              setOpenBuilder(false);
              setEditing(null);
              setCloneSource(null);
              load();
            }}
          />
        )}

        {/* Student Fill Modal */}
        {openFill && (
          <FormFill
            form={openFill}
            onClose={() => setOpenFill(null)}
            onSubmitted={() => {
              setOpenFill(null);
              load();
            }}
          />
        )}

        {/* Responses Modal + A4 Print Root (mounted outside print:hidden wrapper) */}
        {openResponses && (
          <FormResponses
            form={openResponses}
            systemSettings={systemSettings}
            staffName={user ? user.name : undefined}
            onClose={() => setOpenResponses(null)}
            onResponsesChanged={load}
          />
        )}

        {/* Delete Form Confirmation Dialog */}
        <Dialog
          open={Boolean(deleteTarget)}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
        >
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-destructive">
                <AlertTriangle className="h-5 w-5" />
                <span>{t("delete_form")}</span>
              </DialogTitle>
              <DialogDescription className="pt-1">
                {t("delete_form_confirm")}
                {deleteTarget && (
                  <span className="block font-semibold text-slate-900 mt-2">
                    &ldquo;{deleteTarget.title}&rdquo;
                  </span>
                )}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
              >
                {t("cancel")}
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={confirmDeleteForm}
                disabled={deleting}
                data-testid="confirm-delete-form-btn"
              >
                {deleting ? "…" : t("delete")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </>
    </TooltipProvider>
  );
}

// ─── FormBuilder Modal ────────────────────────────────────────────────────────
function FormBuilder({
  open,
  onOpenChange,
  initial,
  cloneSource,
  onSaved,
}: {
  open: boolean;
  onOpenChange(open: boolean): void;
  initial: FormRecord | null;
  cloneSource?: FormRecord | null;
  onSaved(): void;
}) {
  const { t, lang } = useI18n();
  const isEdit = Boolean(initial);
  const isClone = Boolean(!initial && cloneSource);
  const source = initial || cloneSource || null;

  const [activeTab, setActiveTab] = useState<"builder" | "preview">("builder");
  const [title, setTitle] = useState(() => {
    if (initial) return initial.title || "";
    if (cloneSource) {
      return `${cloneSource.title} (${lang === "ar" ? "نسخة" : "Copy"})`;
    }
    return "";
  });
  const [description, setDescription] = useState(source?.description || "");
  const [isActive, setIsActive] = useState(
    initial ? initial.is_active : true
  );
  const [closesAt, setClosesAt] = useState(
    initial ? toDatetimeLocal(initial.closes_at) : ""
  );
  const [maxResponses, setMaxResponses] = useState(
    source?.max_responses ? String(source.max_responses) : ""
  );
  // Default auto_announce: ON for brand-new form, OFF when cloning
  const [autoAnnounce, setAutoAnnounce] = useState<boolean>(() => {
    if (initial) return initial.auto_announce ?? true;
    if (cloneSource) return false;
    return true;
  });
  const [announcementCategory, setAnnouncementCategory] =
    useState<AnnouncementCategory>(
      (source?.announcement_category as AnnouncementCategory) || "GENERAL"
    );

  const [questions, setQuestions] = useState<BuilderQuestion[]>(() => {
    if (!source?.questions?.length) return [];
    return source.questions.map((q, idx) => {
      const opts = q.options || [];
      return {
        ...q,
        id: isClone ? uid() : q.id,
        is_required: Boolean(q.is_required || q.required),
        required: Boolean(q.is_required || q.required),
        options: [...opts],
        optionsRaw: opts.join("\n"),
        order_index: idx,
      };
    });
  });

  // HTML5 Drag & Drop state
  const [draggedIdx, setDraggedIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);

  // Interactive preview answers state (ephemeral, never saved)
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, Answer>>({});
  const [saving, setSaving] = useState(false);

  const addQ = () =>
    setQuestions((prev) => [
      ...prev,
      {
        id: uid(),
        label: "",
        type: "text",
        required: false,
        is_required: false,
        options: [],
        optionsRaw: "",
        order_index: prev.length,
      },
    ]);

  const rmQ = (idx: number) =>
    setQuestions((prev) => prev.filter((_, i) => i !== idx));

  const updQ = (idx: number, patch: Partial<BuilderQuestion>) =>
    setQuestions((prev) =>
      prev.map((q, i) => (i === idx ? { ...q, ...patch } : q))
    );

  const duplicateQ = (idx: number) => {
    setQuestions((prev) => {
      const target = prev[idx];
      if (!target) return prev;
      const copy: BuilderQuestion = {
        ...target,
        id: uid(),
        options: [...(target.options || [])],
        optionsRaw: target.optionsRaw,
      };
      const next = [...prev];
      next.splice(idx + 1, 0, copy);
      return next;
    });
  };

  const moveQ = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= questions.length || fromIdx === toIdx) return;
    setQuestions((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, idx: number) => {
    setDraggedIdx(idx);
    e.dataTransfer.effectAllowed = "move";
    try {
      e.dataTransfer.setData("text/plain", String(idx));
    } catch {
      // Ignore Safari/sandbox quirks
    }
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>, idx: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverIdx !== idx) {
      setDragOverIdx(idx);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>, targetIdx: number) => {
    e.preventDefault();
    if (draggedIdx !== null && draggedIdx !== targetIdx) {
      moveQ(draggedIdx, targetIdx);
    }
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  const handleDragEnd = () => {
    setDraggedIdx(null);
    setDragOverIdx(null);
  };

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!title.trim()) {
      setActiveTab("builder");
      toast.error(`${t("question_required")}: ${t("form_title")}`);
      return;
    }
    if (questions.length === 0) {
      setActiveTab("builder");
      toast.error(t("no_questions"));
      return;
    }
    for (let i = 0; i < questions.length; i++) {
      const q = questions[i];
      if (!q.label.trim()) {
        setActiveTab("builder");
        toast.error(`${t("question_required")}: ${t("question_label")} #${i + 1}`);
        return;
      }
      const needsOpts =
        q.type === "single_choice" ||
        q.type === "multi_choice" ||
        q.type === "dropdown";
      if (needsOpts) {
        const cleaned = q.optionsRaw
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean);
        if (cleaned.length === 0) {
          setActiveTab("builder");
          toast.error(`${t("question_options")} — #${i + 1}`);
          return;
        }
      }
    }

    const parsedMax =
      maxResponses.trim() !== "" ? Number.parseInt(maxResponses.trim(), 10) : null;
    if (parsedMax !== null && (!Number.isFinite(parsedMax) || parsedMax < 1)) {
      setActiveTab("builder");
      toast.error(`${t("max_responses")} >= 1`);
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: title.trim(),
        description,
        is_active: isActive,
        closes_at: closesAt ? new Date(closesAt).toISOString() : null,
        max_responses: parsedMax,
        auto_announce: autoAnnounce,
        announcement_category: announcementCategory,
        questions: questions.map((q, idx) => {
          const needsOpts =
            q.type === "single_choice" ||
            q.type === "multi_choice" ||
            q.type === "dropdown";
          const cleanedOptions = needsOpts
            ? q.optionsRaw
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean)
            : null;
          return {
            id: q.id,
            label: q.label.trim(),
            type: q.type,
            is_required: Boolean(q.is_required || q.required),
            required: Boolean(q.is_required || q.required),
            options: cleanedOptions,
            order_index: idx,
            order: idx,
          };
        }),
      };
      if (initial) await api.patch(`/forms/${initial.id}`, payload);
      else await api.post("/forms", payload);
      toast.success(isClone ? t("form_cloned") : t("form_saved"));
      onSaved();
    } catch (err) {
      toast.error(
        formatApiError(
          axios.isAxiosError(err) ? err.response?.data?.detail : undefined
        )
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl w-[95vw] max-h-[90vh] flex flex-col overflow-hidden p-0 gap-0">
        <DialogHeader className="px-6 pt-5 pb-3 border-b border-slate-200 shrink-0">
          <DialogTitle>
            {isEdit
              ? t("edit_form")
              : isClone
              ? t("clone_form_title")
              : t("new_form")}
          </DialogTitle>
        </DialogHeader>

        <form
          onSubmit={submit}
          className="flex-1 flex flex-col min-h-0 overflow-hidden"
          data-testid="form-builder"
        >
          <Tabs
            value={activeTab}
            onValueChange={(v) => setActiveTab(v as "builder" | "preview")}
            className="flex-1 flex flex-col min-h-0 overflow-hidden"
          >
            {/* Top Tabs Bar: Builder vs Preview */}
            <div className="px-6 py-2.5 bg-slate-50/70 border-b border-slate-200 shrink-0">
              <TabsList className="grid w-full max-w-xs grid-cols-2 bg-slate-200/70 h-9">
                <TabsTrigger
                  value="builder"
                  className="gap-1.5 text-xs"
                  data-testid="builder-tab-trigger"
                >
                  <Wrench className="h-3.5 w-3.5" />
                  <span>{t("builder_tab")}</span>
                </TabsTrigger>
                <TabsTrigger
                  value="preview"
                  className="gap-1.5 text-xs"
                  data-testid="preview-tab-trigger"
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{t("preview_tab")}</span>
                </TabsTrigger>
              </TabsList>
            </div>

            {/* ── TAB 1: BUILDER ── */}
            <TabsContent
              value="builder"
              className="flex-1 overflow-y-auto px-6 py-5 space-y-5 mt-0"
            >
              <div className="space-y-1.5">
                <Label>{t("form_title")}</Label>
                <Input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  data-testid="form-title-input"
                />
              </div>

              <div className="space-y-1.5">
                <Label>{t("form_description")}</Label>
                <Textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              {/* Form Settings Grid: Active, Deadline + Clear X, Max Responses */}
              <div className="grid gap-4 sm:grid-cols-2 pt-3 border-t border-slate-100">
                {/* Active Toggle */}
                <div className="flex items-center justify-between rounded-md border border-slate-200 px-3 py-2.5 bg-slate-50/50 sm:col-span-2">
                  <Label htmlFor="active" className="cursor-pointer text-sm font-medium">
                    {t("form_active")}
                  </Label>
                  <Switch
                    id="active"
                    checked={isActive}
                    onCheckedChange={setIsActive}
                  />
                </div>

                {/* Deadline / Closes At + Clear (X) button */}
                <div className="space-y-1.5">
                  <Label
                    htmlFor="closes_at"
                    className="text-xs font-medium flex items-center gap-1.5"
                  >
                    <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                    {t("form_deadline")}
                  </Label>
                  <div className="flex items-center gap-1.5">
                    <Input
                      id="closes_at"
                      type="datetime-local"
                      value={closesAt}
                      onChange={(e) => setClosesAt(e.target.value)}
                      className="text-xs flex-1"
                      data-testid="form-deadline-input"
                    />
                    {closesAt && (
                      <Tooltip>
                        <TooltipTrigger asChild>
                          <Button
                            type="button"
                            size="icon"
                            variant="outline"
                            onClick={() => setClosesAt("")}
                            className="h-9 w-9 shrink-0 text-slate-500 hover:text-destructive hover:border-destructive/40"
                            data-testid="clear-deadline-btn"
                            aria-label={t("clear_deadline")}
                          >
                            <X className="h-4 w-4" />
                          </Button>
                        </TooltipTrigger>
                        <TooltipContent>{t("clear_deadline")}</TooltipContent>
                      </Tooltip>
                    )}
                  </div>
                </div>

                {/* Max Responses Quota */}
                <div className="space-y-1.5">
                  <Label
                    htmlFor="max_responses"
                    className="text-xs font-medium flex items-center gap-1.5"
                  >
                    <Users className="h-3.5 w-3.5 text-muted-foreground" />
                    {t("max_responses")}
                  </Label>
                  <Input
                    id="max_responses"
                    type="number"
                    min={1}
                    step={1}
                    placeholder={t("unlimited")}
                    value={maxResponses}
                    onChange={(e) => setMaxResponses(e.target.value)}
                    className="text-xs"
                    data-testid="form-max-responses-input"
                  />
                </div>
              </div>

              {/* Auto-Announcement Control (Only when creating a new form / clone) */}
              {!isEdit && (
                <div className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="space-y-0.5">
                      <Label
                        htmlFor="auto_announce"
                        className="text-sm font-medium flex items-center gap-1.5 cursor-pointer"
                      >
                        <Megaphone className="h-4 w-4 text-primary" />
                        <span>{t("auto_announce")}</span>
                      </Label>
                      <p className="text-[11px] text-muted-foreground">
                        {t("auto_announce_desc")}
                      </p>
                    </div>
                    <Switch
                      id="auto_announce"
                      checked={autoAnnounce}
                      onCheckedChange={setAutoAnnounce}
                      data-testid="auto-announce-switch"
                    />
                  </div>

                  {autoAnnounce && (
                    <div className="pt-2 border-t border-slate-200/70 space-y-1.5">
                      <Label className="text-xs font-medium">
                        {t("announcement_category")}
                      </Label>
                      <Select
                        value={announcementCategory}
                        onValueChange={(v) =>
                          setAnnouncementCategory(v as AnnouncementCategory)
                        }
                      >
                        <SelectTrigger
                          className="bg-white h-9 text-xs"
                          data-testid="announcement-category-select"
                        >
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ANNOUNCEMENT_CATEGORIES.map((cat) => (
                            <SelectItem key={cat.value} value={cat.value}>
                              {t(cat.labelKey)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                </div>
              )}

              {/* Question Builder List */}
              <div className="pt-3 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-semibold">
                    {t("form_questions")} ({questions.length})
                  </Label>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={addQ}
                    className="gap-1.5"
                    data-testid="add-question-btn"
                  >
                    <Plus className="h-3.5 w-3.5" /> {t("add_question")}
                  </Button>
                </div>

                {questions.length === 0 && (
                  <div className="text-center text-sm text-muted-foreground py-8 rounded-md border border-dashed border-slate-200">
                    {t("no_questions")}
                  </div>
                )}

                {questions.map((q, idx) => {
                  const needsOptions =
                    q.type === "single_choice" ||
                    q.type === "multi_choice" ||
                    q.type === "dropdown";
                  const isDragging = draggedIdx === idx;
                  const isDropTarget =
                    dragOverIdx === idx &&
                    draggedIdx !== null &&
                    draggedIdx !== idx;
                  const dropAbove = isDropTarget && draggedIdx! > idx;
                  const dropBelow = isDropTarget && draggedIdx! < idx;

                  return (
                    <div key={q.id} className="relative">
                      {/* Blue Drop Indicator Above */}
                      {dropAbove && (
                        <div className="h-1 bg-primary rounded-full mb-1.5 shadow-sm transition-all" />
                      )}

                      <Card
                        draggable
                        onDragStart={(e) => handleDragStart(e, idx)}
                        onDragOver={(e) => handleDragOver(e, idx)}
                        onDrop={(e) => handleDrop(e, idx)}
                        onDragEnd={handleDragEnd}
                        className={`p-4 bg-slate-50 border-slate-200 transition-all ${
                          isDragging ? "opacity-50 ring-2 ring-primary/40" : ""
                        } ${
                          isDropTarget
                            ? "border-primary/60 bg-primary/[0.03]"
                            : ""
                        }`}
                        data-testid={`question-item-${idx}`}
                      >
                        {/* Question Card Header: Grip, Number, Move Up/Down, Duplicate, Delete */}
                        <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-slate-200/70">
                          <div className="flex items-center gap-2">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <span
                                  className="cursor-grab active:cursor-grabbing text-slate-400 hover:text-primary p-0.5 rounded"
                                  data-testid={`drag-handle-${idx}`}
                                >
                                  <GripVertical className="h-4 w-4" />
                                </span>
                              </TooltipTrigger>
                              <TooltipContent>
                                {t("drag_to_reorder")}
                              </TooltipContent>
                            </Tooltip>
                            <Badge
                              variant="secondary"
                              className="text-[11px] font-mono px-2 py-0"
                            >
                              #{idx + 1}
                            </Badge>
                          </div>

                          <div className="flex items-center gap-1">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  disabled={idx === 0}
                                  onClick={() => moveQ(idx, idx - 1)}
                                  className="h-7 w-7 text-slate-600 hover:text-primary"
                                  data-testid={`move-up-q-${idx}`}
                                  aria-label={t("move_up")}
                                >
                                  <ArrowUp className="h-3.5 w-3.5" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>{t("move_up")}</TooltipContent>
                            </Tooltip>

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  disabled={idx === questions.length - 1}
                                  onClick={() => moveQ(idx, idx + 1)}
                                  className="h-7 w-7 text-slate-600 hover:text-primary"
                                  data-testid={`move-down-q-${idx}`}
                                  aria-label={t("move_down")}
                                >
                                  <ArrowDown className="h-3.5 w-3.5" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>{t("move_down")}</TooltipContent>
                            </Tooltip>

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => duplicateQ(idx)}
                                  className="h-7 w-7 text-slate-600 hover:text-primary"
                                  data-testid={`duplicate-q-${idx}`}
                                  aria-label={t("duplicate_question")}
                                >
                                  <Copy className="h-3.5 w-3.5" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>
                                {t("duplicate_question")}
                              </TooltipContent>
                            </Tooltip>

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => rmQ(idx)}
                                  className="h-7 w-7 text-destructive hover:text-destructive hover:bg-red-50"
                                  data-testid={`delete-q-${idx}`}
                                  aria-label={t("delete")}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>{t("delete")}</TooltipContent>
                            </Tooltip>
                          </div>
                        </div>

                        {/* Question Body */}
                        <div className="space-y-3">
                          <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
                            <div className="space-y-1.5">
                              <Label className="text-xs">
                                {t("question_label")}
                              </Label>
                              <Input
                                required
                                draggable={false}
                                value={q.label}
                                onChange={(e) =>
                                  updQ(idx, { label: e.target.value })
                                }
                                className="bg-white"
                              />
                            </div>
                            <div className="space-y-1.5">
                              <Label className="text-xs">
                                {t("question_type")}
                              </Label>
                              <Select
                                value={q.type}
                                onValueChange={(v) =>
                                  updQ(idx, { type: v as QuestionType })
                                }
                              >
                                <SelectTrigger className="bg-white">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {QUESTION_TYPES.map((qt) => (
                                    <SelectItem key={qt} value={qt}>
                                      {t(`q_${qt}`)}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>

                          {needsOptions && (
                            <div className="space-y-1.5">
                              <Label className="text-xs">
                                {t("question_options")}
                              </Label>
                              <Textarea
                                rows={3}
                                draggable={false}
                                className="bg-white"
                                placeholder={t("one_option_per_line")}
                                value={q.optionsRaw}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  updQ(idx, {
                                    optionsRaw: raw,
                                    options: raw
                                      .split("\n")
                                      .map((s) => s.trim())
                                      .filter(Boolean),
                                  });
                                }}
                              />
                            </div>
                          )}

                          <div className="flex items-center gap-2 pt-1">
                            <Switch
                              checked={Boolean(q.is_required || q.required)}
                              onCheckedChange={(v) =>
                                updQ(idx, { required: v, is_required: v })
                              }
                              id={`req-${q.id}`}
                            />
                            <Label
                              htmlFor={`req-${q.id}`}
                              className="text-xs cursor-pointer"
                            >
                              {t("question_required")}
                            </Label>
                          </div>
                        </div>
                      </Card>

                      {/* Blue Drop Indicator Below */}
                      {dropBelow && (
                        <div className="h-1 bg-primary rounded-full mt-1.5 shadow-sm transition-all" />
                      )}
                    </div>
                  );
                })}
              </div>
            </TabsContent>

            {/* ── TAB 2: LIVE STUDENT PREVIEW ── */}
            <TabsContent
              value="preview"
              className="flex-1 overflow-y-auto px-6 py-5 mt-0 bg-slate-50/70"
              data-testid="form-builder-preview"
            >
              <div className="max-w-xl mx-auto space-y-4">
                <div className="flex items-center gap-2 rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-xs text-sky-900">
                  <Eye className="h-4 w-4 shrink-0 text-sky-600" />
                  <span>{t("preview_notice")}</span>
                </div>

                <Card className="p-6 bg-white border-slate-200 shadow-sm space-y-5">
                  <div className="space-y-1.5 border-b border-slate-100 pb-4">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge
                        className={
                          isActive
                            ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-100 text-[10px]"
                            : "bg-slate-100 text-slate-700 hover:bg-slate-100 text-[10px]"
                        }
                      >
                        {isActive ? t("form_active") : t("form_closed")}
                      </Badge>
                      {maxResponses.trim() && (
                        <Badge variant="outline" className="text-[10px] gap-1">
                          <Users className="h-3 w-3" />
                          {t("max_responses")}: {maxResponses}
                        </Badge>
                      )}
                    </div>
                    <h3 className="text-xl font-bold text-slate-900">
                      {title.trim() || t("form_untitled")}
                    </h3>
                    {description.trim() && (
                      <p className="text-sm text-muted-foreground leading-relaxed">
                        {description}
                      </p>
                    )}
                    {closesAt && (
                      <div className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-md mt-2">
                        <Clock className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {t("form_deadline")}:{" "}
                          {new Date(closesAt).toLocaleString(
                            lang === "ar" ? "ar-SA" : "en-US"
                          )}
                        </span>
                      </div>
                    )}
                  </div>

                  {questions.length === 0 ? (
                    <div className="text-center text-sm text-muted-foreground py-8 border border-dashed border-slate-200 rounded-md">
                      {t("no_questions")}
                    </div>
                  ) : (
                    <div className="space-y-5">
                      {questions.map((q, idx) => {
                        const isReq = Boolean(q.is_required || q.required);
                        const val = previewAnswers[q.id];
                        const strVal = typeof val === "string" ? val : "";
                        const opts = q.optionsRaw
                          .split("\n")
                          .map((s) => s.trim())
                          .filter(Boolean);

                        return (
                          <div key={q.id} className="space-y-2">
                            <Label className="text-sm font-medium">
                              <span className="text-muted-foreground me-1.5">
                                {idx + 1}.
                              </span>
                              {q.label.trim() || `${t("question_label")} #${idx + 1}`}
                              {isReq && (
                                <span className="text-destructive ms-1">*</span>
                              )}
                            </Label>

                            {q.type === "text" && (
                              <Input
                                value={strVal}
                                onChange={(e) =>
                                  setPreviewAnswers((p) => ({
                                    ...p,
                                    [q.id]: e.target.value,
                                  }))
                                }
                              />
                            )}
                            {q.type === "textarea" && (
                              <Textarea
                                rows={3}
                                value={strVal}
                                onChange={(e) =>
                                  setPreviewAnswers((p) => ({
                                    ...p,
                                    [q.id]: e.target.value,
                                  }))
                                }
                              />
                            )}
                            {q.type === "number" && (
                              <Input
                                type="number"
                                value={strVal}
                                onChange={(e) =>
                                  setPreviewAnswers((p) => ({
                                    ...p,
                                    [q.id]: e.target.value,
                                  }))
                                }
                              />
                            )}
                            {q.type === "date" && (
                              <Input
                                type="date"
                                value={strVal}
                                onChange={(e) =>
                                  setPreviewAnswers((p) => ({
                                    ...p,
                                    [q.id]: e.target.value,
                                  }))
                                }
                              />
                            )}
                            {q.type === "time" && (
                              <Input
                                type="time"
                                value={strVal}
                                onChange={(e) =>
                                  setPreviewAnswers((p) => ({
                                    ...p,
                                    [q.id]: e.target.value,
                                  }))
                                }
                              />
                            )}
                            {q.type === "dropdown" && (
                              <Select
                                value={strVal}
                                onValueChange={(v) =>
                                  setPreviewAnswers((p) => ({ ...p, [q.id]: v }))
                                }
                              >
                                <SelectTrigger className="w-full bg-white">
                                  <SelectValue
                                    placeholder={t("dropdown_placeholder")}
                                  />
                                </SelectTrigger>
                                <SelectContent>
                                  {opts.map((opt) => (
                                    <SelectItem key={opt} value={opt}>
                                      {opt}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            )}
                            {q.type === "single_choice" && (
                              <RadioGroup
                                value={strVal}
                                onValueChange={(v) =>
                                  setPreviewAnswers((p) => ({ ...p, [q.id]: v }))
                                }
                              >
                                {opts.map((opt) => (
                                  <div
                                    key={opt}
                                    className="flex items-center gap-2"
                                  >
                                    <RadioGroupItem
                                      value={opt}
                                      id={`prev-${q.id}-${opt}`}
                                    />
                                    <Label
                                      htmlFor={`prev-${q.id}-${opt}`}
                                      className="text-sm cursor-pointer"
                                    >
                                      {opt}
                                    </Label>
                                  </div>
                                ))}
                              </RadioGroup>
                            )}
                            {q.type === "multi_choice" && (
                              <div className="space-y-2">
                                {opts.map((opt) => {
                                  const arr = Array.isArray(val) ? val : [];
                                  const checked = arr.includes(opt);
                                  return (
                                    <div
                                      key={opt}
                                      className="flex items-center gap-2"
                                    >
                                      <Checkbox
                                        id={`prev-${q.id}-${opt}`}
                                        checked={checked}
                                        onCheckedChange={(v) => {
                                          const next = v
                                            ? [...arr, opt]
                                            : arr.filter((x) => x !== opt);
                                          setPreviewAnswers((p) => ({
                                            ...p,
                                            [q.id]: next,
                                          }));
                                        }}
                                      />
                                      <Label
                                        htmlFor={`prev-${q.id}-${opt}`}
                                        className="text-sm cursor-pointer"
                                      >
                                        {opt}
                                      </Label>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                            {q.type === "file" && (
                              <div className="flex items-center gap-2 rounded-md border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-xs text-muted-foreground">
                                <FileUp className="h-4 w-4" />
                                <span>{t("choose_file")}</span>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div className="pt-3 border-t border-slate-100 flex justify-end">
                    <Button type="button" disabled size="sm">
                      {t("submit")}
                    </Button>
                  </div>
                </Card>
              </div>
            </TabsContent>
          </Tabs>

          <DialogFooter className="px-6 py-3.5 border-t border-slate-200 bg-white shrink-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              {t("cancel")}
            </Button>
            <Button type="submit" disabled={saving} data-testid="save-form-btn">
              {saving ? "…" : t("save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── FormFill Modal (Student) ─────────────────────────────────────────────────
function FormFill({
  form,
  onClose,
  onSubmitted,
}: {
  form: FormRecord;
  onClose(): void;
  onSubmitted(): void;
}) {
  const { t, lang } = useI18n();
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [saving, setSaving] = useState(false);
  const [isEdit, setIsEdit] = useState(false);

  const quotaFull = isFormQuotaReached(form);
  const isClosedByTimeOrStatus = Boolean(
    !form.is_active ||
      (form.closes_at && new Date(form.closes_at).getTime() < Date.now())
  );
  const isClosed = isClosedByTimeOrStatus || (quotaFull && !form.my_submitted);

  useEffect(() => {
    if (form.my_submitted) {
      api
        .get(`/forms/${form.id}/my-response`)
        .then((r) => {
          setAnswers(r.data.answers || {});
          setIsEdit(true);
        })
        .catch(() => {});
    }
  }, [form.id, form.my_submitted]);

  const setA = (qid: string, val: Answer) =>
    setAnswers((a) => ({ ...a, [qid]: val }));

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isClosed) {
      toast.error(quotaFull ? t("form_quota_warning") : t("form_closed_warning"));
      return;
    }

    for (const q of form.questions) {
      const isReq = Boolean(q.is_required || q.required);
      if (isReq) {
        const v = answers[q.id];
        const empty =
          v === undefined ||
          v === "" ||
          v === null ||
          (Array.isArray(v) && v.length === 0);
        if (empty) {
          toast.error(`${t("question_required")}: ${q.label}`);
          return;
        }
      }
    }

    setSaving(true);
    try {
      await api.post(`/forms/${form.id}/responses`, { answers });
      toast.success(t("response_submitted"));
      onSubmitted();
    } catch (e) {
      toast.error(
        formatApiError(axios.isAxiosError(e) ? e.response?.data?.detail : undefined)
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{form.title}</DialogTitle>
          {form.description && (
            <p className="text-sm text-muted-foreground pt-1 leading-relaxed">
              {form.description}
            </p>
          )}
          {form.closes_at && (
            <div className="flex items-center gap-1.5 text-xs text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-1.5 rounded-md mt-2">
              <Clock className="h-3.5 w-3.5 shrink-0" />
              <span>
                {t("form_deadline")}:{" "}
                {new Date(form.closes_at).toLocaleString(
                  lang === "ar" ? "ar-SA" : "en-US"
                )}
              </span>
            </div>
          )}
        </DialogHeader>

        {isClosed && (
          <Alert variant="destructive" className="mt-2">
            <AlertTriangle className="h-4 w-4" />
            <AlertTitle>
              {quotaFull ? t("quota_full") : t("form_closed")}
            </AlertTitle>
            <AlertDescription>
              {quotaFull ? t("form_quota_warning") : t("form_closed_warning")}
            </AlertDescription>
          </Alert>
        )}

        <form onSubmit={submit} className="space-y-5 pt-2" data-testid="form-fill">
          {form.questions.map((q, idx) => {
            const isReq = Boolean(q.is_required || q.required);
            const val = answers[q.id];
            const strVal = typeof val === "string" ? val : "";

            return (
              <div key={q.id} className="space-y-2" data-testid={`fill-q-${idx}`}>
                <Label className="text-sm font-medium">
                  {q.label} {isReq && <span className="text-destructive">*</span>}
                </Label>

                {q.type === "text" && (
                  <Input
                    disabled={isClosed}
                    value={strVal}
                    onChange={(e) => setA(q.id, e.target.value)}
                  />
                )}

                {q.type === "textarea" && (
                  <Textarea
                    disabled={isClosed}
                    rows={3}
                    value={strVal}
                    onChange={(e) => setA(q.id, e.target.value)}
                  />
                )}

                {q.type === "number" && (
                  <Input
                    disabled={isClosed}
                    type="number"
                    value={strVal}
                    onChange={(e) => setA(q.id, e.target.value)}
                  />
                )}

                {q.type === "date" && (
                  <Input
                    disabled={isClosed}
                    type="date"
                    value={strVal}
                    onChange={(e) => setA(q.id, e.target.value)}
                  />
                )}

                {q.type === "time" && (
                  <Input
                    disabled={isClosed}
                    type="time"
                    value={strVal}
                    onChange={(e) => setA(q.id, e.target.value)}
                  />
                )}

                {q.type === "dropdown" && (
                  <Select
                    disabled={isClosed}
                    value={strVal}
                    onValueChange={(v) => setA(q.id, v)}
                  >
                    <SelectTrigger className="w-full bg-white">
                      <SelectValue placeholder={t("dropdown_placeholder")} />
                    </SelectTrigger>
                    <SelectContent>
                      {(q.options || []).map((opt) => (
                        <SelectItem key={opt} value={opt}>
                          {opt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}

                {q.type === "file" && (
                  <div className="space-y-1.5">
                    <FileUpload
                      kind="forms"
                      value={strVal || null}
                      onChange={(fileId) => setA(q.id, fileId || "")}
                    />
                  </div>
                )}

                {q.type === "single_choice" && (
                  <RadioGroup
                    disabled={isClosed}
                    value={strVal}
                    onValueChange={(v) => setA(q.id, v)}
                  >
                    {(q.options || []).map((opt) => (
                      <div key={opt} className="flex items-center gap-2">
                        <RadioGroupItem value={opt} id={`${q.id}-${opt}`} />
                        <Label
                          htmlFor={`${q.id}-${opt}`}
                          className="text-sm cursor-pointer"
                        >
                          {opt}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                )}

                {q.type === "multi_choice" && (
                  <div className="space-y-2">
                    {(q.options || []).map((opt) => {
                      const arr = Array.isArray(val) ? (val as string[]) : [];
                      const checked = arr.includes(opt);
                      return (
                        <div key={opt} className="flex items-center gap-2">
                          <Checkbox
                            disabled={isClosed}
                            id={`${q.id}-${opt}`}
                            checked={checked}
                            onCheckedChange={(v) => {
                              const next = v
                                ? [...arr, opt]
                                : arr.filter((x) => x !== opt);
                              setA(q.id, next);
                            }}
                          />
                          <Label
                            htmlFor={`${q.id}-${opt}`}
                            className="text-sm cursor-pointer"
                          >
                            {opt}
                          </Label>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t("cancel")}
            </Button>
            {!isClosed && (
              <Button
                type="submit"
                disabled={saving}
                data-testid="submit-response-btn"
              >
                {saving ? "…" : isEdit ? t("update_response") : t("submit")}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// ─── WhatsApp & Reminder Template Helpers ─────────────────────────────────────
const REMINDER_TEMPLATES_STORAGE_KEY = "uoh_form_reminder_templates";

interface ReminderTemplatePair {
  personal: string;
  group: string;
}

type StoredReminderTemplates = Partial<
  Record<"en" | "ar", Partial<ReminderTemplatePair>>
>;

const DEFAULT_REMINDER_TEMPLATES: Record<"en" | "ar", ReminderTemplatePair> = {
  en: {
    personal:
      "Assalamu'alaikum {name}, friendly reminder to please complete the form: *{form_title}* as soon as possible. Thank you.",
    group: `*Reminder: {form_title}*
The following {count} students have not completed the form yet:

{list}

Please complete it via the dormitory portal.`,
  },
  ar: {
    personal:
      "السلام عليكم {name}، نرجو منك التكرم بتعبئة نموذج: *{form_title}* في أقرب وقت ممكن. شكرًا لتعاونك.",
    group: `*تذكير بتعبئة نموذج: {form_title}*
الطلاب التالية أسماؤهم ({count}) لم يقوموا بتعبئة النموذج بعد:

{list}

نرجو المبادرة بالتعبئة عبر بوابة السكن.`,
  },
};

const PERSONAL_VARIABLES = ["{name}", "{room}", "{form_title}", "{deadline}"];
const GROUP_VARIABLES = ["{form_title}", "{deadline}", "{count}", "{list}"];

export { formatSaudiPhoneForWA };

function loadReminderTemplates(lang: "en" | "ar"): ReminderTemplatePair {
  const defaults = DEFAULT_REMINDER_TEMPLATES[lang];
  if (typeof window === "undefined") return { ...defaults };
  try {
    const raw = window.localStorage.getItem(REMINDER_TEMPLATES_STORAGE_KEY);
    if (!raw) return { ...defaults };
    const parsed = JSON.parse(raw) as StoredReminderTemplates;
    const saved = parsed?.[lang];
    return {
      personal:
        typeof saved?.personal === "string" && saved.personal.length > 0
          ? saved.personal
          : defaults.personal,
      group:
        typeof saved?.group === "string" && saved.group.length > 0
          ? saved.group
          : defaults.group,
    };
  } catch {
    return { ...defaults };
  }
}

function saveReminderTemplates(
  lang: "en" | "ar",
  templates: ReminderTemplatePair
) {
  if (typeof window === "undefined") return;
  try {
    const raw = window.localStorage.getItem(REMINDER_TEMPLATES_STORAGE_KEY);
    const parsed: StoredReminderTemplates = raw ? JSON.parse(raw) : {};
    parsed[lang] = {
      personal: templates.personal,
      group: templates.group,
    };
    window.localStorage.setItem(
      REMINDER_TEMPLATES_STORAGE_KEY,
      JSON.stringify(parsed)
    );
  } catch {
    // Ignore storage quota errors
  }
}

// ─── FormResponsesModal (Admin & Staff) ───────────────────────────────────────
function FormResponses({
  form,
  systemSettings,
  staffName,
  onClose,
  onResponsesChanged,
}: {
  form: FormRecord;
  systemSettings: SystemSettingData;
  staffName?: string;
  onClose(): void;
  onResponsesChanged(): void;
}) {
  const { t, lang, dir } = useI18n();
  const isRtl = lang === "ar";
  const [responses, setResponses] = useState<FormResponse[]>([]);
  const [nonResponders, setNonResponders] = useState<NonResponder[]>([]);
  const [activeTab, setActiveTab] = useState<"summary" | "individual" | "not_responded">(
    "summary"
  );

  // Tab 2: Individual Responses filters & view mode
  const [respSearch, setRespSearch] = useState("");
  const [filterQuestionId, setFilterQuestionId] = useState<string>("ALL");
  const [filterOptionValue, setFilterOptionValue] = useState<string>("ALL");
  const [viewMode, setViewMode] = useState<"card" | "table">("card");
  const [resetTarget, setResetTarget] = useState<FormResponse | null>(null);
  const [resetting, setResetting] = useState(false);

  // Tab 3: Not Responded search & reminder template editor
  const [nonRespSearch, setNonRespSearch] = useState("");
  const [showTemplateEditor, setShowTemplateEditor] = useState(false);
  const [personalTemplate, setPersonalTemplate] = useState<string>(
    () => loadReminderTemplates(lang).personal
  );
  const [groupTemplate, setGroupTemplate] = useState<string>(
    () => loadReminderTemplates(lang).group
  );

  // Reload appropriate language templates when language switches
  useEffect(() => {
    const loaded = loadReminderTemplates(lang);
    setPersonalTemplate(loaded.personal);
    setGroupTemplate(loaded.group);
  }, [lang]);

  const updatePersonalTemplate = (val: string) => {
    setPersonalTemplate(val);
    saveReminderTemplates(lang, { personal: val, group: groupTemplate });
  };

  const updateGroupTemplate = (val: string) => {
    setGroupTemplate(val);
    saveReminderTemplates(lang, { personal: personalTemplate, group: val });
  };

  const handleResetTemplates = () => {
    const defaults = DEFAULT_REMINDER_TEMPLATES[lang];
    setPersonalTemplate(defaults.personal);
    setGroupTemplate(defaults.group);
    saveReminderTemplates(lang, defaults);
    toast.success(t("templates_reset_toast"));
  };

  const fetchResponses = useCallback(async () => {
    try {
      const r = await api.get(`/forms/${form.id}/responses`);
      if (Array.isArray(r.data)) {
        setResponses(r.data);
        setNonResponders([]);
      } else {
        setResponses(r.data?.responses || []);
        setNonResponders(r.data?.non_responders || []);
      }
    } catch {
      // ignore
    }
  }, [form.id]);

  useEffect(() => {
    fetchResponses();
  }, [fetchResponses]);

  const choiceQuestions = useMemo(
    () =>
      (form.questions || []).filter(
        (q) =>
          q.type === "single_choice" ||
          q.type === "multi_choice" ||
          q.type === "dropdown"
      ),
    [form.questions]
  );

  const selectedFilterQuestion = useMemo(
    () => choiceQuestions.find((q) => q.id === filterQuestionId) || null,
    [choiceQuestions, filterQuestionId]
  );

  const exportUrl = `${API}/forms/${form.id}/export`;

  // Filtered individual responses
  const filteredResponses = useMemo(() => {
    const q = respSearch.trim().toLowerCase();
    return responses.filter((r) => {
      if (q) {
        const hay = [
          r.user_name,
          r.name_ar,
          r.name_en,
          r.university_id,
          r.room_number,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (filterQuestionId !== "ALL" && filterOptionValue !== "ALL") {
        const ans = r.answers?.[filterQuestionId];
        if (Array.isArray(ans)) {
          if (!ans.includes(filterOptionValue)) return false;
        } else {
          if (String(ans ?? "") !== filterOptionValue) return false;
        }
      }
      return true;
    });
  }, [responses, respSearch, filterQuestionId, filterOptionValue]);

  // Filtered non-responders
  const filteredNonResponders = useMemo(() => {
    const q = nonRespSearch.trim().toLowerCase();
    if (!q) return nonResponders;
    return nonResponders.filter((s) => {
      const hay = [s.name_ar, s.name_en, s.university_id, s.room_number, s.phone]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [nonResponders, nonRespSearch]);

  // Compute summary stats per question
  const summaries = useMemo(() => {
    return (form.questions || []).map((q) => {
      const isChoice =
        q.type === "single_choice" ||
        q.type === "multi_choice" ||
        q.type === "dropdown";

      if (!isChoice) {
        const entries = responses
          .map((r) => ({
            user:
              lang === "ar"
                ? r.name_ar || r.user_name
                : r.name_en || r.user_name,
            universityId: r.university_id,
            val: r.answers?.[q.id],
          }))
          .filter((e) => e.val != null && e.val !== "");
        return {
          question: q,
          isChoice: false,
          totalAnswered: entries.length,
          entries,
        };
      }

      const counts: Record<string, number> = {};
      for (const opt of q.options || []) {
        counts[opt] = 0;
      }
      let totalPicks = 0;

      for (const r of responses) {
        const a = r.answers?.[q.id];
        if (Array.isArray(a)) {
          for (const item of a) {
            counts[item] = (counts[item] || 0) + 1;
            totalPicks++;
          }
        } else if (a && typeof a === "string") {
          counts[a] = (counts[a] || 0) + 1;
          totalPicks++;
        }
      }

      const chartData = Object.entries(counts).map(([name, count]) => ({
        name,
        count,
        percent:
          responses.length > 0
            ? Math.round((count / responses.length) * 100)
            : 0,
      }));

      return {
        question: q,
        isChoice: true,
        totalPicks,
        chartData,
      };
    });
  }, [form.questions, responses, lang]);

  const handleResetResponse = async () => {
    if (!resetTarget) return;
    setResetting(true);
    try {
      await api.delete(`/forms/${form.id}/responses/${resetTarget.id}`);
      toast.success(t("response_reset_success"));
      setResetTarget(null);
      await fetchResponses();
      onResponsesChanged();
    } catch (e) {
      toast.error(
        formatApiError(axios.isAxiosError(e) ? e.response?.data?.detail : undefined)
      );
    } finally {
      setResetting(false);
    }
  };

  const deadlineDisplay = useMemo(() => {
    if (!form.closes_at) return t("no_deadline");
    try {
      return new Date(form.closes_at).toLocaleString(
        lang === "ar" ? "ar-SA" : "en-US",
        {
          year: "numeric",
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }
      );
    } catch {
      return t("no_deadline");
    }
  }, [form.closes_at, lang, t]);

  const compilePersonalMessage = useCallback(
    (s: NonResponder) => {
      const displayName =
        lang === "ar" ? s.name_ar || s.name_en : s.name_en || s.name_ar;
      const roomText = s.room_number || "—";
      return personalTemplate
        .replaceAll("{name}", displayName || "")
        .replaceAll("{room}", roomText)
        .replaceAll("{form_title}", form.title || "")
        .replaceAll("{deadline}", deadlineDisplay);
    },
    [personalTemplate, lang, form.title, deadlineDisplay]
  );

  const compileGroupMessage = useCallback(
    (list: NonResponder[]) => {
      const numberedList = list
        .map((s, i) => {
          const displayName =
            lang === "ar" ? s.name_ar || s.name_en : s.name_en || s.name_ar;
          const roomPart = s.room_number
            ? ` (${t("room")} ${s.room_number})`
            : "";
          return `${i + 1}. ${displayName}${roomPart}`;
        })
        .join("\n");

      return groupTemplate
        .replaceAll("{form_title}", form.title || "")
        .replaceAll("{deadline}", deadlineDisplay)
        .replaceAll("{count}", String(list.length))
        .replaceAll("{list}", numberedList);
    },
    [groupTemplate, lang, form.title, deadlineDisplay, t]
  );

  const copyToClipboard = async (
    text: string,
    successMsg: string,
    emptyMsg?: string
  ) => {
    if (!text.trim()) {
      toast.error(emptyMsg || t("no_data"));
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success(successMsg);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      toast.success(successMsg);
    }
  };

  const handleCopyGroupReminder = () => {
    if (filteredNonResponders.length === 0) {
      toast.error(t("no_data"));
      return;
    }
    const msg = compileGroupMessage(filteredNonResponders);
    const toastMsg = t("reminder_copied_toast").replace(
      "{count}",
      String(filteredNonResponders.length)
    );
    copyToClipboard(msg, toastMsg);
  };

  const handleCopyPhones = () => {
    const phones = filteredNonResponders
      .map((s) => (s.phone || "").trim())
      .filter(Boolean);
    const toastMsg = t("numbers_copied_toast").replace(
      "{count}",
      String(phones.length)
    );
    copyToClipboard(phones.join("\n"), toastMsg, t("no_phones_to_copy"));
  };

  const handlePrintReport = () => {
    window.print();
  };

  const hasActiveRespFilters =
    respSearch.trim() !== "" ||
    (filterQuestionId !== "ALL" && filterOptionValue !== "ALL");

  // Print CSS tailored for A4 multi-page report
  const printOrientation = (form.questions?.length || 0) > 3 ? "landscape" : "portrait";
  const printCss = useMemo(
    () => `
      @page {
        size: A4 ${printOrientation};
        margin: ${printOrientation === "landscape" ? "10mm 8mm" : "12mm 10mm"};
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
        #form-report-print-root {
          display: block !important;
          position: static !important;
          width: 100% !important;
          overflow: visible !important;
        }
        #form-report-print-root table {
          border-collapse: collapse !important;
          width: 100% !important;
        }
        #form-report-print-root thead {
          display: table-header-group !important;
        }
        #form-report-print-root tr {
          break-inside: avoid !important;
          page-break-inside: avoid !important;
        }
        #form-report-print-root .print-avoid-break {
          break-inside: avoid !important;
          page-break-inside: avoid !important;
        }
      }
    `,
    [printOrientation]
  );

  const printSummaries: PrintQuestionSummary[] = useMemo(
    () =>
      summaries.map((s) => ({
        question: s.question,
        isChoice: s.isChoice,
        totalAnswered: "totalAnswered" in s ? s.totalAnswered : undefined,
        totalPicks: "totalPicks" in s ? s.totalPicks : undefined,
        chartData: "chartData" in s ? s.chartData : undefined,
      })),
    [summaries]
  );

  return (
    <>
      {/* Dynamic Print CSS for Form Report */}
      <style
        id="form-report-print-style"
        dangerouslySetInnerHTML={{ __html: printCss }}
      />

      {/* Print-Only A4 Report Container */}
      <div
        id="form-report-print-root"
        className="hidden print:block"
        data-testid="form-report-print-root"
      >
        <FormReportPrintDocument
          formTitle={form.title}
          formDescription={form.description}
          maxResponses={form.max_responses}
          questions={form.questions || []}
          responses={responses}
          nonRespondersCount={nonResponders.length}
          summaries={printSummaries}
          systemSettings={systemSettings}
          staffName={staffName}
          lang={lang}
          t={t}
        />
      </div>

      {/* Main Responses Modal (max-w-5xl, stable height, explicit RTL/LTR dir) */}
      <Dialog open onOpenChange={(o) => !o && onClose()}>
        <DialogContent
          hideCloseButton
          dir={isRtl ? "rtl" : "ltr"}
          className="max-w-5xl w-[95vw] min-h-[480px] max-h-[92vh] flex flex-col overflow-hidden p-0 gap-0 text-start"
          data-testid="form-responses-modal"
        >
          {/* Aligned Modal Header */}
          <DialogHeader className="flex flex-row items-center justify-between gap-4 px-6 py-4 border-b border-slate-200 bg-slate-50/70 shrink-0 space-y-0 text-start">
            <div className="min-w-0 flex-1 text-start">
              <DialogTitle className="text-xl text-slate-900 truncate text-start">
                {form.title}
              </DialogTitle>
              <p className="text-sm text-muted-foreground pt-1 tabular-nums text-start">
                {formatResponseCount(
                  responses.length,
                  form.max_responses,
                  lang,
                  t
                )}
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0 flex-wrap justify-end">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handlePrintReport}
                className="gap-1.5 border-primary/30 text-primary hover:bg-primary/5"
                data-testid="print-form-report-btn"
              >
                <Printer className="h-3.5 w-3.5" />
                <span>{t("print_report")}</span>
              </Button>
              {responses.length > 0 && (
                <a href={exportUrl} download data-testid="export-excel-btn">
                  <Button
                    size="sm"
                    variant="outline"
                    className="gap-1.5 border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t("export_excel")}</span>
                  </Button>
                </a>
              )}
              <DialogClose asChild>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="h-8 w-8 text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 shrink-0"
                  aria-label={t("close")}
                  data-testid="close-responses-modal-btn"
                >
                  <X className="h-4 w-4" />
                </Button>
              </DialogClose>
            </div>
          </DialogHeader>

          {/* 3-Tab Layout */}
          <Tabs
            dir={dir}
            value={activeTab}
            onValueChange={(v) =>
              setActiveTab(v as "summary" | "individual" | "not_responded")
            }
            className="flex-1 flex flex-col min-h-0 overflow-hidden"
          >
            <div className="px-6 py-2.5 border-b border-slate-200 bg-white shrink-0">
              <TabsList className="grid w-full grid-cols-3 bg-slate-100 p-1 h-10">
                <TabsTrigger
                  value="summary"
                  className="gap-1.5 text-xs"
                  data-testid="responses-tab-summary"
                >
                  <BarChart3 className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{t("responses_summary")}</span>
                </TabsTrigger>
                <TabsTrigger
                  value="individual"
                  className="gap-1.5 text-xs"
                  data-testid="responses-tab-individual"
                >
                  <ListFilter className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {t("responses_table")} ({responses.length})
                  </span>
                </TabsTrigger>
                <TabsTrigger
                  value="not_responded"
                  className="gap-1.5 text-xs"
                  data-testid="responses-tab-not-responded"
                >
                  <UserX className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">
                    {t("not_responded")} ({nonResponders.length})
                  </span>
                </TabsTrigger>
              </TabsList>
            </div>

            {/* ── TAB A: SUMMARY (2-Column Grid: Chart Left + Breakdown Right) ── */}
            <TabsContent
              value="summary"
              className="flex-1 min-h-0 max-h-[75vh] overflow-y-auto px-6 py-4 space-y-4 mt-0"
            >
              {responses.length === 0 ? (
                <div className="py-12 text-center text-sm text-muted-foreground">
                  {t("no_data")}
                </div>
              ) : (
                summaries.map((s, idx) => (
                  <Card key={s.question.id} className="p-4 border-slate-200">
                    <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-2.5 mb-3">
                      <h4 className="font-semibold text-sm text-slate-900">
                        <span className="text-muted-foreground me-1.5">
                          {idx + 1}.
                        </span>
                        {s.question.label}
                      </h4>
                      <Badge variant="outline" className="text-[10px] shrink-0">
                        {t(`q_${s.question.type}`)}
                      </Badge>
                    </div>

                    {s.isChoice && s.chartData ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
                        {/* Left: Compact Recharts Donut Chart */}
                        <div className="h-48 w-full flex items-center justify-center">
                          {s.totalPicks && s.totalPicks > 0 ? (
                            <ResponsiveContainer width="100%" height="100%">
                              <PieChart>
                                <Pie
                                  data={s.chartData.filter((d) => d.count > 0)}
                                  dataKey="count"
                                  nameKey="name"
                                  cx="50%"
                                  cy="50%"
                                  innerRadius={46}
                                  outerRadius={76}
                                  paddingAngle={2}
                                >
                                  {s.chartData
                                    .filter((d) => d.count > 0)
                                    .map((entry) => {
                                      const origIdx = s.chartData!.findIndex(
                                        (x) => x.name === entry.name
                                      );
                                      return (
                                        <Cell
                                          key={`cell-${entry.name}`}
                                          fill={
                                            CHART_COLORS[
                                              origIdx % CHART_COLORS.length
                                            ]
                                          }
                                        />
                                      );
                                    })}
                                </Pie>
                                <RechartsTooltip
                                  formatter={(value) => [
                                    formatResponseCount(
                                      Number(value),
                                      null,
                                      lang,
                                      t
                                    ),
                                    "",
                                  ]}
                                  contentStyle={{
                                    fontSize: 12,
                                    borderRadius: 6,
                                  }}
                                />
                              </PieChart>
                            </ResponsiveContainer>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {t("no_data")}
                            </span>
                          )}
                        </div>

                        {/* Right: Exact Numbers & Percentage Breakdown */}
                        <div className="space-y-2.5">
                          {s.chartData.map((item, i) => (
                            <div key={item.name} className="space-y-1">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <div className="flex items-center gap-2 min-w-0">
                                  <span
                                    className="h-2.5 w-2.5 rounded-full shrink-0"
                                    style={{
                                      backgroundColor:
                                        CHART_COLORS[i % CHART_COLORS.length],
                                    }}
                                  />
                                  <span className="font-medium text-slate-800 truncate">
                                    {item.name}
                                  </span>
                                </div>
                                <span className="text-slate-700 font-semibold tabular-nums shrink-0">
                                  {item.count}{" "}
                                  <span className="text-muted-foreground font-normal">
                                    ({item.percent}%)
                                  </span>
                                </span>
                              </div>
                              <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                                <div
                                  className="h-full rounded-full transition-all duration-300"
                                  style={{
                                    width: `${item.percent}%`,
                                    backgroundColor:
                                      CHART_COLORS[i % CHART_COLORS.length],
                                  }}
                                />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="text-xs text-muted-foreground tabular-nums">
                          {s.totalAnswered} / {responses.length}{" "}
                          {t("responses_count")}
                        </div>
                        <div className="max-h-44 overflow-y-auto space-y-1.5 divide-y divide-slate-100">
                          {s.entries?.map((entry, i) => {
                            const valStr = Array.isArray(entry.val)
                              ? entry.val.join(", ")
                              : String(entry.val);
                            const isFileId =
                              s.question.type === "file" &&
                              typeof entry.val === "string" &&
                              entry.val.startsWith("file-");

                            return (
                              <div
                                key={i}
                                className="pt-1.5 flex items-center justify-between gap-3 text-xs"
                              >
                                <span className="text-muted-foreground font-medium shrink-0">
                                  {entry.user}
                                  {entry.universityId && (
                                    <span className="ms-1.5 font-mono text-[10px] opacity-75">
                                      ({entry.universityId})
                                    </span>
                                  )}
                                  :
                                </span>
                                {isFileId ? (
                                  <FileViewButton
                                    fileId={valStr}
                                    className="text-primary hover:underline text-xs flex items-center gap-1"
                                  >
                                    <ExternalLink className="h-3 w-3" />{" "}
                                    {t("view_file")}
                                  </FileViewButton>
                                ) : (
                                  <span className="text-slate-800 text-end break-words">
                                    {valStr}
                                  </span>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </Card>
                ))
              )}
            </TabsContent>

            {/* ── TAB B: INDIVIDUAL RESPONSES (Search, Filter, Card/Table Toggle, Reset) ── */}
            <TabsContent
              value="individual"
              className="flex-1 min-h-0 max-h-[75vh] overflow-y-auto px-6 py-4 space-y-4 mt-0"
            >
              {/* Controls Toolbar */}
              <div className="flex flex-col gap-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                <div className="flex flex-wrap items-center gap-2.5">
                  {/* Search */}
                  <div className="relative flex-1 min-w-[200px]">
                    <Search className="h-3.5 w-3.5 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      value={respSearch}
                      onChange={(e) => setRespSearch(e.target.value)}
                      placeholder={t("search_responses")}
                      className="ps-9 h-9 text-xs bg-white text-start"
                      data-testid="search-responses-input"
                    />
                  </div>

                  {/* Choice Question Filter */}
                  {choiceQuestions.length > 0 && (
                    <>
                      <Select
                        value={filterQuestionId}
                        onValueChange={(v) => {
                          setFilterQuestionId(v);
                          setFilterOptionValue("ALL");
                        }}
                      >
                        <SelectTrigger
                          className="w-[190px] h-9 text-xs bg-white"
                          data-testid="filter-question-select"
                        >
                          <SelectValue placeholder={t("filter_by_question")} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ALL">
                            {t("all_questions")}
                          </SelectItem>
                          {choiceQuestions.map((cq) => (
                            <SelectItem key={cq.id} value={cq.id}>
                              {cq.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      {selectedFilterQuestion && (
                        <Select
                          value={filterOptionValue}
                          onValueChange={setFilterOptionValue}
                        >
                          <SelectTrigger
                            className="w-[170px] h-9 text-xs bg-white"
                            data-testid="filter-option-select"
                          >
                            <SelectValue placeholder={t("filter_by_option")} />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="ALL">
                              {t("all_options")}
                            </SelectItem>
                            {(selectedFilterQuestion.options || []).map(
                              (opt) => (
                                <SelectItem key={opt} value={opt}>
                                  {opt}
                                </SelectItem>
                              )
                            )}
                          </SelectContent>
                        </Select>
                      )}
                    </>
                  )}

                  {/* Card View vs Table View Toggle */}
                  <div className="flex items-center rounded-md border border-slate-200 bg-white p-0.5 ms-auto">
                    <Button
                      type="button"
                      size="sm"
                      variant={viewMode === "card" ? "secondary" : "ghost"}
                      onClick={() => setViewMode("card")}
                      className="h-7 px-2.5 gap-1.5 text-xs"
                      data-testid="view-mode-card-btn"
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">{t("card_view")}</span>
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant={viewMode === "table" ? "secondary" : "ghost"}
                      onClick={() => setViewMode("table")}
                      className="h-7 px-2.5 gap-1.5 text-xs"
                      data-testid="view-mode-table-btn"
                    >
                      <Table2 className="h-3.5 w-3.5" />
                      <span className="hidden sm:inline">
                        {t("table_view")}
                      </span>
                    </Button>
                  </div>
                </div>

                {hasActiveRespFilters && (
                  <div className="flex items-center justify-between text-xs text-muted-foreground pt-1 border-t border-slate-200/70">
                    <span className="tabular-nums">
                      {t("showing_responses_count")
                        .replace("{shown}", String(filteredResponses.length))
                        .replace("{total}", String(responses.length))}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setRespSearch("");
                        setFilterQuestionId("ALL");
                        setFilterOptionValue("ALL");
                      }}
                      className="text-primary hover:underline font-medium"
                    >
                      {t("clear_filters")}
                    </button>
                  </div>
                )}
              </div>

              {/* Empty State */}
              {filteredResponses.length === 0 ? (
                <div className="py-12 text-center text-sm text-muted-foreground">
                  {responses.length === 0
                    ? t("no_data")
                    : t("no_matching_responses")}
                </div>
              ) : viewMode === "card" ? (
                /* ── CARD VIEW ── */
                <div className="space-y-3">
                  {filteredResponses.map((r) => {
                    const displayName =
                      lang === "ar"
                        ? r.name_ar || r.user_name
                        : r.name_en || r.user_name;

                    return (
                      <Card
                        key={r.id}
                        className="p-4 border-slate-200"
                        data-testid={`response-${r.id}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-3 border-b border-slate-100 pb-2.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900">
                              {displayName}
                            </span>
                            {r.university_id && (
                              <Badge
                                variant="outline"
                                className="text-[11px] font-mono gap-1 text-slate-700 bg-slate-50"
                              >
                                <Hash className="h-3 w-3 text-muted-foreground" />
                                <span dir="ltr">{r.university_id}</span>
                              </Badge>
                            )}
                            {r.room_number && (
                              <Badge
                                variant="outline"
                                className="text-[11px] font-mono gap-1 text-slate-700 bg-slate-50"
                              >
                                <DoorOpen className="h-3 w-3 text-muted-foreground" />
                                {t("room")} {r.room_number}
                              </Badge>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            <div className="text-[11px] text-muted-foreground tabular-nums">
                              {new Date(
                                r.updated_at || r.submitted_at
                              ).toLocaleString(
                                lang === "ar" ? "ar-SA" : "en-US"
                              )}
                              {r.updated_at && (
                                <span className="ms-1.5 rounded-full bg-slate-100 px-1.5 py-0.5 text-[9px] text-slate-600">
                                  {t("edited")}
                                </span>
                              )}
                            </div>

                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button
                                  type="button"
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 text-destructive hover:text-destructive hover:bg-red-50"
                                  onClick={() => setResetTarget(r)}
                                  data-testid={`reset-response-${r.id}`}
                                  aria-label={t("reset_response")}
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>
                                {t("reset_response")}
                              </TooltipContent>
                            </Tooltip>
                          </div>
                        </div>

                        <div className="grid gap-2.5 sm:grid-cols-2">
                          {(form.questions || []).map((q) => {
                            const val = r.answers?.[q.id];
                            const isFile =
                              q.type === "file" &&
                              typeof val === "string" &&
                              val.startsWith("file-");
                            const displayVal = Array.isArray(val)
                              ? val.join(", ")
                              : val || "—";

                            return (
                              <div key={q.id} className="text-sm">
                                <div className="text-xs text-muted-foreground">
                                  {q.label}
                                </div>
                                {isFile ? (
                                  <FileViewButton
                                    fileId={String(val)}
                                    className="text-primary hover:underline text-xs inline-flex items-center gap-1 mt-0.5"
                                  >
                                    <ExternalLink className="h-3 w-3" />{" "}
                                    {t("view_attachment")}
                                  </FileViewButton>
                                ) : (
                                  <div className="text-slate-800 font-medium break-words">
                                    {displayVal}
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              ) : (
                /* ── TABLE VIEW ── */
                <Card className="border-slate-200 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table
                      className="w-full text-xs border-collapse"
                      data-testid="responses-dense-table"
                    >
                      <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                        <tr>
                          <th className="py-2.5 px-3 text-center font-semibold w-10">
                            #
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                            {t("respondent")}
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                            {t("university_id")}
                          </th>
                          <th className="py-2.5 px-3 text-center font-semibold whitespace-nowrap">
                            {t("room")}
                          </th>
                          <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap">
                            {t("submitted_at")}
                          </th>
                          {(form.questions || []).map((q) => (
                            <th
                              key={q.id}
                              className="py-2.5 px-3 text-start font-semibold min-w-[140px]"
                            >
                              {q.label}
                            </th>
                          ))}
                          <th className="py-2.5 px-3 text-center font-semibold whitespace-nowrap">
                            {t("actions")}
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100 bg-white">
                        {filteredResponses.map((r, idx) => {
                          const displayName =
                            lang === "ar"
                              ? r.name_ar || r.user_name
                              : r.name_en || r.user_name;
                          return (
                            <tr
                              key={r.id}
                              className="hover:bg-slate-50/70 transition-colors"
                              data-testid={`response-row-${r.id}`}
                            >
                              <td className="py-2 px-3 text-center font-mono text-muted-foreground tabular-nums">
                                {idx + 1}
                              </td>
                              <td className="py-2 px-3 font-medium text-slate-900 whitespace-nowrap">
                                {displayName}
                              </td>
                              <td className="py-2 px-3 text-start font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                <span dir="ltr" className="inline-block">
                                  {r.university_id || "—"}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-center font-mono tabular-nums text-slate-700 whitespace-nowrap">
                                {r.room_number || "—"}
                              </td>
                              <td className="py-2 px-3 tabular-nums text-muted-foreground whitespace-nowrap">
                                {new Date(
                                  r.updated_at || r.submitted_at
                                ).toLocaleDateString(
                                  lang === "ar" ? "ar-SA" : "en-US",
                                  {
                                    month: "short",
                                    day: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  }
                                )}
                              </td>
                              {(form.questions || []).map((q) => {
                                const val = r.answers?.[q.id];
                                const isFile =
                                  q.type === "file" &&
                                  typeof val === "string" &&
                                  val.startsWith("file-");
                                const displayVal = Array.isArray(val)
                                  ? val.join(", ")
                                  : val || "—";
                                return (
                                  <td
                                    key={q.id}
                                    className="py-2 px-3 text-slate-800 max-w-[240px] truncate"
                                    title={
                                      isFile ? undefined : String(displayVal)
                                    }
                                  >
                                    {isFile ? (
                                      <FileViewButton
                                        fileId={String(val)}
                                        className="text-primary hover:underline inline-flex items-center gap-1"
                                      >
                                        <ExternalLink className="h-3 w-3" />{" "}
                                        {t("view_file")}
                                      </FileViewButton>
                                    ) : (
                                      displayVal
                                    )}
                                  </td>
                                );
                              })}
                              <td className="py-2 px-3 text-center">
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <Button
                                      type="button"
                                      size="icon"
                                      variant="ghost"
                                      className="h-7 w-7 text-destructive hover:text-destructive hover:bg-red-50"
                                      onClick={() => setResetTarget(r)}
                                      data-testid={`reset-response-row-${r.id}`}
                                      aria-label={t("reset_response")}
                                    >
                                      <RotateCcw className="h-3.5 w-3.5" />
                                    </Button>
                                  </TooltipTrigger>
                                  <TooltipContent>
                                    {t("reset_response")}
                                  </TooltipContent>
                                </Tooltip>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </Card>
              )}
            </TabsContent>

            {/* ── TAB C: NOT RESPONDED (Student Follow-up Tracker + Direct WA) ── */}
            <TabsContent
              value="not_responded"
              className="flex-1 min-h-0 max-h-[75vh] overflow-y-auto px-6 py-4 space-y-4 mt-0"
            >
              {nonResponders.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <CheckCircle2 className="h-10 w-10 mx-auto text-emerald-500" />
                  <p className="text-sm font-medium text-slate-700">
                    {t("all_students_responded")}
                  </p>
                </div>
              ) : (
                <>
                  {/* Clean Borderless Toolbar: Search + Edit Message + Copy Group Reminder + Copy Numbers */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="h-3.5 w-3.5 text-muted-foreground absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <Input
                        autoFocus={false}
                        value={nonRespSearch}
                        onChange={(e) => setNonRespSearch(e.target.value)}
                        placeholder={t("search_non_responders")}
                        className="ps-9 h-9 text-xs bg-white text-start"
                        data-testid="search-non-responders-input"
                      />
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant={showTemplateEditor ? "secondary" : "outline"}
                      onClick={() => setShowTemplateEditor((prev) => !prev)}
                      className={`gap-1.5 h-9 text-xs ${
                        showTemplateEditor
                          ? "border-primary/40 text-primary bg-primary/10"
                          : "bg-white"
                      }`}
                      data-testid="edit-reminder-message-btn"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      <span>{t("edit_reminder_message")}</span>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleCopyGroupReminder}
                      disabled={filteredNonResponders.length === 0}
                      className="gap-1.5 h-9 text-xs bg-emerald-50/70 border-emerald-300 text-emerald-800 hover:bg-emerald-100/80"
                      data-testid="copy-group-reminder-btn"
                    >
                      <ClipboardCopy className="h-3.5 w-3.5" />
                      <span className="tabular-nums">
                        {t("copy_group_reminder")} ({filteredNonResponders.length})
                      </span>
                    </Button>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleCopyPhones}
                      disabled={filteredNonResponders.length === 0}
                      className="gap-1.5 h-9 text-xs bg-white text-slate-700"
                      data-testid="copy-phones-btn"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span className="tabular-nums">
                        {t("copy_numbers")} (
                        {
                          filteredNonResponders.filter((s) =>
                            Boolean((s.phone || "").trim())
                          ).length
                        }
                        )
                      </span>
                    </Button>
                  </div>

                  {/* Collapsible Reminder Message Template Editor */}
                  {showTemplateEditor && (
                    <div
                      dir={dir}
                      className="rounded-lg border border-slate-200 bg-slate-50/80 p-4 space-y-3 text-start"
                      data-testid="reminder-template-editor"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80">
                        <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 text-start">
                          <MessageCircle className="h-4 w-4 text-emerald-600 shrink-0" />
                          <span>{t("edit_reminder_message")}</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={handleResetTemplates}
                            className="h-7 px-2.5 gap-1.5 text-xs text-slate-600 hover:text-slate-900"
                            data-testid="reset-templates-btn"
                          >
                            <RotateCcw className="h-3 w-3" />
                            <span>{t("reset_default")}</span>
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            onClick={() => setShowTemplateEditor(false)}
                            className="h-7 w-7 text-slate-500 hover:text-slate-900"
                            aria-label={t("close")}
                          >
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Personal WhatsApp Template */}
                        <div className="space-y-2 text-start">
                          <Label
                            htmlFor="personal-wa-template"
                            className="block text-start text-xs font-semibold text-slate-700"
                          >
                            {t("personal_wa_template")}
                          </Label>
                          <Textarea
                            id="personal-wa-template"
                            dir={isRtl ? "rtl" : "ltr"}
                            rows={4}
                            value={personalTemplate}
                            onChange={(e) =>
                              updatePersonalTemplate(e.target.value)
                            }
                            className="bg-white text-xs leading-relaxed text-start"
                            data-testid="personal-wa-template-input"
                          />
                          <div className="flex flex-wrap items-center gap-1.5 text-start">
                            <span className="text-[11px] text-muted-foreground">
                              {t("available_variables")}:
                            </span>
                            {PERSONAL_VARIABLES.map((v) => (
                              <button
                                key={v}
                                type="button"
                                onClick={() =>
                                  updatePersonalTemplate(
                                    `${personalTemplate}${
                                      personalTemplate.endsWith(" ") ||
                                      !personalTemplate
                                        ? ""
                                        : " "
                                    }${v}`
                                  )
                                }
                                className="inline-flex items-center rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono text-slate-700 hover:border-primary/50 hover:text-primary transition-colors"
                              >
                                <span dir="ltr" className="inline-block">
                                  {v}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>

                        {/* Group Reminder Template */}
                        <div className="space-y-2 text-start">
                          <Label
                            htmlFor="group-wa-template"
                            className="block text-start text-xs font-semibold text-slate-700"
                          >
                            {t("group_wa_template")}
                          </Label>
                          <Textarea
                            id="group-wa-template"
                            dir={isRtl ? "rtl" : "ltr"}
                            rows={4}
                            value={groupTemplate}
                            onChange={(e) =>
                              updateGroupTemplate(e.target.value)
                            }
                            className="bg-white text-xs leading-relaxed text-start"
                            data-testid="group-wa-template-input"
                          />
                          <div className="flex flex-wrap items-center gap-1.5 text-start">
                            <span className="text-[11px] text-muted-foreground">
                              {t("available_variables")}:
                            </span>
                            {GROUP_VARIABLES.map((v) => (
                              <button
                                key={v}
                                type="button"
                                onClick={() =>
                                  updateGroupTemplate(
                                    `${groupTemplate}${
                                      groupTemplate.endsWith(" ") ||
                                      groupTemplate.endsWith("\n") ||
                                      !groupTemplate
                                        ? ""
                                        : " "
                                    }${v}`
                                  )
                                }
                                className="inline-flex items-center rounded bg-white border border-slate-200 px-1.5 py-0.5 text-[10px] font-mono text-slate-700 hover:border-primary/50 hover:text-primary transition-colors"
                              >
                                <span dir="ltr" className="inline-block">
                                  {v}
                                </span>
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Proportional Non-Responders Table */}
                  <Card className="border-slate-200 overflow-hidden">
                    <div className="overflow-x-auto">
                      <table
                        className="w-full text-xs border-collapse"
                        data-testid="non-responders-table"
                      >
                        <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                          <tr>
                            <th className="py-2.5 px-3 text-start font-semibold w-12">
                              #
                            </th>
                            <th className="py-2.5 px-3 text-start font-semibold w-[30%]">
                              {t("name")}
                            </th>
                            <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap w-[18%]">
                              {t("university_id")}
                            </th>
                            <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap w-[14%]">
                              {t("room")}
                            </th>
                            <th className="py-2.5 px-3 text-start font-semibold whitespace-nowrap w-[18%]">
                              {t("phone")}
                            </th>
                            <th className="py-2.5 px-3 text-end font-semibold whitespace-nowrap w-[20%]">
                              {t("actions")}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 bg-white">
                          {filteredNonResponders.length === 0 ? (
                            <tr>
                              <td
                                colSpan={6}
                                className="py-8 text-center text-muted-foreground"
                              >
                                {t("no_data")}
                              </td>
                            </tr>
                          ) : (
                            filteredNonResponders.map((s, idx) => {
                              const primaryName =
                                lang === "ar"
                                  ? s.name_ar || s.name_en
                                  : s.name_en || s.name_ar;
                              const secondaryName =
                                lang === "ar" ? s.name_en : s.name_ar;
                              const waPhone = formatSaudiPhoneForWA(s.phone);
                              const waHref = waPhone
                                ? `https://wa.me/${waPhone}?text=${encodeURIComponent(
                                    compilePersonalMessage(s)
                                  )}`
                                : null;

                              return (
                                <tr
                                  key={s.id}
                                  className="hover:bg-slate-50/70 transition-colors"
                                >
                                  <td className="py-2.5 px-3 text-start font-mono text-muted-foreground tabular-nums w-12">
                                    {idx + 1}
                                  </td>
                                  <td className="py-2.5 px-3 text-start w-[30%]">
                                    <div className="font-medium text-slate-900">
                                      {primaryName || "—"}
                                    </div>
                                    {secondaryName &&
                                      secondaryName !== primaryName && (
                                        <div className="text-[11px] text-muted-foreground">
                                          {secondaryName}
                                        </div>
                                      )}
                                  </td>
                                  <td className="py-2.5 px-3 text-start font-mono tabular-nums text-slate-800 w-[18%]">
                                    <span dir="ltr" className="inline-block">
                                      {s.university_id || "—"}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 text-start w-[14%]">
                                    {s.room_number ? (
                                      <Badge
                                        variant="secondary"
                                        className="font-mono text-[11px] font-medium px-2 py-0.5 bg-slate-100 text-slate-700 hover:bg-slate-100"
                                      >
                                        {s.room_number}
                                      </Badge>
                                    ) : (
                                      <span className="text-muted-foreground">
                                        —
                                      </span>
                                    )}
                                  </td>
                                  <td className="py-2.5 px-3 text-start font-mono tabular-nums text-slate-800 w-[18%]">
                                    <span dir="ltr" className="inline-block">
                                      {s.phone || "—"}
                                    </span>
                                  </td>
                                  <td className="py-2.5 px-3 text-end w-[20%]">
                                    {waHref ? (
                                      <a
                                        href={waHref}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        data-testid={`wa-reminder-${s.id}`}
                                        className="inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 h-7 text-xs font-medium transition-colors shadow-sm"
                                      >
                                        <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                                        <span>{t("send_whatsapp")}</span>
                                      </a>
                                    ) : (
                                      <Tooltip>
                                        <TooltipTrigger asChild>
                                          <span className="inline-block">
                                            <Button
                                              type="button"
                                              size="sm"
                                              disabled
                                              className="gap-1.5 h-7 px-2.5 text-xs"
                                              data-testid={`wa-reminder-disabled-${s.id}`}
                                            >
                                              <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                                              <span>{t("send_whatsapp")}</span>
                                            </Button>
                                          </span>
                                        </TooltipTrigger>
                                        <TooltipContent>
                                          {t("invalid_phone")}
                                        </TooltipContent>
                                      </Tooltip>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </Card>
                </>
              )}
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>

      {/* Confirm Reset / Delete Individual Response Dialog */}
      <Dialog
        open={Boolean(resetTarget)}
        onOpenChange={(o) => !o && setResetTarget(null)}
      >
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <RotateCcw className="h-5 w-5" />
              <span>{t("reset_response_confirm_title")}</span>
            </DialogTitle>
            <DialogDescription className="pt-1">
              {t("reset_response_confirm_desc").replace(
                "{name}",
                resetTarget
                  ? lang === "ar"
                    ? resetTarget.name_ar || resetTarget.user_name
                    : resetTarget.name_en || resetTarget.user_name
                  : ""
              )}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => setResetTarget(null)}
              disabled={resetting}
            >
              {t("cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleResetResponse}
              disabled={resetting}
              data-testid="confirm-reset-response-btn"
            >
              {resetting ? "…" : t("confirm_reset_response")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
