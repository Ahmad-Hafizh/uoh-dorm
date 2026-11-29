"use client";

import axios from "axios";
import { useEffect, useState } from "react";
import { z } from "zod";
import { useForm, Controller } from "react-hook-form";
import { api, formatApiError } from "@/lib/api";
import { useI18n } from "@/context/I18nContext";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { COUNTRIES, getCountryLabel } from "@/constants/countries";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter
} from "@/components/ui/dialog";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuTrigger, DropdownMenuLabel, DropdownMenuSeparator
} from "@/components/ui/dropdown-menu";
import {
  Tooltip, TooltipContent, TooltipProvider, TooltipTrigger
} from "@/components/ui/tooltip";
import {
  Plus, Search, Trash2, Pencil, CheckCircle2, AlertCircle, ChevronDown,
  ArrowUpDown, ArrowUp, ArrowDown, GraduationCap, Printer, X,
  MessageCircle, Phone, Copy, FileWarning, Clock, UserCheck,
  ClipboardList, Loader2, RefreshCw, Building2, MapPin
} from "lucide-react";
import { toast } from "sonner";
import { useAuth } from "@/context/AuthContext";
import { Checkbox } from "@/components/ui/checkbox";
import FileUpload from "@/components/FileUpload";
import { FileThumb } from "@/components/FilePreview";
import { StudentTablePrintBuilder } from "@/components/StudentTablePrintBuilder";
import { StudentQuickViewDrawer } from "@/components/StudentQuickViewDrawer";
import { DEFAULT_SYSTEM_SETTINGS, type SystemSettingData } from "@/components/StudentPrintDocument";
import { buildTelUrl, buildWhatsAppUrl, formatSaudiPhoneForWA } from "@/lib/phone";
import {
  buildStudentWAMessage,
  getExpiryBadgeClasses,
  getExpiryInfo,
  getExpiryTooltipText,
  getStudentDisplayName,
  isStudentDocumentExpiringSoon,
  resolveStudentResidencyType,
} from "@/lib/studentExpiry";

export type ResidenceStatus = "INSIDE_SAKAN" | "OUTSIDE_SAKAN";
export type AcademicStatus = "ACTIVE" | "ON_LEAVE";
export type ResidencyType = "IQOMAH" | "STUDENT_VISA";
export type SortField =
  | "name"
  | "universityId"
  | "nationality"
  | "academicStatus"
  | "residenceStatus"
  | "program"
  | "residency_expiry";
export type SortOrder = "asc" | "desc";

export interface Student {
  id: string;
  email?: string;
  arabicName?: string;
  englishName?: string;
  full_name?: string;
  universityId?: string | number;
  arrivalDate?: string | null;
  programStudy?: string;
  academicYear?: string;
  residenceStatus?: ResidenceStatus;
  room_number?: string | null;
  address?: string | null;
  academicStatus?: AcademicStatus;
  adminNotes?: string | null;
  nationality: string;
  passport_number: string;
  passport_expiry: string;
  /** renamed from iqomah_number */
  residency_number: string;
  /** renamed from iqomah_expiry */
  residency_expiry: string;
  residency_type?: ResidencyType;
  phone: string;
  building?: string;
  program?: string;
  academic_year?: string;
  passport_file_id: string | null;
  /** renamed from iqomah_file_id */
  residency_file_id: string | null;
}

export interface StudyProgram {
  id: string;
  name_ar: string;
  name_en: string;
  created_at?: string;
}

// ─── Zod Schema & Form Types ──────────────────────────────────────────────────

export const studentFormSchema = z.object({
  email: z.string().optional(),
  password: z.string().optional(),
  arabicName: z.string().min(1, "الاسم بالعربي مطلوب / Arabic name is required"),
  englishName: z.string().min(1, "الاسم بالإنجليزية مطلوب / English name is required"),
  universityId: z.union([z.string(), z.number()]).transform((val) => String(val)).refine((v) => v.trim().length > 0, "الرقم الجامعي مطلوب / University ID is required"),
  arrivalDate: z.string().optional().nullable(),
  programStudy: z.string().min(1, "البرنامج الأكاديمي مطلوب / Academic program is required"),
  academicYear: z.string().min(1, "السنة الدراسية مطلوبة / Academic year is required"),
  residenceStatus: z.enum(["INSIDE_SAKAN", "OUTSIDE_SAKAN"]).default("INSIDE_SAKAN"),
  room_number: z.string().optional().nullable(),
  address: z.string().optional().nullable(),
  academicStatus: z.enum(["ACTIVE", "ON_LEAVE"]).default("ACTIVE"),
  adminNotes: z.string().optional().nullable(),
  nationality: z.string().min(1, "الجنسية مطلوبة / Nationality is required"),
  passport_number: z.string().min(1, "رقم الجواز مطلوب / Passport number is required"),
  passport_expiry: z.string().min(1, "تاريخ انتهاء الجواز مطلوب / Passport expiry is required"),
  residency_number: z
    .string()
    .min(10, "Nomor identitas minimal 10 digit")
    .regex(/^[234]\d{9}$/, "Nomor identitas harus 10 digit dan diawali dengan angka 2, 3, atau 4"),
  residency_expiry: z.string().min(1, "تاريخ انتهاء الهوية مطلوب / Identity expiry is required"),
  residency_type: z.enum(["IQOMAH", "STUDENT_VISA"]).default("IQOMAH"),
  phone: z.string().min(1, "رقم الهاتف مطلوب / Phone is required"),
  passport_file_id: z.string().nullable().optional(),
  residency_file_id: z.string().nullable().optional(),
});

export type StudentFormData = z.infer<typeof studentFormSchema>;

/** Detect ResidencyType from first digit of residency_number */
export function detectResidencyType(num?: string): ResidencyType | null {
  if (!num) return null;
  if (num.startsWith("2")) return "IQOMAH";
  if (num.startsWith("3") || num.startsWith("4")) return "STUDENT_VISA";
  return null;
}

/** Badge component for residency type inline indicator */
function ResidencyTypeBadge({ number }: { number?: string }) {
  if (!number) return null;
  if (number.startsWith("2")) {
    return (
      <Badge
        variant="outline"
        className="border-blue-400 bg-blue-50 text-blue-700 font-medium text-xs mt-1 inline-flex items-center gap-1"
        data-testid="badge-iqomah"
      >
        Hawiyyah Muqim (Iqomah)
      </Badge>
    );
  }
  if (number.startsWith("3") || number.startsWith("4")) {
    return (
      <Badge
        variant="outline"
        className="border-emerald-400 bg-emerald-50 text-emerald-700 font-medium text-xs mt-1 inline-flex items-center gap-1"
        data-testid="badge-student-visa"
      >
        Visa Ta'limiyyah (Zair)
      </Badge>
    );
  }
  return null;
}

const customZodResolver =
  (schema: z.ZodType<any>, isEditing: boolean) =>
  async (data: StudentFormData) => {
    const result = schema.safeParse(data);
    const errors: Record<string, any> = {};

    if (!result.success) {
      for (const issue of result.error.issues) {
        const field = issue.path[0] as string;
        if (!errors[field]) {
          errors[field] = { type: issue.code, message: issue.message };
        }
      }
    }

    if (!isEditing) {
      if (!data.email || !data.email.trim()) {
        errors.email = { type: "required", message: "Email is required" };
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
        errors.email = { type: "invalid", message: "Invalid email format" };
      }
      if (!data.password || !data.password.trim()) {
        errors.password = { type: "required", message: "Password is required" };
      }
    }

    if (data.residenceStatus === "INSIDE_SAKAN" && (!data.room_number || !data.room_number.trim())) {
      errors.room_number = { type: "required", message: "Room number is required" };
    }
    if (data.residenceStatus === "OUTSIDE_SAKAN" && (!data.address || !data.address.trim())) {
      errors.address = { type: "required", message: "Address is required" };
    }

    if (Object.keys(errors).length > 0) {
      return { values: {}, errors };
    }

    return { values: result.data || data, errors: {} };
  };

const EMPTY_FORM: StudentFormData = {
  email: "",
  password: "",
  arabicName: "",
  englishName: "",
  universityId: "",
  arrivalDate: "",
  programStudy: "",
  academicYear: "2026/2027",
  residenceStatus: "INSIDE_SAKAN",
  room_number: "",
  address: "",
  academicStatus: "ACTIVE",
  adminNotes: "",
  nationality: "",
  passport_number: "",
  passport_expiry: "",
  residency_number: "",
  residency_expiry: "",
  residency_type: "IQOMAH",
  phone: "",
  passport_file_id: null,
  residency_file_id: null,
};

export default function Students() {
  const { t, lang, dir } = useI18n();
  const isRtl = dir === "rtl";
  const { user } = useAuth();
  const [rows, setRows] = useState<Student[]>([]);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("all");
  const [sortField, setSortField] = useState<SortField>("name");
  const [sortOrder, setSortOrder] = useState<SortOrder>("asc");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [saving, setSaving] = useState(false);

  // React Hook Form for Add / Edit Student
  const {
    register,
    handleSubmit,
    control,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<StudentFormData>({
    resolver: customZodResolver(studentFormSchema, Boolean(editing)),
    defaultValues: EMPTY_FORM,
  });

  const watchedResidencyNumber = watch("residency_number");
  const watchedResidenceStatus = watch("residenceStatus");

  // Real-time auto-detect residency_type based on first digit of residency_number
  useEffect(() => {
    if (!watchedResidencyNumber) return;
    if (watchedResidencyNumber.startsWith("2")) {
      setValue("residency_type", "IQOMAH", { shouldValidate: false });
    } else if (
      watchedResidencyNumber.startsWith("3") ||
      watchedResidencyNumber.startsWith("4")
    ) {
      setValue("residency_type", "STUDENT_VISA", { shouldValidate: false });
    }
  }, [watchedResidencyNumber, setValue]);

  // Quick residence status change modal
  const [residenceModalOpen, setResidenceModalOpen] = useState(false);
  const [selectedStudentForResidence, setSelectedStudentForResidence] = useState<Student | null>(null);
  const [residenceFormStatus, setResidenceFormStatus] = useState<ResidenceStatus>("INSIDE_SAKAN");
  const [residenceFormRoom, setResidenceFormRoom] = useState("");
  const [residenceFormAddress, setResidenceFormAddress] = useState("");
  const [savingResidence, setSavingResidence] = useState(false);

  // Study Programs State & Admin Management
  const [programs, setPrograms] = useState<StudyProgram[]>([]);
  const [programsModalOpen, setProgramsModalOpen] = useState(false);
  const [programFormOpen, setProgramFormOpen] = useState(false);
  const [editingProgram, setEditingProgram] = useState<StudyProgram | null>(null);
  const [programForm, setProgramForm] = useState({ name_ar: "", name_en: "" });
  const [savingProgram, setSavingProgram] = useState(false);
  const [programSearch, setProgramSearch] = useState("");

  // Student Selection, Bulk Actions, Quick-View Drawer & Table Print Builder (ADMIN & STAFF)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [printBuilderOpen, setPrintBuilderOpen] = useState(false);
  const [printBuilderScope, setPrintBuilderScope] = useState<"selected" | "filtered" | "all" | undefined>(undefined);
  const [systemSettings, setSystemSettings] = useState<SystemSettingData>(DEFAULT_SYSTEM_SETTINGS);
  const [quickViewStudentId, setQuickViewStudentId] = useState<string | null>(null);
  const [bulkUpdating, setBulkUpdating] = useState(false);

  const reloadPrograms = async () => {
    try {
      const { data } = await api.get("/programs");
      setPrograms(Array.isArray(data) ? data : []);
    } catch {}
  };

  const load = async () => {
    try {
      const [{ data: studentsData }, { data: programsData }, { data: settingsData }] = await Promise.all([
        api.get("/students"),
        api.get("/programs").catch(() => ({ data: [] })),
        api.get("/settings/system").catch(() => ({ data: null })),
      ]);
      setRows(studentsData);
      setPrograms(Array.isArray(programsData) ? programsData : []);
      if (settingsData) {
        setSystemSettings({ ...DEFAULT_SYSTEM_SETTINGS, ...settingsData });
      }
    } catch (e) {
      toast.error(formatApiError(axios.isAxiosError(e) ? e.response?.data?.detail : undefined));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openNewProgram = () => {
    setEditingProgram(null);
    setProgramForm({ name_ar: "", name_en: "" });
    setProgramFormOpen(true);
  };

  const openEditProgram = (prog: StudyProgram) => {
    setEditingProgram(prog);
    setProgramForm({ name_ar: prog.name_ar, name_en: prog.name_en });
    setProgramFormOpen(true);
  };

  const saveProgram = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!programForm.name_ar.trim() || !programForm.name_en.trim()) {
      toast.error(lang === "ar" ? "يرجى إدخال اسم البرنامج بالعربية والإنجليزية" : "Please provide both Arabic and English names");
      return;
    }
    setSavingProgram(true);
    try {
      if (editingProgram) {
        await api.patch(`/programs/${editingProgram.id}`, programForm);
        toast.success(t("program_updated"));
      } else {
        await api.post("/programs", programForm);
        toast.success(t("program_added"));
      }
      setProgramFormOpen(false);
      setEditingProgram(null);
      setProgramForm({ name_ar: "", name_en: "" });
      await reloadPrograms();
    } catch (err) {
      toast.error(formatApiError(axios.isAxiosError(err) ? err.response?.data?.detail : undefined));
    } finally {
      setSavingProgram(false);
    }
  };

  const deleteProgram = async (prog: StudyProgram) => {
    if (!confirm(t("confirm_delete_program"))) return;
    try {
      await api.delete(`/programs/${prog.id}`);
      toast.success(t("program_deleted"));
      await reloadPrograms();
    } catch (err) {
      toast.error(formatApiError(axios.isAxiosError(err) ? err.response?.data?.detail : undefined));
    }
  };

  const getProgramDisplay = (val?: string) => {
    if (!val) return "—";
    const found = programs.find(
      (p) => p.id === val || p.name_ar === val || p.name_en === val
    );
    if (!found) return val;
    return lang === "ar" ? found.name_ar : found.name_en;
  };

  const openNew = () => {
    setEditing(null);
    reset({
      ...EMPTY_FORM,
      programStudy: programs[0]?.name_ar || "",
    });
    setOpen(true);
  };

  const openEdit = (r: Student) => {
    setEditing(r);
    const rawProg = r.programStudy || r.program || "";
    const matched = programs.find(
      (p) => p.id === rawProg || p.name_ar === rawProg || p.name_en === rawProg
    );
    const resolvedProgram = matched ? matched.name_ar : rawProg;

    const resNumber = r.residency_number || (r as any).iqomah_number || "";
    const resType =
      r.residency_type ||
      (resNumber.startsWith("3") || resNumber.startsWith("4")
        ? "STUDENT_VISA"
        : "IQOMAH");

    reset({
      email: "",
      password: "",
      arabicName: r.arabicName || r.full_name || "",
      englishName: r.englishName || r.full_name || "",
      universityId: String(r.universityId || ""),
      arrivalDate: r.arrivalDate ? String(r.arrivalDate).split("T")[0] : "",
      programStudy: resolvedProgram,
      academicYear: r.academicYear || r.academic_year || "2026/2027",
      residenceStatus: r.residenceStatus || "INSIDE_SAKAN",
      room_number: r.room_number || "",
      address: r.address || "",
      academicStatus: r.academicStatus || "ACTIVE",
      adminNotes: r.adminNotes || "",
      nationality: r.nationality || "",
      passport_number: r.passport_number || "",
      passport_expiry: r.passport_expiry ? String(r.passport_expiry).split("T")[0] : "",
      residency_number: resNumber,
      residency_expiry: r.residency_expiry
        ? String(r.residency_expiry).split("T")[0]
        : (r as any).iqomah_expiry
        ? String((r as any).iqomah_expiry).split("T")[0]
        : "",
      residency_type: resType,
      phone: r.phone || "",
      passport_file_id: r.passport_file_id || null,
      residency_file_id: r.residency_file_id || (r as any).iqomah_file_id || null,
    });
    setOpen(true);
  };

  const onFormSubmit = async (data: StudentFormData) => {
    setSaving(true);
    try {
      // Auto-infer residency_type secara otomatis sebelum submit berdasarkan residency_number
      let inferredType: "IQOMAH" | "STUDENT_VISA" = "IQOMAH";
      if (data.residency_number.startsWith("2")) {
        inferredType = "IQOMAH";
      } else if (
        data.residency_number.startsWith("3") ||
        data.residency_number.startsWith("4")
      ) {
        inferredType = "STUDENT_VISA";
      }

      const payload = {
        ...data,
        residency_type: inferredType,
        full_name: data.englishName || data.arabicName,
        program: data.programStudy,
        academic_year: data.academicYear,
        // sync backward compatibility
        iqomah_number: data.residency_number,
        iqomah_expiry: data.residency_expiry,
        iqomah_file_id: data.residency_file_id,
      };

      if (editing) {
        const { password, email, ...updates } = payload;
        await api.patch(`/students/${editing.id}`, updates);
        toast.success(lang === "ar" ? "تم تحديث بيانات الطالب بنجاح" : "Student updated successfully");
      } else {
        await api.post("/students", payload);
        toast.success(lang === "ar" ? "تمت إضافة الطالب بنجاح" : "Student created successfully");
      }
      setOpen(false);
      load();
    } catch (e) {
      toast.error(formatApiError(axios.isAxiosError(e) ? e.response?.data?.detail : undefined));
    } finally {
      setSaving(false);
    }
  };

  const del = async (id: string) => {
    if (!window.confirm(lang === "ar" ? "هل أنت متأكد من حذف هذا الطالب؟" : "Delete student?")) return;
    try {
      await api.delete(`/students/${id}`);
      setSelectedIds((prev) => {
        if (!prev.has(id)) return prev;
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      toast.success(lang === "ar" ? "تم حذف الطالب" : "Deleted");
      load();
    } catch (e) {
      toast.error(formatApiError(axios.isAxiosError(e) ? e.response?.data?.detail : undefined));
    }
  };

  // Quick change academic status
  const updateAcademicStatus = async (student: Student, newStatus: AcademicStatus) => {
    try {
      await api.patch(`/students/${student.id}`, { academicStatus: newStatus });
      setRows((prev) =>
        prev.map((r) => (r.id === student.id ? { ...r, academicStatus: newStatus } : r))
      );
      toast.success(
        lang === "ar"
          ? `تم تحديث الحالة الأكاديمية إلى: ${newStatus === "ACTIVE" ? "منتظم" : "مجاز / مؤجل"}`
          : `Academic status updated to ${newStatus === "ACTIVE" ? "Active" : "On Leave"}`
      );
    } catch (e) {
      toast.error(formatApiError(axios.isAxiosError(e) ? e.response?.data?.detail : undefined));
    }
  };

  // Quick change residence status modal
  const openResidenceModal = (student: Student) => {
    setSelectedStudentForResidence(student);
    setResidenceFormStatus(student.residenceStatus || "INSIDE_SAKAN");
    setResidenceFormRoom(student.room_number || "");
    setResidenceFormAddress(student.address || "");
    setResidenceModalOpen(true);
  };

  const saveResidenceStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentForResidence) return;
    setSavingResidence(true);
    try {
      const updates = {
        residenceStatus: residenceFormStatus,
        room_number: residenceFormStatus === "INSIDE_SAKAN" ? residenceFormRoom : null,
        address: residenceFormStatus === "OUTSIDE_SAKAN" ? residenceFormAddress : null,
      };
      await api.patch(`/students/${selectedStudentForResidence.id}`, updates);
      setRows((prev) =>
        prev.map((r) =>
          r.id === selectedStudentForResidence.id ? { ...r, ...updates } : r
        )
      );
      toast.success(
        lang === "ar"
          ? `تم تحديث حالة السكن إلى: ${residenceFormStatus === "INSIDE_SAKAN" ? "داخل السكن" : "خارج السكن"}`
          : `Residence status updated to ${residenceFormStatus === "INSIDE_SAKAN" ? "Inside Dorm" : "Outside Dorm"}`
      );
      setResidenceModalOpen(false);
    } catch (e) {
      toast.error(formatApiError(axios.isAxiosError(e) ? e.response?.data?.detail : undefined));
    } finally {
      setSavingResidence(false);
    }
  };

  const searchLower = search.toLowerCase();
  const bySearch = rows.filter((r) => {
    const arabic = r.arabicName || "";
    const english = r.englishName || "";
    const full = r.full_name || "";
    const univId = String(r.universityId || "");
    const nat = r.nationality || "";
    const room = r.room_number || "";
    const addr = r.address || "";
    const residency = r.residency_number || "";
    const pass = r.passport_number || "";
    const phone = r.phone || "";
    return (
      (arabic + " " + english + " " + full + " " + univId + " " + nat + " " + room + " " + addr + " " + residency + " " + pass + " " + phone)
        .toLowerCase()
        .includes(searchLower)
    );
  });

  const counts = {
    all: bySearch.length,
    active: bySearch.filter((r) => (r.academicStatus || "ACTIVE") === "ACTIVE").length,
    on_leave: bySearch.filter((r) => r.academicStatus === "ON_LEAVE").length,
    inside_sakan: bySearch.filter((r) => (r.residenceStatus || "INSIDE_SAKAN") === "INSIDE_SAKAN").length,
    outside_sakan: bySearch.filter((r) => r.residenceStatus === "OUTSIDE_SAKAN").length,
    missing_passport: bySearch.filter((r) => !r.passport_file_id).length,
    missing_iqomah: bySearch.filter((r) => !r.residency_file_id).length,
    missing_any: bySearch.filter((r) => !r.passport_file_id || !r.residency_file_id).length,
    expiring_soon: bySearch.filter((r) => isStudentDocumentExpiringSoon(r)).length,
  };

  const filtered = bySearch.filter((r) => {
    if (tab === "active") return (r.academicStatus || "ACTIVE") === "ACTIVE";
    if (tab === "on_leave") return r.academicStatus === "ON_LEAVE";
    if (tab === "inside_sakan") return (r.residenceStatus || "INSIDE_SAKAN") === "INSIDE_SAKAN";
    if (tab === "outside_sakan") return r.residenceStatus === "OUTSIDE_SAKAN";
    if (tab === "missing_passport") return !r.passport_file_id;
    if (tab === "missing_iqomah") return !r.residency_file_id;
    if (tab === "missing_any") return !r.passport_file_id || !r.residency_file_id;
    if (tab === "expiring_soon") return isStudentDocumentExpiringSoon(r);
    return true;
  });

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortOrder("asc");
    }
  };

  const sorted = [...filtered].sort((a, b) => {
    let valA = "";
    let valB = "";

    switch (sortField) {
      case "name":
        valA = (lang === "ar" ? (a.arabicName || a.full_name) : (a.englishName || a.full_name)) || "";
        valB = (lang === "ar" ? (b.arabicName || b.full_name) : (b.englishName || b.full_name)) || "";
        break;
      case "universityId":
        valA = String(a.universityId || "");
        valB = String(b.universityId || "");
        break;
      case "nationality":
        valA = getCountryLabel(a.nationality, lang) || a.nationality || "";
        valB = getCountryLabel(b.nationality, lang) || b.nationality || "";
        break;
      case "academicStatus":
        valA = a.academicStatus || "ACTIVE";
        valB = b.academicStatus || "ACTIVE";
        break;
      case "residenceStatus":
        valA = (a.residenceStatus || "INSIDE_SAKAN") + (a.room_number || a.address || "");
        valB = (b.residenceStatus || "INSIDE_SAKAN") + (b.room_number || b.address || "");
        break;
      case "program":
        valA = getProgramDisplay(a.programStudy || a.program);
        valB = getProgramDisplay(b.programStudy || b.program);
        break;
      case "residency_expiry":
        valA = a.residency_expiry || "";
        valB = b.residency_expiry || "";
        break;
    }

    const comparison = valA.localeCompare(valB, lang === "ar" ? "ar" : "en", {
      numeric: true,
      sensitivity: "base",
    });
    return sortOrder === "asc" ? comparison : -comparison;
  });

  const roleUpper = (user ? String(user.role) : "").toUpperCase();
  const isAdmin = roleUpper === "ADMIN";
  const isAdminOrStaff = roleUpper === "ADMIN" || roleUpper === "STAFF";
  const canDelete = isAdmin;

  const visibleIds = sorted.map((s) => s.id);
  const allVisibleSelected =
    visibleIds.length > 0 && visibleIds.every((id) => selectedIds.has(id));
  const someVisibleSelected =
    visibleIds.some((id) => selectedIds.has(id)) && !allVisibleSelected;

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAllVisible = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) {
        visibleIds.forEach((id) => next.delete(id));
      } else {
        visibleIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const clearSelection = () => setSelectedIds(new Set());

  const openPrintBuilder = (scope?: "selected" | "filtered" | "all") => {
    setPrintBuilderScope(scope);
    setPrintBuilderOpen(true);
  };

  const copyToClipboard = async (text: string, successMsg: string, emptyMsg?: string) => {
    if (!text.trim()) {
      toast.error(emptyMsg || t("no_data"));
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      toast.success(successMsg);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      toast.success(successMsg);
    }
  };

  const handleCopySinglePhone = (phone?: string) => {
    const trimmed = (phone || "").trim();
    if (!trimmed) {
      toast.error(t("no_phone_number"));
      return;
    }
    void copyToClipboard(trimmed, t("phone_copied_toast"), t("no_phone_number"));
  };

  const getSelectedStudents = (): Student[] => {
    const inSorted = sorted.filter((r) => selectedIds.has(r.id));
    const seen = new Set(inSorted.map((r) => r.id));
    const rest = rows.filter((r) => selectedIds.has(r.id) && !seen.has(r.id));
    return [...inSorted, ...rest];
  };

  const handleCopyWAGroupList = () => {
    const list = getSelectedStudents();
    if (list.length === 0) {
      toast.error(t("no_data"));
      return;
    }
    const lines = list.map((s, idx) => {
      const name = getStudentDisplayName(s, lang);
      const isInside = (s.residenceStatus || "INSIDE_SAKAN") === "INSIDE_SAKAN";
      const locationLabel = isInside
        ? s.room_number
          ? `${t("room")} ${s.room_number}`
          : t("inside_sakan")
        : t("outside_sakan");
      return `${idx + 1}. ${name} — ${locationLabel}`;
    });
    const successMsg = t("wa_group_list_copied").replace("{count}", String(list.length));
    void copyToClipboard(lines.join("\n"), successMsg);
  };

  const handleCopySelectedPhones = () => {
    const list = getSelectedStudents();
    const seen = new Set<string>();
    const validPhones: string[] = [];
    for (const s of list) {
      const trimmed = (s.phone || "").trim();
      if (!trimmed || !formatSaudiPhoneForWA(trimmed)) continue;
      if (!seen.has(trimmed)) {
        seen.add(trimmed);
        validPhones.push(trimmed);
      }
    }
    const successMsg = t("numbers_copied_toast").replace("{count}", String(validPhones.length));
    void copyToClipboard(validPhones.join("\n"), successMsg, t("no_phones_to_copy"));
  };

  const handleBulkUpdateStatus = async (payload: {
    residenceStatus?: ResidenceStatus;
    academicStatus?: AcademicStatus;
  }) => {
    const targets = getSelectedStudents();
    if (targets.length === 0 || bulkUpdating) return;
    setBulkUpdating(true);
    try {
      const succeededIds = new Set<string>();
      for (const s of targets) {
        try {
          await api.patch(`/students/${s.id}`, payload);
          succeededIds.add(s.id);
        } catch {
          // continue updating remaining selected students
        }
      }

      if (succeededIds.size > 0) {
        setRows((prev) =>
          prev.map((r) => (succeededIds.has(r.id) ? { ...r, ...payload } : r))
        );
      }

      if (succeededIds.size === targets.length) {
        toast.success(
          t("bulk_status_updated").replace("{count}", String(succeededIds.size))
        );
      } else if (succeededIds.size > 0) {
        toast.warning(
          t("bulk_status_partial_error")
            .replace("{success}", String(succeededIds.size))
            .replace("{total}", String(targets.length))
        );
      } else {
        toast.error(formatApiError(undefined));
      }
    } finally {
      setBulkUpdating(false);
    }
  };

  const quickViewStudent = quickViewStudentId
    ? rows.find((r) => r.id === quickViewStudentId) ?? null
    : null;

  return (
    <TooltipProvider delayDuration={200}>
    <div className="space-y-6 print:hidden" data-testid="students-page">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900">{t("students")}</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {rows.length} {t("students").toLowerCase()}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdminOrStaff && (
            <Button
              variant="outline"
              onClick={() => openPrintBuilder(selectedIds.size > 0 ? "selected" : "filtered")}
              className="gap-2 border-primary/30 text-primary hover:bg-primary/5 hover:text-primary"
              data-testid="print-build-table-btn"
            >
              <Printer className="h-4 w-4" />
              <span>{t("print_table_builder")}</span>
              {selectedIds.size > 0 && (
                <Badge
                  variant="secondary"
                  className="bg-primary text-primary-foreground text-[10px] px-1.5 py-0 h-4 tabular-nums"
                >
                  {selectedIds.size}
                </Badge>
              )}
            </Button>
          )}

          {isAdmin && (
            <Button
              variant="outline"
              onClick={() => setProgramsModalOpen(true)}
              className="gap-2"
              data-testid="manage-programs-btn"
            >
              <GraduationCap className="h-4 w-4 text-indigo-600" />
              {t("manage_programs")}
            </Button>
          )}

          {/* Add / Edit Student Dialog */}
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button onClick={openNew} className="gap-2" data-testid="add-student-btn">
                <Plus className="h-4 w-4" /> {t("add_student")}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>{editing ? t("edit") : t("add_student")}</DialogTitle>
              </DialogHeader>
              <form onSubmit={handleSubmit(onFormSubmit)} className="grid gap-4 sm:grid-cols-2 pt-2" data-testid="student-form">
                <input type="hidden" {...register("residency_type")} />

                {!editing && (
                  <>
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {t("email")} <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        type="email"
                        {...register("email")}
                        className={errors.email ? "border-destructive" : ""}
                        data-testid="student-email"
                      />
                      {errors.email && (
                        <p className="text-[11px] text-destructive">{errors.email.message}</p>
                      )}
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {t("password")} <span className="text-destructive">*</span>
                      </Label>
                      <Input
                        type="password"
                        {...register("password")}
                        className={errors.password ? "border-destructive" : ""}
                        data-testid="student-password"
                      />
                      {errors.password && (
                        <p className="text-[11px] text-destructive">{errors.password.message}</p>
                      )}
                    </div>
                  </>
                )}

                {/* Arabic Name & English Name */}
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {lang === "ar" ? "الاسم بالعربي" : t("arabic_name")} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    {...register("arabicName")}
                    className={errors.arabicName ? "border-destructive" : ""}
                    data-testid="student-arabic-name"
                  />
                  {errors.arabicName && (
                    <p className="text-[11px] text-destructive">{errors.arabicName.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {lang === "ar" ? "الاسم بالإنجليزية" : t("english_name")} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    {...register("englishName")}
                    className={errors.englishName ? "border-destructive" : ""}
                    data-testid="student-english-name"
                  />
                  {errors.englishName && (
                    <p className="text-[11px] text-destructive">{errors.englishName.message}</p>
                  )}
                </div>

                {/* University ID & Arrival Date */}
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {lang === "ar" ? "الرقم الجامعي" : t("university_id")} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    {...register("universityId")}
                    className={errors.universityId ? "border-destructive" : ""}
                    data-testid="student-university-id"
                  />
                  {errors.universityId && (
                    <p className="text-[11px] text-destructive">{errors.universityId.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {lang === "ar" ? "تاريخ الوصول" : t("arrival_date")}
                  </Label>
                  <Input
                    type="date"
                    {...register("arrivalDate")}
                    data-testid="student-arrival-date"
                  />
                </div>

                {/* Academic Status Select */}
                <Controller
                  control={control}
                  name="academicStatus"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs">{lang === "ar" ? "الحالة الأكاديمية" : t("academic_status")}</Label>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger data-testid="academic-status-select">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ACTIVE">
                            {lang === "ar" ? "منتظم (Active)" : t("status_active")}
                          </SelectItem>
                          <SelectItem value="ON_LEAVE">
                            {lang === "ar" ? "مجاز / مؤجل (On Leave)" : t("status_on_leave")}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                />

                {/* Residence Status Select */}
                <Controller
                  control={control}
                  name="residenceStatus"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs">{lang === "ar" ? "حالة السكن" : t("residence_status")}</Label>
                      <Select value={field.value} onValueChange={field.onChange}>
                        <SelectTrigger data-testid="residence-status-select">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="INSIDE_SAKAN">
                            {lang === "ar" ? "داخل السكن (Inside Dorm)" : t("inside_sakan")}
                          </SelectItem>
                          <SelectItem value="OUTSIDE_SAKAN">
                            {lang === "ar" ? "خارج السكن (Outside Dorm)" : t("outside_sakan")}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  )}
                />

                {/* Conditional: Room Number vs Address */}
                {watchedResidenceStatus === "INSIDE_SAKAN" ? (
                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {lang === "ar" ? "رقم الغرفة" : t("room_number")} <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      {...register("room_number")}
                      className={errors.room_number ? "border-destructive" : ""}
                      data-testid="student-room-number"
                    />
                    {errors.room_number && (
                      <p className="text-[11px] text-destructive">{errors.room_number.message}</p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label className="text-xs">
                      {lang === "ar" ? "عنوان السكن" : t("residence_address")} <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      {...register("address")}
                      className={errors.address ? "border-destructive" : ""}
                      data-testid="student-address"
                    />
                    {errors.address && (
                      <p className="text-[11px] text-destructive">{errors.address.message}</p>
                    )}
                  </div>
                )}

                {/* Nationality */}
                <Controller
                  control={control}
                  name="nationality"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs">
                        {t("nationality")} <span className="text-destructive">*</span>
                      </Label>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger data-testid="nationality-select" className={errors.nationality ? "border-destructive" : ""}>
                          <SelectValue placeholder="—">
                            {field.value ? getCountryLabel(field.value, lang) : null}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent className="max-h-72">
                          {COUNTRIES.map((c) => (
                            <SelectItem key={c.en} value={c.en}>
                              {lang === "ar" ? c.ar : c.en}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      {errors.nationality && (
                        <p className="text-[11px] text-destructive">{errors.nationality.message}</p>
                      )}
                    </div>
                  )}
                />

                {/* Academic Program & Year */}
                <Controller
                  control={control}
                  name="programStudy"
                  render={({ field }) => (
                    <div className="space-y-1.5">
                      <Label className="text-xs font-semibold">
                        {lang === "ar" ? "البرنامج الأكاديمي" : t("program")}{" "}
                        <span className="text-destructive">*</span>
                      </Label>
                      <Select value={field.value || ""} onValueChange={field.onChange}>
                        <SelectTrigger className="w-full text-xs bg-white" data-testid="program-select">
                          <SelectValue placeholder={t("select_program")}>
                            {field.value ? getProgramDisplay(field.value) : null}
                          </SelectValue>
                        </SelectTrigger>
                        <SelectContent className="max-h-60">
                          {programs.map((p) => {
                            const primary = lang === "ar" ? p.name_ar : p.name_en;
                            const secondary = lang === "ar" ? p.name_en : p.name_ar;
                            return (
                              <SelectItem key={p.id} value={p.name_ar}>
                                <span>{primary}</span>
                                {secondary && (
                                  <span className="text-muted-foreground text-[11px] ms-1.5 opacity-70">
                                    ({secondary})
                                  </span>
                                )}
                              </SelectItem>
                            );
                          })}
                          {field.value && !programs.some((p) => p.name_ar === field.value) && (
                            <SelectItem value={field.value}>{field.value}</SelectItem>
                          )}
                        </SelectContent>
                      </Select>
                      {errors.programStudy && (
                        <p className="text-[11px] text-destructive">{errors.programStudy.message}</p>
                      )}
                    </div>
                  )}
                />

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {lang === "ar" ? "السنة الدراسية" : t("academic_year")}{" "}
                    <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    {...register("academicYear")}
                    className={errors.academicYear ? "border-destructive" : ""}
                    data-testid="student-academic-year"
                  />
                  {errors.academicYear && (
                    <p className="text-[11px] text-destructive">{errors.academicYear.message}</p>
                  )}
                </div>

                {/* Phone & ID Details */}
                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {t("phone")} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    {...register("phone")}
                    className={errors.phone ? "border-destructive" : ""}
                    data-testid="student-phone"
                  />
                  {errors.phone && (
                    <p className="text-[11px] text-destructive">{errors.phone.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {t("passport")} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    {...register("passport_number")}
                    className={errors.passport_number ? "border-destructive" : ""}
                    data-testid="student-passport-number"
                  />
                  {errors.passport_number && (
                    <p className="text-[11px] text-destructive">{errors.passport_number.message}</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {t("passport_expiry")} <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    type="date"
                    {...register("passport_expiry")}
                    className={errors.passport_expiry ? "border-destructive" : ""}
                    data-testid="student-passport-expiry"
                  />
                  {errors.passport_expiry && (
                    <p className="text-[11px] text-destructive">{errors.passport_expiry.message}</p>
                  )}
                </div>

                {/* Identity Number with Auto-Detection & Real-time Badge */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label className="text-xs">
                      {lang === "ar" ? "رقم الهوية (إقامة / زائر)" : "Nomor Identitas (Iqomah / Zair)"}
                      <span className="text-destructive ms-0.5">*</span>
                    </Label>
                  </div>
                  <Input
                    {...register("residency_number", {
                      onChange: (e) => {
                        const val = e.target.value;
                        if (val.startsWith("2")) {
                          setValue("residency_type", "IQOMAH");
                        } else if (val.startsWith("3") || val.startsWith("4")) {
                          setValue("residency_type", "STUDENT_VISA");
                        }
                      },
                    })}
                    placeholder="Contoh: 2553322559 atau 4344396017"
                    inputMode="numeric"
                    className={errors.residency_number ? "border-destructive" : ""}
                    data-testid="residency-number-input"
                  />
                  <ResidencyTypeBadge number={watchedResidencyNumber} />
                  {errors.residency_number && (
                    <p className="text-[11px] text-destructive mt-1">
                      {errors.residency_number.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">
                    {lang === "ar" ? "انتهاء صلاحية الهوية" : "Identity Expiry Date"}{" "}
                    <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    type="date"
                    {...register("residency_expiry")}
                    className={errors.residency_expiry ? "border-destructive" : ""}
                    data-testid="student-residency-expiry"
                  />
                  {errors.residency_expiry && (
                    <p className="text-[11px] text-destructive">{errors.residency_expiry.message}</p>
                  )}
                </div>

                {/* Admin Notes */}
                <div className="sm:col-span-2 space-y-1.5">
                  <Label className="text-xs">{lang === "ar" ? "ملاحظات الإدارة" : t("admin_notes")}</Label>
                  <Input
                    {...register("adminNotes")}
                    placeholder={lang === "ar" ? "ملاحظات إدارية خاصة بالطالب…" : "Admin notes..."}
                    data-testid="student-admin-notes"
                  />
                </div>

                {/* Document Scans */}
                <div className="sm:col-span-2 grid gap-3 sm:grid-cols-2 pt-2 border-t border-slate-100">
                  <Controller
                    control={control}
                    name="passport_file_id"
                    render={({ field }) => (
                      <div className="space-y-1.5">
                        <Label className="text-xs">{t("passport_file")}</Label>
                        <FileUpload
                          kind="passport"
                          value={field.value ?? null}
                          onChange={field.onChange}
                          label={t("upload")}
                        />
                      </div>
                    )}
                  />

                  <Controller
                    control={control}
                    name="residency_file_id"
                    render={({ field }) => (
                      <div className="space-y-1.5">
                        <Label className="text-xs">
                          {lang === "ar" ? "صورة الهوية (إقامة / زائر)" : "Identity Document Scan"}
                        </Label>
                        <FileUpload
                          kind="iqomah"
                          value={field.value ?? null}
                          onChange={field.onChange}
                          label={t("upload")}
                        />
                      </div>
                    )}
                  />
                </div>

                <DialogFooter className="sm:col-span-2">
                  <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                    {t("cancel")}
                  </Button>
                  <Button type="submit" disabled={saving} data-testid="student-submit">
                    {saving ? "…" : t("save")}
                  </Button>
                </DialogFooter>
              </form>
          </DialogContent>
        </Dialog>
        </div>
      </div>

      {/* Filter Tabs, Search & Sort Toolbar */}
      <div className="flex flex-col gap-3">
        <Tabs value={tab} onValueChange={setTab} data-testid="students-filter">
          <TabsList className="bg-slate-100 h-auto p-1 gap-1 flex-wrap">
            <TabsTrigger value="all" className="gap-1.5" data-testid="tab-all">
              {t("all")}
              <span className="text-[10px] rounded-full bg-white px-1.5 py-0.5 tabular-nums font-semibold text-slate-600">
                {counts.all}
              </span>
            </TabsTrigger>
            <TabsTrigger value="active" className="gap-1.5" data-testid="tab-active">
              {lang === "ar" ? "منتظمون" : t("active_students")}
              <span className="text-[10px] rounded-full bg-emerald-100 text-emerald-800 px-1.5 py-0.5 tabular-nums font-semibold">
                {counts.active}
              </span>
            </TabsTrigger>
            <TabsTrigger value="on_leave" className="gap-1.5" data-testid="tab-on-leave">
              {lang === "ar" ? "مجازون / مؤجلون" : t("on_leave_students")}
              <span className={`text-[10px] rounded-full px-1.5 py-0.5 tabular-nums font-semibold ${counts.on_leave ? "bg-amber-100 text-amber-800" : "bg-white text-slate-600"}`}>
                {counts.on_leave}
              </span>
            </TabsTrigger>
            <TabsTrigger value="inside_sakan" className="gap-1.5" data-testid="tab-inside-sakan">
              {lang === "ar" ? "داخل السكن" : t("inside_sakan")}
              <span className="text-[10px] rounded-full bg-white px-1.5 py-0.5 tabular-nums font-semibold text-slate-600">
                {counts.inside_sakan}
              </span>
            </TabsTrigger>
            <TabsTrigger value="outside_sakan" className="gap-1.5" data-testid="tab-outside-sakan">
              {lang === "ar" ? "خارج السكن" : t("outside_sakan")}
              <span className="text-[10px] rounded-full bg-white px-1.5 py-0.5 tabular-nums font-semibold text-slate-600">
                {counts.outside_sakan}
              </span>
            </TabsTrigger>
            <TabsTrigger value="missing_any" className="gap-1.5" data-testid="tab-missing-any">
              {t("missing_docs")}
              <span className={`text-[10px] rounded-full px-1.5 py-0.5 tabular-nums font-semibold ${counts.missing_any ? "bg-red-100 text-red-800" : "bg-white text-slate-600"}`}>
                {counts.missing_any}
              </span>
            </TabsTrigger>
            <TabsTrigger value="expiring_soon" className="gap-1.5" data-testid="tab-expiring-soon">
              <Clock className="h-3.5 w-3.5 text-amber-600" />
              {t("expiring_soon")}
              <span className={`text-[10px] rounded-full px-1.5 py-0.5 tabular-nums font-semibold ${counts.expiring_soon ? "bg-amber-100 text-amber-800" : "bg-white text-slate-600"}`}>
                {counts.expiring_soon}
              </span>
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="relative w-full sm:max-w-xs">
            <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t("search")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="ps-9"
              data-testid="student-search"
            />
          </div>

          <div className="flex items-center gap-2 ms-auto">
            <span className="text-xs text-muted-foreground whitespace-nowrap">
              {lang === "ar" ? "ترتيب حسب:" : t("sort_by") + ":"}
            </span>
            <Select
              value={`${sortField}-${sortOrder}`}
              onValueChange={(val) => {
                const [f, o] = val.split("-") as [SortField, SortOrder];
                setSortField(f);
                setSortOrder(o);
              }}
            >
              <SelectTrigger className="w-[200px] h-9 text-xs" data-testid="sort-select">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                <SelectItem value="name-asc">{lang === "ar" ? "الاسم (أ – ي)" : t("sort_name_asc")}</SelectItem>
                <SelectItem value="name-desc">{lang === "ar" ? "الاسم (ي – أ)" : t("sort_name_desc")}</SelectItem>
                <SelectItem value="universityId-asc">{lang === "ar" ? "الرقم الجامعي" : t("sort_id_asc")}</SelectItem>
                <SelectItem value="nationality-asc">{lang === "ar" ? "الجنسية" : t("nationality")}</SelectItem>
                <SelectItem value="academicStatus-asc">{lang === "ar" ? "الحالة الأكاديمية" : t("sort_status")}</SelectItem>
                <SelectItem value="residenceStatus-asc">{lang === "ar" ? "حالة السكن" : t("sort_residence")}</SelectItem>
                <SelectItem value="program-asc">{lang === "ar" ? "البرنامج الأكاديمي" : t("program")}</SelectItem>
                <SelectItem value="residency_expiry-asc">{lang === "ar" ? "انتهاء الهوية (الأقرب)" : t("sort_iqomah_asc")}</SelectItem>
                <SelectItem value="residency_expiry-desc">{lang === "ar" ? "انتهاء الهوية (الأبعد)" : t("sort_iqomah_desc")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      {/* Floating / Sticky Bulk Actions Bar (when >= 1 students are checked) */}
      {isAdminOrStaff && selectedIds.size > 0 && (
        <div
          className="sticky top-3 z-30 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/30 bg-white/95 backdrop-blur-sm shadow-md px-4 py-2.5 text-sm"
          data-testid="students-selection-bar"
        >
          <div className="flex items-center gap-2 font-semibold text-primary">
            <Badge className="bg-primary text-primary-foreground px-2 py-0.5 tabular-nums text-xs">
              {selectedIds.size}
            </Badge>
            <span>
              {(selectedIds.size === 1 ? t("selected_count_singular") : t("selected_count")).replace(
                "{count}",
                String(selectedIds.size)
              )}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* 1. Copy WhatsApp Group List */}
            <Button
              size="sm"
              variant="outline"
              onClick={handleCopyWAGroupList}
              className="gap-1.5 h-8 text-xs border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
              data-testid="bulk-copy-wa-list-btn"
            >
              <ClipboardList className="h-3.5 w-3.5" />
              <span>{t("copy_wa_group_list")}</span>
            </Button>

            {/* 2. Copy Phone Numbers */}
            <Button
              size="sm"
              variant="outline"
              onClick={handleCopySelectedPhones}
              className="gap-1.5 h-8 text-xs"
              data-testid="bulk-copy-phones-btn"
            >
              <Phone className="h-3.5 w-3.5" />
              <span>{t("copy_numbers")}</span>
            </Button>

            {/* 3. Bulk Update Status Dropdown */}
            <DropdownMenu dir={isRtl ? "rtl" : "ltr"}>
              <DropdownMenuTrigger asChild>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={bulkUpdating}
                  className="gap-1.5 h-8 text-xs"
                  data-testid="bulk-update-status-btn"
                >
                  {bulkUpdating ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  <span>{bulkUpdating ? t("bulk_updating") : t("bulk_update_status")}</span>
                  <ChevronDown className="h-3 w-3 opacity-60" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align={isRtl ? "start" : "end"}
                className="w-56"
              >
                <DropdownMenuLabel className="text-xs text-start text-muted-foreground">
                  {t("residence_status")}
                </DropdownMenuLabel>
                <DropdownMenuItem
                  onClick={() => void handleBulkUpdateStatus({ residenceStatus: "INSIDE_SAKAN" })}
                  disabled={bulkUpdating}
                  className="gap-2 cursor-pointer text-xs"
                  data-testid="bulk-status-inside-sakan"
                >
                  <Building2 className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span>{t("inside_sakan")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => void handleBulkUpdateStatus({ residenceStatus: "OUTSIDE_SAKAN" })}
                  disabled={bulkUpdating}
                  className="gap-2 cursor-pointer text-xs"
                  data-testid="bulk-status-outside-sakan"
                >
                  <MapPin className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                  <span>{t("outside_sakan")}</span>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuLabel className="text-xs text-start text-muted-foreground">
                  {t("academic_status")}
                </DropdownMenuLabel>
                <DropdownMenuItem
                  onClick={() => void handleBulkUpdateStatus({ academicStatus: "ACTIVE" })}
                  disabled={bulkUpdating}
                  className="gap-2 cursor-pointer text-xs"
                  data-testid="bulk-status-active"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                  <span>{t("status_active")}</span>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onClick={() => void handleBulkUpdateStatus({ academicStatus: "ON_LEAVE" })}
                  disabled={bulkUpdating}
                  className="gap-2 cursor-pointer text-xs text-amber-700 focus:text-amber-700"
                  data-testid="bulk-status-on-leave"
                >
                  <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" />
                  <span>{t("status_on_leave")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            {/* 4. Print / Export Selected */}
            <Button
              size="sm"
              onClick={() => openPrintBuilder("selected")}
              className="gap-1.5 h-8 text-xs"
              data-testid="print-selected-btn"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>{t("print_selected")}</span>
            </Button>

            {/* 5. Clear Selection */}
            <Button
              size="sm"
              variant="ghost"
              onClick={clearSelection}
              className="gap-1 h-8 text-xs text-slate-600 hover:text-slate-900"
              data-testid="clear-selection-btn"
            >
              <X className="h-3.5 w-3.5" />
              <span>{t("clear_selection")}</span>
            </Button>
          </div>
        </div>
      )}

      {/* Students Data Table */}
      <Card className="border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                {isAdminOrStaff && (
                  <th className="w-10 px-3 py-3 text-center">
                    <Checkbox
                      checked={
                        allVisibleSelected
                          ? true
                          : someVisibleSelected
                          ? "indeterminate"
                          : false
                      }
                      onCheckedChange={toggleSelectAllVisible}
                      aria-label={t("select_all_students")}
                      data-testid="select-all-students-checkbox"
                    />
                  </th>
                )}
                <SortHeader
                  label={lang === "ar" ? "الطالب" : t("student")}
                  field="name"
                  current={sortField}
                  order={sortOrder}
                  onSort={toggleSort}
                />
                <SortHeader
                  label={t("nationality")}
                  field="nationality"
                  current={sortField}
                  order={sortOrder}
                  onSort={toggleSort}
                />
                <SortHeader
                  label={lang === "ar" ? "الحالة الأكاديمية" : t("academic_status")}
                  field="academicStatus"
                  current={sortField}
                  order={sortOrder}
                  onSort={toggleSort}
                />
                <SortHeader
                  label={lang === "ar" ? "حالة السكن" : t("residence_status")}
                  field="residenceStatus"
                  current={sortField}
                  order={sortOrder}
                  onSort={toggleSort}
                />
                <SortHeader
                  label={lang === "ar" ? "البرنامج الأكاديمي" : t("program")}
                  field="program"
                  current={sortField}
                  order={sortOrder}
                  onSort={toggleSort}
                />
                <SortHeader
                  label={lang === "ar" ? "رقم الهوية" : "Identity No."}
                  field="residency_expiry"
                  current={sortField}
                  order={sortOrder}
                  onSort={toggleSort}
                />
                <th className="text-start px-4 py-3 font-medium">{t("attachments")}</th>
                <th className="text-start px-4 py-3 font-medium">{t("actions")}</th>
              </tr>
            </thead>
            <tbody>
              {sorted.length === 0 && (
                <tr>
                  <td colSpan={isAdminOrStaff ? 9 : 8} className="px-4 py-10 text-center text-muted-foreground">
                    {t("no_data")}
                  </td>
                </tr>
              )}
              {sorted.map((r) => {
                const displayName = r.arabicName || r.full_name || "—";
                const englishName = r.englishName || "";
                const isInside = (r.residenceStatus || "INSIDE_SAKAN") === "INSIDE_SAKAN";
                const isOnLeave = r.academicStatus === "ON_LEAVE";
                const isSelected = selectedIds.has(r.id);

                const waPhone = formatSaudiPhoneForWA(r.phone);
                const directWaUrl = buildWhatsAppUrl(r.phone);
                const telUrl = buildTelUrl(r.phone);
                const missingAnyDoc = !r.passport_file_id || !r.residency_file_id;
                const residencyType = resolveStudentResidencyType(r);
                const residencyExpiryInfo = getExpiryInfo(
                  r.residency_expiry ||
                    (r as unknown as { iqomah_expiry?: string }).iqomah_expiry
                );
                const residencyExpiryTooltip = getExpiryTooltipText(residencyExpiryInfo, t);
                const hasExpiryAlert =
                  residencyExpiryInfo.level === "expired" ||
                  residencyExpiryInfo.level === "critical" ||
                  residencyExpiryInfo.level === "warning";

                const waMissingDocsUrl = buildWhatsAppUrl(
                  r.phone,
                  buildStudentWAMessage(r, "missing_docs", lang)
                );
                const waResidencyExpiryUrl = buildWhatsAppUrl(
                  r.phone,
                  buildStudentWAMessage(r, "residency_expiry", lang)
                );
                const waOfficeVisitUrl = buildWhatsAppUrl(
                  r.phone,
                  buildStudentWAMessage(r, "office_visit", lang)
                );

                return (
                  <tr
                    key={r.id}
                    className={`border-t border-slate-100 hover:bg-slate-50/60 ${
                      isSelected ? "bg-primary/[0.04]" : ""
                    }`}
                    data-testid={`student-row-${r.id}`}
                  >
                    {isAdminOrStaff && (
                      <td className="w-10 px-3 py-3 text-center">
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={() => toggleSelectRow(r.id)}
                          aria-label={displayName}
                          data-testid={`select-student-${r.id}`}
                        />
                      </td>
                    )}
                    {/* Student Info: Clickable Name -> Quick-View Drawer, English Name, University ID, Compact Phone */}
                    <td className="px-4 py-3">
                      <div className="leading-tight">
                        <button
                          type="button"
                          onClick={() => setQuickViewStudentId(r.id)}
                          className="font-semibold text-slate-900 hover:text-primary hover:underline cursor-pointer text-start transition-colors"
                          title={t("view_quick_details")}
                          data-testid={`quick-view-trigger-${r.id}`}
                        >
                          {displayName}
                        </button>
                        {englishName && englishName !== displayName && (
                          <div className="text-xs text-muted-foreground mt-0.5">{englishName}</div>
                        )}
                        {r.universityId && (
                          <div className="text-[11px] text-primary font-mono mt-0.5">
                            {lang === "ar" ? "الرقم الجامعي: " : "ID: "}
                            <span dir="ltr" className="inline-block">
                              {r.universityId}
                            </span>
                          </div>
                        )}
                        {r.phone && (
                          <div className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1">
                            <Phone className="h-3 w-3 shrink-0 opacity-60" />
                            <span dir="ltr" className="inline-block font-mono text-[11px]">
                              {r.phone}
                            </span>
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Nationality */}
                    <td className="px-4 py-3">{getCountryLabel(r.nationality, lang)}</td>

                    {/* Academic Status with Quick Change Dropdown */}
                    <td className="px-4 py-3">
                      <DropdownMenu dir={isRtl ? "rtl" : "ltr"}>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-auto p-1.5 hover:bg-slate-100 flex items-center gap-1 text-xs"
                            title={lang === "ar" ? "تغيير الحالة الأكاديمية" : t("change_academic_status")}
                          >
                            {isOnLeave ? (
                              <Badge
                                variant="destructive"
                                className="bg-amber-600 hover:bg-amber-700 text-white gap-1 text-[11px] cursor-pointer"
                              >
                                <AlertCircle className="h-3 w-3" />
                                {lang === "ar" ? "مجاز / مؤجل" : t("status_on_leave")}
                              </Badge>
                            ) : (
                              <Badge
                                variant="default"
                                className="bg-emerald-600 hover:bg-emerald-700 text-white gap-1 text-[11px] cursor-pointer"
                              >
                                <CheckCircle2 className="h-3 w-3" />
                                {lang === "ar" ? "منتظم" : t("status_active")}
                              </Badge>
                            )}
                            <ChevronDown className="h-3 w-3 text-muted-foreground opacity-60" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="start">
                          <DropdownMenuLabel className="text-xs text-start">
                            {lang === "ar" ? "تغيير الحالة الأكاديمية" : t("change_academic_status")}
                          </DropdownMenuLabel>
                          <DropdownMenuSeparator />
                          <DropdownMenuItem
                            onClick={() => updateAcademicStatus(r, "ACTIVE")}
                            className="gap-2 cursor-pointer"
                          >
                            <span className="h-2 w-2 rounded-full bg-emerald-500" />
                            {lang === "ar" ? "منتظم (Active)" : t("status_active")}
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            onClick={() => updateAcademicStatus(r, "ON_LEAVE")}
                            className="gap-2 cursor-pointer text-amber-700 focus:text-amber-700"
                          >
                            <span className="h-2 w-2 rounded-full bg-amber-500" />
                            {lang === "ar" ? "مجاز / مؤجل (On Leave)" : t("status_on_leave")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </td>

                    {/* Residence Status with Quick Change Modal Trigger */}
                    <td className="px-4 py-3">
                      <div className="flex flex-col gap-0.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => openResidenceModal(r)}
                          className="h-auto p-1 hover:bg-slate-100 flex items-center gap-1.5 w-fit"
                          title={lang === "ar" ? "تعديل حالة وعنوان السكن" : t("change_residence_status")}
                        >
                          {isInside ? (
                            <Badge variant="outline" className="border-primary/30 text-primary bg-primary/5 text-[11px]">
                              {lang === "ar" ? "داخل السكن" : t("inside_sakan")}
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="border-sky-300 text-sky-800 bg-sky-50 text-[11px]">
                              {lang === "ar" ? "خارج السكن" : t("outside_sakan")}
                            </Badge>
                          )}
                          <Pencil className="h-2.5 w-2.5 text-muted-foreground opacity-60" />
                        </Button>
                        <div className="text-xs text-slate-700 ps-1 font-medium truncate max-w-[160px]">
                          {isInside
                            ? (r.room_number ? `${lang === "ar" ? "غرفة" : "Room"} ${r.room_number}` : "—")
                            : (r.address || "—")}
                        </div>
                      </div>
                    </td>

                    {/* Academic Program & Year */}
                    <td className="px-4 py-3">
                      <div className="text-xs leading-tight">
                        <div className="font-medium text-slate-800">{getProgramDisplay(r.programStudy || r.program)}</div>
                        <div className="text-muted-foreground mt-0.5">
                          <span dir="ltr" className="inline-block">
                            {r.academicYear || r.academic_year || "—"}
                          </span>
                        </div>
                      </div>
                    </td>

                    {/* Identity / Residency with Color-Coded Expiry Badge & Tooltip */}
                    <td className="px-4 py-3 tabular-nums">
                      <div className="text-xs">
                        <div>
                          <span dir="ltr" className="inline-block font-mono">
                            {r.residency_number || "—"}
                          </span>
                        </div>
                        {residencyExpiryInfo.dateStr ? (
                          hasExpiryAlert && residencyExpiryTooltip ? (
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Badge
                                  variant="outline"
                                  className={`text-[10px] mt-0.5 cursor-help font-mono ${getExpiryBadgeClasses(
                                    residencyExpiryInfo.level
                                  )}`}
                                  data-testid={`residency-expiry-badge-${r.id}`}
                                >
                                  <span dir="ltr" className="inline-block">
                                    {residencyExpiryInfo.dateStr}
                                  </span>
                                </Badge>
                              </TooltipTrigger>
                              <TooltipContent dir={isRtl ? "rtl" : "ltr"}>
                                {residencyExpiryTooltip}
                              </TooltipContent>
                            </Tooltip>
                          ) : (
                            <Badge
                              variant="outline"
                              className={`text-[10px] mt-0.5 font-mono ${getExpiryBadgeClasses(
                                residencyExpiryInfo.level
                              )}`}
                              data-testid={`residency-expiry-badge-${r.id}`}
                            >
                              <span dir="ltr" className="inline-block">
                                {residencyExpiryInfo.dateStr}
                              </span>
                            </Badge>
                          )
                        ) : (
                          <span className="text-[10px] text-muted-foreground block mt-0.5">—</span>
                        )}
                        {residencyType === "STUDENT_VISA" ? (
                          <span className="block text-[10px] text-emerald-600 font-medium mt-0.5">
                            {t("residency_student_visa")}
                          </span>
                        ) : (
                          <span className="block text-[10px] text-blue-600 font-medium mt-0.5">
                            {t("residency_iqomah")}
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Attachments */}
                    <td className="px-4 py-3">
                      <div className="flex gap-1.5">
                        {r.passport_file_id && (
                          <FileThumb
                            fileId={r.passport_file_id}
                            label={t("passport")}
                            testid={`passport-${r.id}`}
                          />
                        )}
                        {r.residency_file_id && (
                          <FileThumb
                            fileId={r.residency_file_id}
                            label={lang === "ar" ? "الهوية" : "Identity"}
                            testid={`residency-${r.id}`}
                          />
                        )}
                        {!r.passport_file_id && !r.residency_file_id && (
                          <span className="text-[10px] text-muted-foreground">—</span>
                        )}
                      </div>
                    </td>

                    {/* Actions: Contextual WhatsApp Contact Menu + Edit + Delete */}
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        {waPhone && directWaUrl ? (
                          <DropdownMenu dir={isRtl ? "rtl" : "ltr"}>
                            <DropdownMenuTrigger asChild>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-emerald-600 hover:text-emerald-700 hover:bg-emerald-50"
                                title={t("contact_student")}
                                data-testid={`contact-${r.id}`}
                              >
                                <MessageCircle className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent
                              align={isRtl ? "start" : "end"}
                              className="w-64"
                            >
                              <DropdownMenuLabel className="text-xs text-start py-1.5">
                                <div className="font-semibold text-slate-900 truncate">
                                  {getStudentDisplayName(r, lang)}
                                </div>
                                <div
                                  dir="ltr"
                                  className="text-[11px] font-mono font-normal text-muted-foreground mt-0.5 inline-block"
                                >
                                  {r.phone}
                                </div>
                              </DropdownMenuLabel>
                              <DropdownMenuSeparator />

                              {/* Direct WhatsApp Chat */}
                              <DropdownMenuItem asChild className="cursor-pointer">
                                <a
                                  href={directWaUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="flex items-center gap-2 text-xs font-medium text-emerald-700 focus:text-emerald-800"
                                  data-testid={`wa-direct-${r.id}`}
                                >
                                  <MessageCircle className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                  <span>{t("whatsapp_direct")}</span>
                                </a>
                              </DropdownMenuItem>

                              <DropdownMenuSeparator />
                              <DropdownMenuLabel className="text-[11px] text-muted-foreground font-medium text-start py-1">
                                {t("quick_wa_templates")}
                              </DropdownMenuLabel>

                              {/* Template 1: Missing Documents */}
                              {waMissingDocsUrl && (
                                <DropdownMenuItem asChild className="cursor-pointer">
                                  <a
                                    href={waMissingDocsUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center justify-between gap-2 text-xs w-full"
                                    data-testid={`wa-tpl-missing-${r.id}`}
                                  >
                                    <span className="flex items-center gap-2 min-w-0">
                                      <FileWarning
                                        className={`h-3.5 w-3.5 shrink-0 ${
                                          missingAnyDoc ? "text-red-600" : "text-amber-600"
                                        }`}
                                      />
                                      <span className="truncate">{t("tpl_missing_docs")}</span>
                                    </span>
                                    {missingAnyDoc && (
                                      <Badge className="bg-red-100 text-red-700 border border-red-200 hover:bg-red-100 text-[10px] px-1.5 py-0 h-4 shrink-0">
                                        {t("missing_badge")}
                                      </Badge>
                                    )}
                                  </a>
                                </DropdownMenuItem>
                              )}

                              {/* Template 2: Residency / Visa Renewal */}
                              {waResidencyExpiryUrl && (
                                <DropdownMenuItem asChild className="cursor-pointer">
                                  <a
                                    href={waResidencyExpiryUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center justify-between gap-2 text-xs w-full"
                                    data-testid={`wa-tpl-expiry-${r.id}`}
                                  >
                                    <span className="flex items-center gap-2 min-w-0">
                                      <Clock
                                        className={`h-3.5 w-3.5 shrink-0 ${
                                          hasExpiryAlert ? "text-red-600" : "text-slate-500"
                                        }`}
                                      />
                                      <span className="truncate">{t("tpl_residency_expiry")}</span>
                                    </span>
                                    {hasExpiryAlert && (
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

                              {/* Template 3: Office Visit / Musyrif */}
                              {waOfficeVisitUrl && (
                                <DropdownMenuItem asChild className="cursor-pointer">
                                  <a
                                    href={waOfficeVisitUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="flex items-center gap-2 text-xs w-full"
                                    data-testid={`wa-tpl-office-${r.id}`}
                                  >
                                    <UserCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                                    <span>{t("tpl_office_visit")}</span>
                                  </a>
                                </DropdownMenuItem>
                              )}

                              <DropdownMenuSeparator />
                              <DropdownMenuLabel className="text-[11px] text-muted-foreground font-medium text-start py-1">
                                {t("other_actions")}
                              </DropdownMenuLabel>

                              {/* Secondary Action: Call Phone */}
                              {telUrl && (
                                <DropdownMenuItem asChild className="cursor-pointer">
                                  <a
                                    href={telUrl}
                                    className="flex items-center gap-2 text-xs w-full"
                                    data-testid={`call-${r.id}`}
                                  >
                                    <Phone className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                                    <span>{t("call_phone")}</span>
                                  </a>
                                </DropdownMenuItem>
                              )}

                              {/* Secondary Action: Copy Phone Number */}
                              <DropdownMenuItem
                                onClick={() => handleCopySinglePhone(r.phone)}
                                className="flex items-center gap-2 text-xs cursor-pointer"
                                data-testid={`copy-phone-${r.id}`}
                              >
                                <Copy className="h-3.5 w-3.5 text-slate-600 shrink-0" />
                                <span>{t("copy_phone")}</span>
                              </DropdownMenuItem>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        ) : (
                          <Tooltip>
                            <TooltipTrigger asChild>
                              <span tabIndex={0} className="inline-flex">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled
                                  className="text-slate-300"
                                  data-testid={`contact-disabled-${r.id}`}
                                >
                                  <MessageCircle className="h-4 w-4" />
                                </Button>
                              </span>
                            </TooltipTrigger>
                            <TooltipContent dir={isRtl ? "rtl" : "ltr"}>
                              {t("no_phone_number")}
                            </TooltipContent>
                          </Tooltip>
                        )}

                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => openEdit(r)}
                          data-testid={`edit-${r.id}`}
                          title={t("edit")}
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                        {canDelete && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-destructive"
                            onClick={() => del(r.id)}
                            data-testid={`delete-${r.id}`}
                            title={t("delete")}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Quick Residence Status Change Modal */}
      <Dialog open={residenceModalOpen} onOpenChange={setResidenceModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {lang === "ar" ? "تعديل حالة وعنوان السكن" : t("change_residence_status")}
            </DialogTitle>
          </DialogHeader>
          {selectedStudentForResidence && (
            <form onSubmit={saveResidenceStatus} className="space-y-4 pt-2">
              <div className="text-sm bg-slate-50 p-2.5 rounded-md border border-slate-100">
                <span className="text-muted-foreground text-xs">{lang === "ar" ? "الطالب: " : "Student: "}</span>
                <span className="font-semibold block text-slate-800">
                  {selectedStudentForResidence.arabicName || selectedStudentForResidence.full_name}
                </span>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">{lang === "ar" ? "حالة السكن" : t("residence_status")}</Label>
                <Select
                  value={residenceFormStatus}
                  onValueChange={(v) => setResidenceFormStatus(v as ResidenceStatus)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="INSIDE_SAKAN">
                      {lang === "ar" ? "داخل السكن (Inside Dorm)" : t("inside_sakan")}
                    </SelectItem>
                    <SelectItem value="OUTSIDE_SAKAN">
                      {lang === "ar" ? "خارج السكن (Outside Dorm)" : t("outside_sakan")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {residenceFormStatus === "INSIDE_SAKAN" ? (
                <div className="space-y-1.5">
                  <Label className="text-xs">{lang === "ar" ? "رقم الغرفة" : t("room_number")}</Label>
                  <Input
                    required
                    value={residenceFormRoom}
                    onChange={(e) => setResidenceFormRoom(e.target.value)}
                    placeholder="مثال: 101"
                  />
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Label className="text-xs">{lang === "ar" ? "عنوان السكن" : t("residence_address")}</Label>
                  <Input
                    required
                    value={residenceFormAddress}
                    onChange={(e) => setResidenceFormAddress(e.target.value)}
                    placeholder="مثال: حي الزهور، حائل"
                  />
                </div>
              )}

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setResidenceModalOpen(false)}>
                  {t("cancel")}
                </Button>
                <Button type="submit" disabled={savingResidence}>
                  {savingResidence ? "…" : t("save")}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      {/* Manage Study Programs Modal (Admin only) */}
      <Dialog open={programsModalOpen} onOpenChange={setProgramsModalOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <div className="flex items-center justify-between gap-4">
              <DialogTitle className="text-lg font-bold flex items-center gap-2">
                <GraduationCap className="h-5 w-5 text-indigo-600" />
                {t("manage_programs")}
              </DialogTitle>
              <Button size="sm" onClick={openNewProgram} className="gap-1.5" data-testid="add-new-program-btn">
                <Plus className="h-4 w-4" />
                {t("add_program")}
              </Button>
            </div>
          </DialogHeader>

          {/* Search box for programs */}
          <div className="relative pt-2">
            <Search className="absolute start-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={lang === "ar" ? "ابحث في البرامج الدراسية..." : "Search study programs..."}
              value={programSearch}
              onChange={(e) => setProgramSearch(e.target.value)}
              className="ps-9 text-xs"
            />
          </div>

          <div className="border rounded-md overflow-hidden mt-3">
            <table className="w-full text-xs text-start">
              <thead className="bg-slate-50 border-b text-slate-600 font-semibold">
                <tr>
                  <th className="px-3 py-2.5 text-start">{t("program_name_ar")}</th>
                  <th className="px-3 py-2.5 text-start">{t("program_name_en")}</th>
                  <th className="px-3 py-2.5 text-end w-24">{t("actions")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {programs
                  .filter((p) => {
                    if (!programSearch.trim()) return true;
                    const q = programSearch.toLowerCase();
                    return p.name_ar.toLowerCase().includes(q) || p.name_en.toLowerCase().includes(q);
                  })
                  .map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/70" data-testid={`program-row-${p.id}`}>
                      <td className="px-3 py-2.5 font-medium text-slate-900" dir="rtl">
                        {p.name_ar}
                      </td>
                      <td className="px-3 py-2.5 text-slate-700" dir="ltr">
                        {p.name_en}
                      </td>
                      <td className="px-3 py-2.5 text-end">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0 text-slate-600 hover:text-indigo-600"
                            onClick={() => openEditProgram(p)}
                            title={t("edit_program")}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-7 w-7 p-0 text-slate-600 hover:text-destructive"
                            onClick={() => deleteProgram(p)}
                            title={t("delete_program")}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                {programs.length === 0 && (
                  <tr>
                    <td colSpan={3} className="px-3 py-6 text-center text-muted-foreground">
                      {t("no_programs_found")}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add / Edit Single Program Sub-Dialog */}
      <Dialog open={programFormOpen} onOpenChange={setProgramFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {editingProgram ? t("edit_program") : t("add_program")}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={saveProgram} className="space-y-4 pt-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                {t("program_name_ar")} <span className="text-destructive">*</span>
              </Label>
              <Input
                required
                dir="rtl"
                placeholder="مثال: هندسة البرمجيات"
                value={programForm.name_ar}
                onChange={(e) => setProgramForm({ ...programForm, name_ar: e.target.value })}
                className="text-xs text-start"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">
                {t("program_name_en")} <span className="text-destructive">*</span>
              </Label>
              <Input
                required
                dir="ltr"
                placeholder="e.g. Software Engineering"
                value={programForm.name_en}
                onChange={(e) => setProgramForm({ ...programForm, name_en: e.target.value })}
                className="text-xs text-start"
              />
            </div>
            <DialogFooter className="gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setProgramFormOpen(false)}
                disabled={savingProgram}
              >
                {t("cancel")}
              </Button>
              <Button type="submit" size="sm" disabled={savingProgram}>
                {savingProgram ? "…" : t("save")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>

    {/* Student Table & Print Builder (ADMIN & STAFF only) */}
    {isAdminOrStaff && (
      <StudentTablePrintBuilder
        open={printBuilderOpen}
        onOpenChange={setPrintBuilderOpen}
        allStudents={rows}
        filteredStudents={sorted}
        selectedIds={selectedIds}
        programs={programs}
        systemSettings={systemSettings}
        onSystemSettingsChange={(updated) =>
          setSystemSettings((prev) => ({ ...prev, ...updated }))
        }
        initialScope={printBuilderScope}
      />
    )}

    {/* Student Quick-View Side Drawer */}
    <StudentQuickViewDrawer
      student={quickViewStudent}
      open={Boolean(quickViewStudent)}
      onOpenChange={(isOpen) => {
        if (!isOpen) setQuickViewStudentId(null);
      }}
      getProgramDisplay={getProgramDisplay}
      onEdit={(student) => openEdit(student)}
      onCopyPhone={handleCopySinglePhone}
    />
    </TooltipProvider>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  required = false,
}: {
  label: string;
  value: string;
  onChange(value: string): void;
  type?: string;
  required?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs">{label}</Label>
      <Input
        type={type}
        required={required}
        value={value || ""}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  );
}

function SortHeader({
  label,
  field,
  current,
  order,
  onSort,
}: {
  label: string;
  field: SortField;
  current: SortField;
  order: SortOrder;
  onSort: (field: SortField) => void;
}) {
  const isSorted = current === field;
  return (
    <th className="text-start px-4 py-3 font-medium select-none">
      <button
        type="button"
        onClick={() => onSort(field)}
        className="group inline-flex items-center gap-1.5 hover:text-slate-900 transition-colors font-medium text-start"
      >
        <span>{label}</span>
        {isSorted ? (
          order === "asc" ? (
            <ArrowUp className="h-3.5 w-3.5 text-primary shrink-0" />
          ) : (
            <ArrowDown className="h-3.5 w-3.5 text-primary shrink-0" />
          )
        ) : (
          <ArrowUpDown className="h-3.5 w-3.5 opacity-30 group-hover:opacity-70 transition-opacity shrink-0" />
        )}
      </button>
    </th>
  );
}
