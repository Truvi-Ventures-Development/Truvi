import { useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link, useSearchParams } from "react-router-dom";
import { api } from "@/lib/api";
import { toast } from "sonner";
import { Banknote, BarChart3, CalendarCheck, CalendarClock, CalendarDays, Check, Clock3, History, LayoutDashboard, ListChecks, Mail, Phone, RefreshCw, ShieldCheck, UserRound, Users, X, Filter } from "lucide-react";
import { useSocketEvent } from "@/lib/socket";
import SectionInfoTooltip from "@/components/admin/SectionInfoTooltip";
import LeadFormDetailsModal from "@/components/LeadFormDetailsModal";

type Tab = "overview" | "employees" | "tasks" | "leads" | "visits" | "attendance" | "leave" | "salary" | "reports" | "activity";
type Employee = {
  id: string; accountUserId?: string | null; employeeCode?: string | null; name: string;
  officialEmail: string; phone: string; department: string; designation: string;
  employmentType: string; reportingManagerId?: string | null; recruitmentSource: string;
  recruitmentCampaign?: string; applicationDate?: string | null; interviewDate?: string | null;
  joiningDate?: string | null; status: "ACTIVE" | "ON_LEAVE" | "INACTIVE"; monthlySalary: number;
  salaryDueDay: number; notes?: string; permissions?: string[]; accountStatus?: string;
  avatarUrl?: string | null; bio?: string | null; emailVerified?: boolean; phoneVerified?: boolean;
  accountCreatedAt?: string | null; lastActiveAt?: string | null;
};
type TaskAttachment = { _id: string; originalFileName: string; mimeType: string; sizeBytes: number; uploadedByUserId: string; createdAt: string };
type TaskHistoryItem = { _id: string; actorUserId: string; action: string; beforeValue?: Record<string, unknown> | null; afterValue?: Record<string, unknown> | null; reason?: string | null; createdAt: string };
type TaskComment = { _id: string; authorUserId: string; body: string; createdAt: string };
type TaskActivity = { history: TaskHistoryItem[]; comments: TaskComment[] };
type TaskAssignee = { employeeId: string; name: string; employeeCode?: string | null; status: string };
type Task = { _id: string; employeeId: string; title: string; description?: string | null; taskType: string; priority: string; status: string; taskStatus?: string; deadlineAt?: string | null; createdAt: string; assignees?: TaskAssignee[]; assignedEmployeeIds?: string[]; attachments?: TaskAttachment[] };
type LeaveRequest = { _id: string; employeeId: string; employeeName?: string; employeeCode?: string; department?: string; leaveType: string; startDate: string; endDate: string; totalDays: number; reason: string; status: string; reviewNotes?: string | null; createdAt: string };
type Lead = { _id: string; leadNo?: number; clientName: string; clientPhone: string; clientEmail?: string | null; projectId: string; submittedById: string; assignedToId?: string | null; assignedToIds?: string[]; assignedEmployees?: Array<{ _id: string; name: string }>; stage: string; source: string; leadTemperature?: string | null; siteVisitStatus?: string | null; nextFollowUpAt?: string | null; createdAt: string };
type Visit = { _id: string; leadId?: string | null; projectId: string; projectName?: string; clientName?: string; clientPhone?: string; responsibleUserId?: string | null; scheduledAt: string; status: string; reportNotes?: string | null };
type Attendance = { _id: string; employeeId: string; attendanceDate: string; status: string; checkInAt?: string | null; checkOutAt?: string | null; workingMinutes?: number | null; correctionReason?: string | null };
type Salary = { _id: string; employeeId: string; employeeName?: string; employeeCode?: string; monthKey: string; grossSalary: number; allowances: number; deductions: number; netPayable: number; status: string; paymentDate?: string | null; paymentReference?: string | null };
type PerformanceMetric = { employeeId: string; employeeCode?: string | null; name: string; department: string; designation?: string | null; recruitmentSource?: string | null; status: string; accountLinked: boolean; tasksCompleted: number; tasksOverdue: number; tasksOpen: number; leadsSubmitted: number; leadsAssigned: number; callsLogged: number; siteVisitsScheduled: number; siteVisitsCompleted: number; attendancePresentDays: number };
type AuditRow = { _id: string; userId?: string | null; actorName?: string | null; actorEmail?: string | null; action: string; resourceType?: string | null; resourceId?: string | null; metadata?: Record<string, unknown>; createdAt: string };
type EmployeeProfileData = {
  employee: Employee;
  account: {
    id: string; name?: string | null; email?: string | null; phone?: string | null; role?: string;
    avatarUrl?: string | null; bio?: string | null; emailVerified: boolean; phoneVerified: boolean;
    disabled: boolean; createdAt?: string | null; lastActiveAt?: string | null;
  } | null;
  activity: {
    tasks: Array<{ id: string; title: string; priority: string; status: string; taskType: string; deadlineAt?: string | null; createdAt: string }>;
    attendance: Array<{ id: string; attendanceDate: string; status: string; checkInAt?: string | null; checkOutAt?: string | null; workingMinutes?: number | null }>;
    leaveRequests: Array<{ id: string; leaveType: string; startDate: string; endDate: string; totalDays: number; status: string; reason: string; createdAt: string }>;
    salaryRecords: Array<{ id: string; monthKey: string; grossSalary: number; allowances: number; deductions: number; netPayable: number; status: string; paymentDate?: string | null; paymentReference?: string | null }>;
    buyerLeads: Array<{ id: string; clientName: string; clientPhone: string; stage: string; leadTemperature?: string | null; createdAt: string }>;
    siteVisits: Array<{ id: string; scheduledAt: string; status: string; projectId: string; leadId?: string | null }>;
  };
};
type Summary = {
  totalEmployees: number; activeEmployees: number; inactiveEmployees: number; employeesOnLeave: number;
  employeeAccounts: number; activeAccounts: number; pendingInvitations: number; tasksAssignedToday: number;
  tasksCompletedToday: number; pendingTasks: number; overdueTasks: number; totalLeadsSubmitted: number;
  assignedLeads: number; hotLeads: number; warmLeads: number; coldLeads: number; upcomingSiteVisits: number;
  callsLoggedToday: number; attendanceSummary: { present: number; absent: number; halfDay: number; onLeave: number; notMarked: number };
  byDepartment: { department: string; count: number }[]; byRecruitmentSource: { source: string; count: number }[];
};

const tabs: { id: Tab; label: string }[] = [
  { id: "overview", label: "Overview" }, { id: "employees", label: "All employees" },
  { id: "tasks", label: "Tasks" }, { id: "leads", label: "Lead management" },
  { id: "visits", label: "Site visits" }, { id: "attendance", label: "Attendance" }, { id: "leave", label: "Leave requests" }, { id: "salary", label: "Salary & payroll" }, { id: "reports", label: "Performance reports" }, { id: "activity", label: "Activity logs" },
];
const tabIcons = {
  overview: LayoutDashboard, employees: Users, tasks: ListChecks, leads: Users,
  visits: CalendarClock, attendance: CalendarCheck, leave: CalendarDays,
  salary: Banknote, reports: BarChart3, activity: History,
} as const;
const money = (n?: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n ?? 0);
const date = (raw?: string | null) => raw ? new Date(raw).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "—";
const dt = (raw?: string | null) => raw ? new Date(raw).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "—";
function Status({ value }: { value: string }) {
  const isPos = ["ACTIVE", "PAID", "APPROVED", "COMPLETED", "PRESENT"].includes(value);
  const isNeg = ["INACTIVE", "CANCELLED", "ABSENT", "ON_HOLD", "REJECTED"].includes(value);
  const dotColor = isPos ? "bg-emerald-500" : isNeg ? "bg-rose-500" : "bg-amber-500";
  return (
    <span className="inline-flex items-center gap-1.5 text-xs font-medium">
      <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
      <span>{value.replaceAll("_", " ")}</span>
    </span>
  );
}
function Kpi({ label, value, sub }: { label: string; value: string | number; sub?: string }) {
  return (
    <div className="truvi-admin-employee-kpi relative overflow-hidden rounded-xl border border-white/10 bg-white/[0.035] p-4 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold leading-5 text-foreground">{label}</p>
      </div>
      <p className="mt-2 text-2xl font-normal tracking-tight sm:text-3xl">{value}</p>
      {sub && <p className="mt-1 text-xs leading-5 text-muted-foreground">{sub}</p>}
    </div>
  );
}
function Panel({ title, sub, tooltip, children, action }: { title: ReactNode; sub?: string; tooltip?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="relative overflow-hidden rounded-xl border border-white/10 bg-white/[0.025] p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-semibold tracking-tight">{title}</h2>
            {tooltip && <SectionInfoTooltip title={typeof title === "string" ? title : "Section Information"} content={tooltip} />}
          </div>
          {sub && <p className="mt-1 text-xs leading-5 text-muted-foreground">{sub}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
function Field({ label, value, onChange, type = "text", required = false, placeholder = "", disabled = false }: { label: string; value: string; onChange: (v: string) => void; type?: string; required?: boolean; placeholder?: string; disabled?: boolean }) {
  return <label className="block space-y-1.5 text-sm"><span className="text-muted-foreground">{label}</span><input disabled={disabled} className="w-full rounded-xl border border-white/10 bg-background px-3 py-2.5 outline-none focus:border-primary disabled:opacity-60" type={type} required={required} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /></label>;
}
function SelectField({ label, value, onChange, options, required = false }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[]; required?: boolean }) {
  return <label className="block space-y-1.5 text-sm"><span className="text-muted-foreground">{label}</span><select required={required} value={value} onChange={(e) => onChange(e.target.value)} className="w-full rounded-xl border border-white/10 bg-background px-3 py-2.5 outline-none focus:border-primary">{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;
}

const PERMISSION_GROUPS = [
  {
    group: "Buyer CRM & Calling (Meta Leads)",
    description: "Buyer leads synced from Meta Ads, telecalling, and funnel stages",
    permissions: [
      { key: "buyer_crm.read.assigned", label: "View Assigned CRM Leads", desc: "View buyer leads assigned by admin" },
      { key: "buyer_crm.status.update", label: "Update CRM Lead Stage", desc: "Change status (New, Contacted, Visit, etc.)" },
      { key: "buyer_crm.activity.create", label: "Add Calling / WhatsApp Notes", desc: "Log conversations and follow-up activities" },
      { key: "buyer_crm.read.site", label: "View All Project Site Leads", desc: "Access all leads linked to assigned project sites" },
      { key: "telecalling.use", label: "In-App Telecalling Dialer", desc: "Place calls directly from dashboard" },
      { key: "followup.create.assigned", label: "Schedule Lead Follow-ups", desc: "Set reminders for client calls" },
    ],
  },
  {
    group: "Platform Leads",
    description: "Website inquiry leads and self-generated leads",
    permissions: [
      { key: "lead.read.assigned", label: "View Assigned Platform Leads", desc: "Access website leads assigned to this employee" },
      { key: "lead.update.assigned", label: "Update Assigned Platform Leads", desc: "Edit assigned leads details" },
      { key: "lead.call.assigned", label: "Call Assigned Leads", desc: "Place calls to platform leads" },
      { key: "lead.create", label: "Create Leads Manually", desc: "Add new leads into system" },
      { key: "lead.read.own", label: "View Self-Created Leads", desc: "Access leads submitted by this employee" },
      { key: "lead.update.own", label: "Update Self-Created Leads", desc: "Edit self-submitted leads" },
    ],
  },
  {
    group: "Tasks Management",
    description: "Internal company tasks and personal to-dos",
    permissions: [
      { key: "task.read.own", label: "View My Tasks", desc: "Access personal and assigned tasks" },
      { key: "task.complete.own", label: "Complete Tasks", desc: "Mark assigned tasks as done" },
      { key: "task.create.own", label: "Create Tasks", desc: "Create personal tasks" },
      { key: "task.update.own", label: "Update Tasks", desc: "Edit task descriptions/details" },
    ],
  },
  {
    group: "Project Listings",
    description: "Employee-submitted project inventory, kept separate from Admin access",
    permissions: [
      { key: "project.listing.submit", label: "Submit Project Listings", desc: "Create project drafts under a registered developer profile, upload photos, and send listings to Admin review. Does not grant Admin dashboard access." },
    ],
  },
  {
    group: "Site Visits",
    description: "Booking and conducting property site visits",
    permissions: [
      { key: "sitevisit.create", label: "Schedule Site Visit", desc: "Book new buyer visit on a project" },
      { key: "sitevisit.read.own", label: "View My Site Visits", desc: "See upcoming scheduled site visits" },
      { key: "sitevisit.update.own", label: "Update Site Visit Status", desc: "Mark visits completed, confirmed or cancelled" },
    ],
  },
  {
    group: "Marketing OS",
    description: "Marketing operating system, campaigns, and creatives",
    permissions: [
      { key: "marketing.os.read", label: "View Marketing Campaigns", desc: "Read-only access to Marketing OS" },
      { key: "marketing.os.manage", label: "Full Marketing Manager", desc: "Manage campaigns, creatives, and forms" },
    ],
  },
  {
    group: "Attendance & Personal Profile",
    description: "Daily punch-in, leaves, profile, and salary view",
    permissions: [
      { key: "attendance.checkin", label: "Daily Check-in / Check-out", desc: "Punch in and out for attendance" },
      { key: "attendance.read.own", label: "View Attendance Records", desc: "Check personal attendance history" },
      { key: "leave.request.own", label: "Request Leave", desc: "Submit leave applications" },
      { key: "leave.read.own", label: "View Leave Status", desc: "Check leave approvals" },
      { key: "salary.read.own", label: "View Salary", desc: "Access monthly salary records" },
      { key: "profile.read.own", label: "View Profile", desc: "Access personal employee profile" },
    ],
  },
];

const ALL_PERMISSION_KEYS = Array.from(new Set(PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => p.key))));

const PERMISSION_PRESETS: { label: string; description: string; tone: string; permissions: string[] }[] = [
  {
    label: "🎯 Buyer CRM Calling Agent",
    description: "Meta Leads CRM + Calling + Follow-ups + Attendance",
    tone: "border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20",
    permissions: [
      "buyer_crm.read.assigned",
      "buyer_crm.status.update",
      "buyer_crm.activity.create",
      "telecalling.use",
      "followup.create.assigned",
      "task.read.own",
      "task.complete.own",
      "attendance.checkin",
      "attendance.read.own",
      "leave.request.own",
      "salary.read.own",
      "profile.read.own",
    ],
  },
  {
    label: "🏆 Full Sales Executive",
    description: "All CRM + Platform Leads + Tasks + Site Visits",
    tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20",
    permissions: [
      "buyer_crm.read.assigned",
      "buyer_crm.read.site",
      "buyer_crm.status.update",
      "buyer_crm.activity.create",
      "lead.read.assigned",
      "lead.update.assigned",
      "lead.call.assigned",
      "lead.create",
      "lead.read.own",
      "lead.update.own",
      "telecalling.use",
      "followup.create.assigned",
      "sitevisit.create",
      "sitevisit.read.own",
      "sitevisit.update.own",
      "task.read.own",
      "task.create.own",
      "task.update.own",
      "task.complete.own",
      "attendance.checkin",
      "attendance.read.own",
      "leave.request.own",
      "salary.read.own",
      "profile.read.own",
    ],
  },
  {
    label: "📢 Marketing Manager",
    description: "Marketing OS + Campaigns + CRM View",
    tone: "border-purple-500/40 bg-purple-500/10 text-purple-300 hover:bg-purple-500/20",
    permissions: [
      "marketing.os.manage",
      "marketing.os.read",
      "buyer_crm.read.assigned",
      "buyer_crm.read.site",
      "task.read.own",
      "task.complete.own",
      "attendance.checkin",
      "attendance.read.own",
      "leave.request.own",
      "salary.read.own",
      "profile.read.own",
    ],
  },
];

const emptyEmployee = {
  name: "", employeeCode: "", officialEmail: "", phone: "", department: "Sales", designation: "Sales Executive",
  employmentType: "FULL_TIME", reportingManagerId: "", joiningDate: new Date().toISOString().slice(0, 10),
  recruitmentSource: "Company Website", recruitmentCampaign: "", applicationDate: "", interviewDate: "",
  status: "ACTIVE", monthlySalary: "0", salaryDueDay: "1", notes: "", permissions: "",
};

export default function AdminEmployeeManagementPage() {
  const [tab, setTab] = useState<Tab>("overview");
  const [searchParams] = useSearchParams();
  const [summary, setSummary] = useState<Summary | null>(null);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [selectedProfile, setSelectedProfile] = useState<EmployeeProfileData | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [taskActivityId, setTaskActivityId] = useState<string | null>(null);
  const [taskActivity, setTaskActivity] = useState<TaskActivity | null>(null);
  const [taskCommentDraft, setTaskCommentDraft] = useState("");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [visits, setVisits] = useState<Visit[]>([]);
  const [attendance, setAttendance] = useState<Attendance[]>([]);
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [salaries, setSalaries] = useState<Salary[]>([]);
  const [performance, setPerformance] = useState<PerformanceMetric[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [auditEmployeeId, setAuditEmployeeId] = useState("ALL");
  const [perfFrom, setPerfFrom] = useState("");
  const [perfTo, setPerfTo] = useState("");
  const [perfDepartment, setPerfDepartment] = useState("ALL");
  const [deptFilter, setDeptFilter] = useState("ALL");
  const [leadAssigneeFilter, setLeadAssigneeFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [loadIssues, setLoadIssues] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [employeeForm, setEmployeeForm] = useState<Record<string, string>>({ ...emptyEmployee });
  const [busy, setBusy] = useState(false);
  const [taskForm, setTaskForm] = useState({ employeeId: "", employeeIds: [] as string[], title: "", description: "", priority: "MEDIUM", deadlineAt: "", category: "GENERAL" });
  const [reassignTaskId, setReassignTaskId] = useState<string | null>(null);
  const [reassignEmployeeIds, setReassignEmployeeIds] = useState<string[]>([]);
  const [reassignLeadItem, setReassignLeadItem] = useState<Lead | null>(null);
  const [reassignLeadUserIds, setReassignLeadUserIds] = useState<string[]>([]);
  const [detailLead, setDetailLead] = useState<Lead | null>(null);
  const [salaryForm, setSalaryForm] = useState({ employeeId: "", monthKey: new Date().toISOString().slice(0, 7), grossSalary: "", allowances: "0", deductions: "0", notes: "" });
  const [correction, setCorrection] = useState({ id: "", status: "PRESENT", correctionReason: "" });

  const departments = useMemo(
    () => ["ALL", ...Array.from(new Set(employees.map((e) => e.department).filter(Boolean))).sort()],
    [employees],
  );

  function startReassignLead(lead: Lead) {
    const ids = lead.assignedToIds?.length
      ? lead.assignedToIds
      : (lead.assignedToId ? [lead.assignedToId] : []);
    setReassignLeadItem(lead);
    setReassignLeadUserIds(Array.from(new Set(ids)));
  }

  async function saveLeadAssignees() {
    if (!reassignLeadItem) return;
    setBusy(true);
    try {
      const res = await api.patch(`/employees/leads/${reassignLeadItem._id}`, {
        assignedToIds: reassignLeadUserIds,
      });
      toast.success(
        reassignLeadUserIds.length
          ? `Lead assigned to ${reassignLeadUserIds.length} employee(s).`
          : "All assignees removed from lead."
      );
      const updatedLead = res.data?.lead;
      if (updatedLead) {
        setLeads((prev) => prev.map((l) => (l._id === reassignLeadItem._id ? { ...l, ...updatedLead } : l)));
      } else {
        await reload();
      }
      setReassignLeadItem(null);
      setReassignLeadUserIds([]);
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to update lead assignees");
    } finally {
      setBusy(false);
    }
  }

  async function updateLeadStage(leadId: string, stage: string) {
    try {
      await api.patch(`/employees/leads/${leadId}`, { stage });
      toast.success("Lead stage updated");
      setLeads((prev) => prev.map((l) => (l._id === leadId ? { ...l, stage } : l)));
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to update lead stage");
    }
  }

  async function updateLeadTemperature(leadId: string, leadTemperature: string) {
    try {
      await api.patch(`/employees/leads/${leadId}`, { leadTemperature });
      toast.success("Lead temperature updated");
      setLeads((prev) => prev.map((l) => (l._id === leadId ? { ...l, leadTemperature } : l)));
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Failed to update lead temperature");
    }
  }

  // Dedicated Permissions Modal State
  const [permissionEmployee, setPermissionEmployee] = useState<Employee | null>(null);
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [savingPerms, setSavingPerms] = useState(false);

  // Dedicated Direct Task Modal State
  const [directTaskEmployee, setDirectTaskEmployee] = useState<Employee | null>(null);
  const [directTaskForm, setDirectTaskForm] = useState({
    title: "",
    priority: "MEDIUM",
    deadlineAt: "",
    category: "GENERAL",
    description: "",
  });
  const [savingDirectTask, setSavingDirectTask] = useState(false);

  function openPermissionsModal(e: Employee) {
    setPermissionEmployee(e);
    setSelectedPerms(e.permissions || []);
  }

  async function saveEmployeePermissions() {
    if (!permissionEmployee) return;
    setSavingPerms(true);
    try {
      await api.patch(`/employees/${permissionEmployee.id}`, { permissions: selectedPerms });
      toast.success(`Permissions updated for ${permissionEmployee.name}.`);
      setPermissionEmployee(null);
      await reload();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Could not save permissions.");
    } finally {
      setSavingPerms(false);
    }
  }

  function openDirectTaskModal(e: Employee) {
    setDirectTaskEmployee(e);
    setDirectTaskForm({
      title: "",
      priority: "MEDIUM",
      deadlineAt: "",
      category: "GENERAL",
      description: "",
    });
  }

  async function saveDirectTask(e: FormEvent) {
    e.preventDefault();
    if (!directTaskEmployee) return;
    if (!directTaskForm.title.trim()) {
      toast.error("Please enter a task title.");
      return;
    }
    setSavingDirectTask(true);
    try {
      await api.post("/employees/tasks", {
        ...directTaskForm,
        employeeIds: [directTaskEmployee.id],
        employeeId: directTaskEmployee.id,
        deadlineAt: directTaskForm.deadlineAt ? new Date(directTaskForm.deadlineAt).toISOString() : null,
      });
      toast.success(`Task assigned to ${directTaskEmployee.name}.`);
      setDirectTaskEmployee(null);
      await reload();
    } catch (err: any) {
      toast.error(err?.response?.data?.error || "Could not assign task.");
    } finally {
      setSavingDirectTask(false);
    }
  }

  async function reload() {
    setLoading(true);
    setLoadIssues([]);
    const requests = await Promise.allSettled([
      api.get("/employees/overview"), api.get("/employees"), api.get("/employees/tasks"),
      api.get("/employees/leads"), api.get("/employees/site-visits"), api.get("/employees/attendance"), api.get("/employees/salaries"),
      api.get("/employees/performance"), api.get("/employees/audit-logs?limit=100"), api.get("/employees/leave-requests"),
    ]);
    const failures: string[] = [];
    const apply = (index: number, label: string, consume: (data: any) => void) => {
      const result = requests[index];
      if (result.status === "fulfilled") {
        consume(result.value.data);
        return;
      }
      const status = result.reason?.response?.status;
      failures.push(status ? `${label} (HTTP ${status})` : label);
    };
    apply(0, "Overview", (data) => setSummary(data));
    apply(1, "Employee directory", (data) => setEmployees(data.employees ?? []));
    apply(2, "Tasks", (data) => setTasks(data.tasks ?? []));
    apply(3, "Lead management", (data) => setLeads(data.leads ?? []));
    apply(4, "Site visits", (data) => setVisits(data.siteVisits ?? []));
    apply(5, "Attendance", (data) => setAttendance(data.attendance ?? []));
    apply(6, "Salary and payroll", (data) => setSalaries(data.salaries ?? []));
    apply(7, "Performance reports", (data) => setPerformance(data.metrics ?? []));
    apply(8, "Audit logs", (data) => setAuditLogs(data.auditLogs ?? []));
    apply(9, "Leave requests", (data) => setLeaveRequests(data.leaveRequests ?? []));
    setLoadIssues(failures);
    if (failures.length === requests.length) {
      toast.error("Employee Management could not load any sections. Check your admin session and server deployment.");
    } else if (failures.length) {
      toast.warning(`${failures.length} Employee Management section(s) could not load. Other sections remain available.`);
    }
    setLoading(false);
  }
  useEffect(() => { void reload(); }, []);
  useEffect(() => { const requested = searchParams.get("tab"); if (requested && tabs.some((item) => item.id === requested)) setTab(requested as Tab); }, [searchParams]);

  async function openEmployeeProfile(employee: Employee) {
    setProfileLoading(true);
    setSelectedProfile({
      employee,
      account: employee.accountUserId ? {
        id: employee.accountUserId, name: employee.name, email: employee.officialEmail, phone: employee.phone,
        avatarUrl: employee.avatarUrl, bio: employee.bio, emailVerified: !!employee.emailVerified,
        phoneVerified: !!employee.phoneVerified, disabled: employee.accountStatus === "INVITED_OR_DISABLED",
        createdAt: employee.accountCreatedAt, lastActiveAt: employee.lastActiveAt,
      } : null,
      activity: { tasks: [], attendance: [], leaveRequests: [], salaryRecords: [], buyerLeads: [], siteVisits: [] },
    });
    try {
      const response = await api.get(`/employees/${employee.id}/profile`);
      setSelectedProfile(response.data as EmployeeProfileData);
    } catch (error: any) {
      toast.error(error?.response?.data?.error || "Could not load the employee profile.");
      setSelectedProfile(null);
    } finally {
      setProfileLoading(false);
    }
  }

  useSocketEvent<{ type?: string; title?: string }>("notification:new", (notice) => {
    // Employee work updates are persisted and emitted over the existing shared
    // notification socket; reload this module so counts and recent activity
    // update without requiring the administrator to refresh manually.
    if (notice?.type?.startsWith("employee_")) {
      void reload();
      if (selectedProfile?.employee?.id) {
        const current = employees.find((employee) => employee.id === selectedProfile.employee.id);
        if (current) void openEmployeeProfile(current);
      }
    }
  });

  const shownEmployees = useMemo(() => employees.filter((e) => {
    const q = query.toLowerCase().trim();
    const match = !q || [e.name, e.officialEmail, e.employeeCode, e.department, e.designation, e.phone].some((v) => String(v ?? "").toLowerCase().includes(q));
    const matchDept = deptFilter === "ALL" || e.department === deptFilter;
    return match && matchDept && (statusFilter === "ALL" || e.status === statusFilter);
  }), [employees, query, statusFilter, deptFilter]);

  const filteredTasks = useMemo(() => {
    if (deptFilter === "ALL") return tasks;
    const deptEmpIds = new Set(employees.filter(e => e.department === deptFilter).map(e => e.id));
    return tasks.filter(t => deptEmpIds.has(t.employeeId) || t.assignees?.some(a => deptEmpIds.has(a.employeeId)));
  }, [tasks, deptFilter, employees]);

  const filteredLeads = useMemo(() => {
    let list = leads;
    const isLeadAssignedToAny = (l: Lead, userIdSet: Set<string>) =>
      (l.assignedToId && userIdSet.has(l.assignedToId)) ||
      (l.assignedToIds?.some((id) => userIdSet.has(id)) ?? false);
    if (deptFilter !== "ALL") {
      const deptAccountUserIds = new Set(employees.filter(e => e.department === deptFilter).map(e => e.accountUserId).filter(Boolean) as string[]);
      list = list.filter(l => isLeadAssignedToAny(l, deptAccountUserIds) || (l.submittedById && deptAccountUserIds.has(l.submittedById)));
    }
    if (leadAssigneeFilter !== "ALL") {
      const targetSet = new Set([leadAssigneeFilter]);
      list = list.filter(l => isLeadAssignedToAny(l, targetSet) || l.submittedById === leadAssigneeFilter);
    }
    return list;
  }, [leads, deptFilter, leadAssigneeFilter, employees]);

  const filteredVisits = useMemo(() => {
    if (deptFilter === "ALL") return visits;
    const deptAccountUserIds = new Set(employees.filter(e => e.department === deptFilter).map(e => e.accountUserId).filter(Boolean));
    return visits.filter(v => v.responsibleUserId && deptAccountUserIds.has(v.responsibleUserId));
  }, [visits, deptFilter, employees]);

  const filteredAttendance = useMemo(() => {
    if (deptFilter === "ALL") return attendance;
    const deptEmpIds = new Set(employees.filter(e => e.department === deptFilter).map(e => e.id));
    return attendance.filter(a => deptEmpIds.has(a.employeeId));
  }, [attendance, deptFilter, employees]);

  const filteredLeave = useMemo(() => {
    if (deptFilter === "ALL") return leaveRequests;
    const deptEmpIds = new Set(employees.filter(e => e.department === deptFilter).map(e => e.id));
    return leaveRequests.filter(l => deptEmpIds.has(l.employeeId) || l.department === deptFilter);
  }, [leaveRequests, deptFilter, employees]);

  const filteredSalaries = useMemo(() => {
    if (deptFilter === "ALL") return salaries;
    const deptEmpIds = new Set(employees.filter(e => e.department === deptFilter).map(e => e.id));
    return salaries.filter(s => deptEmpIds.has(s.employeeId));
  }, [salaries, deptFilter, employees]);

  const filteredPerformance = useMemo(() => {
    if (deptFilter === "ALL") return performance;
    return performance.filter(p => p.department === deptFilter);
  }, [performance, deptFilter]);

  const attendanceMarked = summary
    ? summary.attendanceSummary.present + summary.attendanceSummary.absent + summary.attendanceSummary.halfDay + summary.attendanceSummary.onLeave
    : 0;
  const attendanceRate = summary?.activeEmployees
    ? Math.min(100, Math.round((attendanceMarked / summary.activeEmployees) * 100))
    : 0;
  const pendingLeaveCount = leaveRequests.filter((request) => request.status === "PENDING").length;
  const employeeActivity = useMemo(() => auditLogs
    .filter((row) => row.action.toLowerCase().startsWith("employee.") || row.resourceType?.toLowerCase().startsWith("employee"))
    .slice()
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 8), [auditLogs]);

  function startEdit(e: Employee) {
    setEditing(e); setShowForm(true);
    setEmployeeForm({
      name: e.name, employeeCode: e.employeeCode ?? "", officialEmail: e.officialEmail, phone: e.phone ?? "",
      department: e.department, designation: e.designation ?? "", employmentType: e.employmentType || "FULL_TIME",
      reportingManagerId: e.reportingManagerId ?? "", joiningDate: e.joiningDate?.slice(0, 10) ?? "",
      recruitmentSource: e.recruitmentSource || "Other", recruitmentCampaign: e.recruitmentCampaign ?? "", permissions: (e.permissions ?? []).join(", "),
      applicationDate: e.applicationDate?.slice(0, 10) ?? "", interviewDate: e.interviewDate?.slice(0, 10) ?? "",
      status: e.status, monthlySalary: String(e.monthlySalary ?? 0), salaryDueDay: String(e.salaryDueDay ?? 1), notes: e.notes ?? "",
    });
  }
  async function saveEmployee(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    const employeeCode = String(employeeForm.employeeCode ?? "").trim();
    const permissionInput = String(employeeForm.permissions ?? "").trim();
    const payload = {
      ...employeeForm,
      // Empty Employee ID means let the server generate a unique code. Sending
      // "" fails the server schema's optional, non-empty employeeCode validation.
      employeeCode: employeeCode || undefined,
      monthlySalary: Number(employeeForm.monthlySalary), salaryDueDay: Number(employeeForm.salaryDueDay),
      // Blank means preserve existing permissions on edit; on create it lets the API apply its standard defaults.
      permissions: permissionInput ? permissionInput.split(/[\\s,]+/).map((p) => p.trim()).filter(Boolean) : undefined,
      reportingManagerId: employeeForm.reportingManagerId || null,
      joiningDate: employeeForm.joiningDate || null, applicationDate: employeeForm.applicationDate || null,
      interviewDate: employeeForm.interviewDate || null,
    };
    try {
      if (editing) {
        const editable: Record<string, unknown> = { ...payload };
        delete editable.officialEmail;
        await api.patch(`/employees/${editing.id}`, editable);
        toast.success("Employee profile updated.");
      } else {
        const response = await api.post("/employees", payload);
        toast[response.data?.inviteDelivered ? "success" : "warning"](response.data?.inviteMessage || "Employee profile created.");
      }
      setShowForm(false); setEditing(null); setEmployeeForm({ ...emptyEmployee });
      // Refresh records in the background so a slow dashboard refresh does not
      // keep the submit button stuck on “Saving…” after the save succeeded.
      void reload();
    } catch (error: any) {
      const response = error?.response?.data;
      const fieldErrors = response?.issues?.fieldErrors as Record<string, string[]> | undefined;
      const firstFieldError = fieldErrors ? Object.values(fieldErrors).flat().find(Boolean) : undefined;
      toast.error(firstFieldError ? `Check employee details: ${firstFieldError}` : response?.error || "Could not save employee.");
    } finally { setBusy(false); }
  }
  async function createAccount(emp: Employee) {
    const officialEmail = window.prompt("Official email for " + emp.name + ":", emp.officialEmail || "");
    if (!officialEmail?.trim()) return;
    const phone = window.prompt("Employee phone number (optional):", emp.phone || "") ?? "";
    try {
      const r = await api.post("/employees/" + emp.id + "/account", { officialEmail: officialEmail.trim(), phone: phone.trim(), employeeCode: emp.employeeCode || undefined });
      toast[r.data?.inviteDelivered ? "success" : "warning"](r.data?.inviteMessage || "Employee login created.");
      await reload();
    } catch (error: any) { toast.error(error?.response?.data?.error || "Could not create employee login."); }
  }
  async function resendInvite(emp: Employee) {
    try { const r = await api.post(`/employees/${emp.id}/invite`); toast[r.data?.delivered ? "success" : "warning"](r.data?.message || "Invitation request completed."); await reload(); }
    catch (error: any) { toast.error(error?.response?.data?.error || "Could not resend invitation."); }
  }
  async function assignTask(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      await api.post("/employees/tasks", { ...taskForm, employeeIds: taskForm.employeeIds, employeeId: taskForm.employeeIds[0], estimatedMinutes: undefined, deadlineAt: taskForm.deadlineAt ? new Date(taskForm.deadlineAt).toISOString() : null });
      toast.success("Task assigned to " + taskForm.employeeIds.length + " employee(s)."); setTaskForm({ employeeId: "", employeeIds: [], title: "", description: "", priority: "MEDIUM", deadlineAt: "", category: "GENERAL" }); await reload();
    } catch (error: any) { toast.error(error?.response?.data?.error || "Could not assign task."); }
    finally { setBusy(false); }
  }
  async function updateTask(task: Task, status: string) {
    try { await api.patch(`/employees/tasks/${task._id}`, { status }); toast.success("Task updated."); await reload(); }
    catch (error: any) { toast.error(error?.response?.data?.error || "Could not update task."); }
  }
  async function openTaskActivity(taskId: string) {
    if (taskActivityId === taskId) {
      setTaskActivityId(null); setTaskActivity(null); setTaskCommentDraft("");
      return;
    }
    setTaskActivityId(taskId);
    setTaskActivity(null);
    try {
      const response = await api.get("/employees/tasks/" + taskId + "/history");
      setTaskActivity(response.data);
    } catch (error: any) { toast.error(error?.response?.data?.error || "Could not load task history."); }
  }
  async function addTaskComment(e: FormEvent) {
    e.preventDefault();
    if (!taskActivityId || !taskCommentDraft.trim()) return;
    try {
      await api.post("/employees/tasks/" + taskActivityId + "/comments", { body: taskCommentDraft.trim() });
      setTaskCommentDraft("");
      const response = await api.get("/employees/tasks/" + taskActivityId + "/history");
      setTaskActivity(response.data);
      toast.success("Task comment added.");
    } catch (error: any) { toast.error(error?.response?.data?.error || "Could not add task comment."); }
  }
  async function uploadTaskAttachment(taskId: string, file: File) {
    const form = new FormData();
    form.append("file", file);
    try {
      await api.post("/employees/tasks/" + taskId + "/attachments", form);
      toast.success("Task attachment uploaded privately.");
      await reload();
    } catch (error: any) { toast.error(error?.response?.data?.error || "Could not upload attachment."); }
  }
  async function downloadTaskAttachment(taskId: string, attachment: TaskAttachment) {
    try {
      const response = await api.get("/employees/tasks/" + taskId + "/attachments/" + attachment._id, { responseType: "blob" });
      const url = window.URL.createObjectURL(new Blob([response.data], { type: attachment.mimeType }));
      const link = document.createElement("a");
      link.href = url;
      link.download = attachment.originalFileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error: any) { toast.error(error?.response?.data?.error || "Could not download attachment."); }
  }
  async function deleteTaskAttachment(taskId: string, attachment: TaskAttachment) {
    if (!window.confirm("Delete task attachment " + attachment.originalFileName + "?")) return;
    try {
      await api.delete("/employees/tasks/" + taskId + "/attachments/" + attachment._id);
      toast.success("Attachment deleted.");
      await reload();
    } catch (error: any) { toast.error(error?.response?.data?.error || "Could not delete attachment."); }
  }
  async function reviewLeave(request: LeaveRequest, status: "APPROVED" | "REJECTED") {
    const reviewNotes = window.prompt("Review notes (optional):", request.reviewNotes || "");
    if (reviewNotes === null) return;
    try {
      await api.patch("/employees/leave-requests/" + request._id, { status, reviewNotes });
      toast.success("Leave request " + status.toLowerCase() + ".");
      await reload();
    } catch (error: any) { toast.error(error?.response?.data?.error || "Could not review leave request."); }
  }
  function startReassignTask(task: Task) {
    const ids = task.assignedEmployeeIds?.length ? task.assignedEmployeeIds : [task.employeeId];
    setReassignTaskId(task._id);
    setReassignEmployeeIds(ids.filter((id) => employees.some((employee) => employee.id === id && employee.accountUserId && employee.status !== "INACTIVE")));
  }
  async function saveTaskAssignees() {
    if (!reassignTaskId || !reassignEmployeeIds.length) return;
    setBusy(true);
    try {
      await api.patch("/employees/tasks/" + reassignTaskId, { employeeIds: reassignEmployeeIds });
      toast.success("Task assignees updated.");
      setReassignTaskId(null);
      setReassignEmployeeIds([]);
      await reload();
    } catch (error: any) { toast.error(error?.response?.data?.error || "Could not reassign task."); }
    finally { setBusy(false); }
  }
  async function createSalary(e: FormEvent) {
    e.preventDefault(); setBusy(true);
    try {
      await api.post("/employees/salaries", {
        employeeId: salaryForm.employeeId, monthKey: salaryForm.monthKey,
        grossSalary: Number(salaryForm.grossSalary), allowances: Number(salaryForm.allowances), deductions: Number(salaryForm.deductions), notes: salaryForm.notes,
      });
      toast.success("Payroll record saved as draft."); setSalaryForm((s) => ({ ...s, grossSalary: "", allowances: "0", deductions: "0", notes: "" })); await reload();
    } catch (error: any) { toast.error(error?.response?.data?.error || "Could not create payroll record."); }
    finally { setBusy(false); }
  }
  async function advanceSalary(s: Salary, status: string) {
    try {
      const payload: Record<string, string> = { status };
      if (status === "PAID") { payload.paymentDate = new Date().toISOString(); const reference = window.prompt("Enter the real payment reference before marking this record paid:"); if (!reference?.trim()) return; payload.paymentReference = reference.trim(); }
      await api.patch(`/employees/salaries/${s._id}`, payload); toast.success(`Payroll status changed to ${status.replaceAll("_", " ")}.`); await reload();
    } catch (error: any) { toast.error(error?.response?.data?.error || "Could not update payroll status."); }
  }
  async function correctAttendance(e: FormEvent) {
    e.preventDefault();
    try { await api.patch(`/employees/attendance/${correction.id}`, { status: correction.status, correctionReason: correction.correctionReason }); toast.success("Attendance corrected and audited."); setCorrection({ id: "", status: "PRESENT", correctionReason: "" }); await reload(); }
    catch (error: any) { toast.error(error?.response?.data?.error || "Could not correct attendance."); }
  }
  async function loadPerformance() {
    setBusy(true);
    try {
      const params = new URLSearchParams();
      if (perfFrom) params.set("from", new Date(perfFrom).toISOString());
      if (perfTo) params.set("to", new Date(perfTo + "T23:59:59").toISOString());
      if (perfDepartment !== "ALL") params.set("department", perfDepartment);
      const r = await api.get("/employees/performance" + (params.size ? "?" + params.toString() : ""));
      setPerformance(r.data.metrics ?? []);
    } catch (error: any) { toast.error(error?.response?.data?.error || "Could not load performance reports."); }
    finally { setBusy(false); }
  }
  async function loadAuditLogs() {
    setBusy(true);
    try {
      const params = new URLSearchParams({ limit: "250" });
      if (auditEmployeeId !== "ALL") params.set("employeeId", auditEmployeeId);
      const r = await api.get("/employees/audit-logs?" + params.toString());
      setAuditLogs(r.data.auditLogs ?? []);
    } catch (error: any) { toast.error(error?.response?.data?.error || "Could not load employee audit logs."); }
    finally { setBusy(false); }
  }
  async function updateVisit(v: Visit, status: string) {
    try { await api.patch(`/employees/site-visits/${v._id}`, { status }); toast.success("Site visit updated."); await reload(); }
    catch (error: any) { toast.error(error?.response?.data?.error || "Could not update site visit."); }
  }

  return (
    <div className="truvi-erm truvi-erm-admin mx-auto max-w-[1600px] space-y-6 p-4 text-foreground sm:p-6 lg:p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-semibold sm:text-3xl">Employee Management</h1>
            <SectionInfoTooltip
              title="Employee Operations Suite"
              content="Department-wise workforce directory, company tasks, assigned buyer leads, site visit schedules, attendance tracking, leave approvals, payroll, and performance scorecards."
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => void reload()} disabled={loading} className="inline-flex items-center gap-2 rounded-xl border border-white/10 px-4 py-2.5 text-sm disabled:opacity-50"><RefreshCw size={16} className={loading ? "animate-spin" : ""}/> Refresh data</button>
          <Link to="/admin/audit-logs" className="rounded-xl border border-white/10 px-4 py-2.5 text-sm">Activity &amp; audit logs</Link>
          <button onClick={() => { setEditing(null); setEmployeeForm({ ...emptyEmployee }); setShowForm((v) => !v); }} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">{showForm ? "Close form" : "+ Add employee"}</button>
        </div>
      </header>

      <nav aria-label="Employee management sections" className="truvi-erm-tabs flex gap-2 overflow-x-auto border-b border-white/10 pb-2">
        {tabs.map((t) => { const Icon = tabIcons[t.id]; return <button key={t.id} type="button" aria-current={tab === t.id ? "page" : undefined} onClick={() => setTab(t.id)} className={`shrink-0 rounded-xl px-3 py-2 text-sm ${tab === t.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-white/5 hover:text-foreground"}`}><Icon size={16} aria-hidden="true"/><span>{t.label}</span></button>; })}
      </nav>

      {/* Global Department Filter Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.025] px-4 py-2.5">
        <div className="flex items-center gap-2">
          <Filter size={14} className="text-muted-foreground" />
          <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
            Department:
          </span>
          <select
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            className="rounded-lg border border-white/10 bg-background px-2.5 py-1 text-xs font-medium outline-none focus:border-primary"
          >
            {departments.map((d) => (
              <option key={d} value={d}>
                {d === "ALL" ? "All Departments" : d}
              </option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground font-mono">
          <span>Active filter: <strong className="text-foreground">{deptFilter === "ALL" ? "All Staff" : deptFilter}</strong></span>
          <span>·</span>
          <span>{shownEmployees.length} staff members</span>
        </div>
      </div>

      {loading && <div role="status" className="rounded-xl border border-white/10 p-4 text-sm text-muted-foreground">Loading live company records…</div>}
      {!loading && loadIssues.length > 0 && <div role="status" className="truvi-erm-load-warning flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 text-sm"><div><p className="font-semibold">Some sections need attention</p><p className="mt-1">The rest of Employee Management remains available. Failed requests: {loadIssues.join(", ")}.</p></div><button type="button" onClick={() => void reload()} className="inline-flex shrink-0 items-center gap-2 rounded-lg border px-3 py-2 text-sm"><RefreshCw size={15}/> Retry data</button></div>}

      {tab === "overview" && summary && <>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Kpi label="Employee profiles" value={summary.totalEmployees} sub={summary.activeEmployees + " active · " + summary.employeesOnLeave + " on leave"} />
          <Kpi label="Active accounts" value={summary.activeAccounts} sub={summary.pendingInvitations + " invitations awaiting activation"} />
          <Kpi label="Open tasks" value={summary.pendingTasks} sub={summary.overdueTasks + " overdue across the team"} />
          <Kpi label="Attendance marked" value={attendanceMarked} sub={summary.attendanceSummary.notMarked + " active staff still to mark"} />
        </div>

        <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.65fr)_minmax(300px,0.85fr)]">
          <div className="min-w-0 space-y-4">
            <Panel title="Workforce overview" sub="A live snapshot of departments and recruitment sources" action={<button onClick={() => setTab("reports")} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium transition hover:border-primary/30 hover:bg-white/5">View reports</button>}>
              <div className="grid gap-6 lg:grid-cols-2">
                <div className="min-w-0">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold">Employees by department</h3>
                    <span className="text-xs text-muted-foreground">{summary.byDepartment.reduce((sum, row) => sum + row.count, 0)} staff</span>
                  </div>
                  <div className="space-y-4">
                    {summary.byDepartment.length ? summary.byDepartment.slice(0, 6).map((row) => (
                      <div key={row.department}>
                        <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                          <span className="truncate text-muted-foreground">{row.department}</span><span className="font-semibold tabular-nums">{row.count}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                          <div className="h-full rounded-full bg-gradient-to-r from-primary to-primary/50 transition-all" style={{ width: (row.count / Math.max(...summary.byDepartment.map((item) => item.count), 1) * 100) + "%" }} />
                        </div>
                      </div>
                    )) : <p className="text-sm text-muted-foreground">Department totals will appear when employee records are added.</p>}
                  </div>
                </div>
                <div className="min-w-0 border-t border-white/10 pt-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
                  <div className="mb-4 flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold">Recruitment sources</h3>
                    <span className="text-xs text-muted-foreground">Top sources</span>
                  </div>
                  <div className="space-y-4">
                    {summary.byRecruitmentSource.length ? summary.byRecruitmentSource.slice(0, 6).map((row) => (
                      <div key={row.source}>
                        <div className="mb-1.5 flex items-center justify-between gap-3 text-xs">
                          <span className="truncate text-muted-foreground">{row.source}</span><span className="font-semibold tabular-nums">{row.count}</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-white/[0.06]">
                          <div className="h-full rounded-full bg-gradient-to-r from-emerald-400/90 to-emerald-400/40 transition-all" style={{ width: (row.count / Math.max(...summary.byRecruitmentSource.map((item) => item.count), 1) * 100) + "%" }} />
                        </div>
                      </div>
                    )) : <p className="text-sm text-muted-foreground">Recruitment source data will appear as profiles are completed.</p>}
                  </div>
                </div>
              </div>
            </Panel>

            <Panel title="Live employee activity" sub="Recent check-ins, task updates, lead activity and profile changes." action={<button type="button" onClick={() => setTab("activity")} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium transition hover:border-primary/30 hover:bg-white/5">View audit log</button>}>
              <div className="truvi-admin-employee-activity">
                {employeeActivity.map((row) => {
                  const action = row.action.replace(/^employee\./i, "").replace(/[._]/g, " ");
                  const isAttendance = row.action.toLowerCase().includes("attendance");
                  const isSecurity = row.action.toLowerCase().includes("password") || row.action.toLowerCase().includes("contact");
                  return <div key={row._id} className="truvi-admin-employee-activity__row">
                    <span className={"truvi-admin-employee-activity__icon " + (isSecurity ? "is-security" : isAttendance ? "is-attendance" : "is-general")}>
                      {isSecurity ? <ShieldCheck size={15} aria-hidden="true"/> : isAttendance ? <CalendarCheck size={15} aria-hidden="true"/> : <Users size={15} aria-hidden="true"/>}
                    </span>
                    <span className="truvi-admin-employee-activity__copy">
                      <strong>{action.charAt(0).toUpperCase() + action.slice(1)}</strong>
                      <small>{row.actorName || row.actorEmail || "Employee account"}{row.resourceType ? " · " + row.resourceType.replaceAll("_", " ") : ""}</small>
                    </span>
                    <time>{dt(row.createdAt)}</time>
                  </div>;
                })}
                {employeeActivity.length === 0 && <div className="truvi-dashboard-empty truvi-dashboard-empty--compact">
                  <span><Clock3 size={20} aria-hidden="true"/></span>
                  <strong>No employee activity yet</strong>
                  <p>Check-ins, task updates, lead activity and profile changes will appear here automatically.</p>
                </div>}
              </div>
            </Panel>

            <Panel title="Employees list" sub="A quick view of the latest employee profiles" action={<button onClick={() => { setQuery(""); setStatusFilter("ALL"); setTab("employees"); }} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium transition hover:border-primary/30 hover:bg-white/5">See all employees</button>}>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[540px] text-left text-sm">
                  <thead className="text-xs text-muted-foreground">
                    <tr><th className="pb-3 pr-3 font-medium">Employee</th><th className="pb-3 pr-3 font-medium">Department / role</th><th className="pb-3 pr-3 font-medium">Status</th><th className="pb-3 text-right font-medium">Action</th></tr>
                  </thead>
                  <tbody>
                    {employees.slice(0, 5).map((employee) => (
                      <tr key={employee.id} className="border-t border-white/10 align-middle transition hover:bg-white/[0.02]">
                        <td className="py-3 pr-3">
                          <div className="flex min-w-0 items-center gap-3">
                            <div className="grid size-9 shrink-0 place-items-center overflow-hidden rounded-full border border-primary/20 bg-primary/10 text-xs font-semibold text-primary">{employee.avatarUrl ? <img src={employee.avatarUrl} alt="" className="h-full w-full object-cover"/> : <span>{employee.name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span>}</div>
                            <div className="min-w-0"><p className="truncate font-medium">{employee.name}</p><p className="mt-0.5 truncate text-xs text-muted-foreground">{employee.employeeCode || employee.officialEmail || "No employee ID"}</p></div>
                          </div>
                        </td>
                        <td className="py-3 pr-3"><p className="font-medium">{employee.department || "Unassigned"}</p><p className="mt-0.5 text-xs text-muted-foreground">{employee.designation || "No designation"}</p></td>
                        <td className="py-3 pr-3"><Status value={employee.status} /></td>
                        <td className="py-3 text-right"><div className="flex flex-wrap justify-end gap-2"><button type="button" onClick={() => void openEmployeeProfile(employee)} className="rounded-lg border border-primary/25 px-2.5 py-1.5 text-xs text-primary transition hover:bg-primary/10">Full profile</button><button type="button" onClick={() => { setQuery(employee.name); setStatusFilter("ALL"); setTab("employees"); }} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs transition hover:border-primary/30 hover:text-primary">Directory</button></div></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {employees.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">No employee profiles yet. Add an employee to get started.</p>}
              </div>
            </Panel>
          </div>

          <div className="min-w-0 space-y-4">
            <Panel title="Attendance today" sub="Check-ins and leave status across active staff" action={<button onClick={() => setTab("attendance")} className="rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium transition hover:border-primary/30 hover:bg-white/5">Manage</button>}>
              <div className="flex items-end justify-between gap-4">
                <div><p className="text-3xl font-semibold tracking-tight">{attendanceRate}%</p><p className="mt-1 text-xs text-muted-foreground">{attendanceMarked} marked · {summary.activeEmployees} active employees</p></div>
                <div className="text-right"><p className="text-sm font-semibold tabular-nums">{summary.attendanceSummary.present}</p><p className="text-xs text-muted-foreground">Present</p></div>
              </div>
              <div className="mt-4 h-2 overflow-hidden rounded-full bg-white/[0.06]">
                <div className="h-full rounded-full bg-gradient-to-r from-primary to-emerald-400 transition-all" style={{ width: attendanceRate + "%" }} />
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                {[
                  { label: "Present", value: summary.attendanceSummary.present, color: "text-emerald-300" },
                  { label: "Absent", value: summary.attendanceSummary.absent, color: "text-red-300" },
                  { label: "Half day", value: summary.attendanceSummary.halfDay, color: "text-amber-200" },
                  { label: "On leave", value: summary.attendanceSummary.onLeave, color: "text-primary" },
                ].map((item) => <div key={item.label} className="rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2.5"><p className="text-xs text-muted-foreground">{item.label}</p><p className={"mt-1 text-lg font-semibold tabular-nums " + item.color}>{item.value}</p></div>)}
              </div>
            </Panel>

            <Panel title="Things to do" sub="Items that may need an admin follow-up">
              <div className="space-y-2">
                <button onClick={() => { setTab("employees"); setQuery(""); setStatusFilter("ALL"); }} className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-left transition hover:border-primary/30 hover:bg-white/[0.04]">
                  <span className="min-w-0"><span className="block text-sm font-medium">Pending invitations</span><span className="mt-1 block text-xs text-muted-foreground">Employee accounts awaiting activation</span></span><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary/10 text-sm font-semibold text-primary">{summary.pendingInvitations}</span>
                </button>
                <button onClick={() => setTab("tasks")} className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-left transition hover:border-primary/30 hover:bg-white/[0.04]">
                  <span className="min-w-0"><span className="block text-sm font-medium">Overdue tasks</span><span className="mt-1 block text-xs text-muted-foreground">Review deadlines and update assignees</span></span><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-red-500/10 text-sm font-semibold text-red-300">{summary.overdueTasks}</span>
                </button>
                <button onClick={() => setTab("leave")} className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-left transition hover:border-primary/30 hover:bg-white/[0.04]">
                  <span className="min-w-0"><span className="block text-sm font-medium">Leave requests</span><span className="mt-1 block text-xs text-muted-foreground">Requests waiting for review</span></span><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-amber-500/10 text-sm font-semibold text-amber-200">{pendingLeaveCount}</span>
                </button>
                <button onClick={() => setTab("attendance")} className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.02] p-3 text-left transition hover:border-primary/30 hover:bg-white/[0.04]">
                  <span className="min-w-0"><span className="block text-sm font-medium">Attendance not marked</span><span className="mt-1 block text-xs text-muted-foreground">Active staff still to check in</span></span><span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/[0.05] text-sm font-semibold">{summary.attendanceSummary.notMarked}</span>
                </button>
              </div>
            </Panel>

            <Panel title="Upcoming work" sub="Open tasks with the nearest deadlines" action={<button onClick={() => setTab("tasks")} className="text-xs font-medium text-primary hover:underline">View task board</button>}>
              <div className="space-y-3">
                {tasks.filter((task) => !["COMPLETED", "CANCELLED"].includes(task.status)).sort((a, b) => new Date(a.deadlineAt || "9999-12-31").getTime() - new Date(b.deadlineAt || "9999-12-31").getTime()).slice(0, 4).map((task) => (
                  <div key={task._id} className="flex items-start justify-between gap-3 border-b border-white/10 pb-3 last:border-0 last:pb-0">
                    <div className="min-w-0"><p className="break-words text-sm font-medium">{task.title}</p><p className="mt-1 text-xs text-muted-foreground">{task.deadlineAt ? dt(task.deadlineAt) : "No deadline set"}</p><p className="mt-1 text-[11px] text-muted-foreground">{task.assignees?.map((assignee) => assignee.name).join(", ") || employees.find((employee) => employee.id === task.employeeId)?.name || "No assignee listed"}</p></div>
                    <Status value={task.status} />
                  </div>
                ))}
                {tasks.filter((task) => !["COMPLETED", "CANCELLED"].includes(task.status)).length === 0 && <p className="text-sm text-muted-foreground">No open tasks. You're all caught up.</p>}
              </div>
            </Panel>
          </div>
        </div>
      </>}

      {showForm && <Panel title={editing ? `Edit ${editing.name}` : "Create employee profile and account"} sub="A secure activation link is emailed after creation. Passwords are never shown or stored in plaintext." action={editing && <Status value={editing.status}/>}>
        <form onSubmit={saveEmployee} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <Field label="Full name" value={employeeForm.name} onChange={(v) => setEmployeeForm((s) => ({ ...s, name: v }))} required/>
          <Field label="Employee ID (auto-generated if empty)" value={employeeForm.employeeCode} onChange={(v) => setEmployeeForm((s) => ({ ...s, employeeCode: v }))}/>
          <Field label="Official email" type="email" value={employeeForm.officialEmail} onChange={(v) => setEmployeeForm((s) => ({ ...s, officialEmail: v }))} required disabled={!!editing}/>
          <Field label="Phone number (required for employee account)" type="tel" value={employeeForm.phone} onChange={(v) => setEmployeeForm((s) => ({ ...s, phone: v }))} placeholder="+91 98765 43210" required/>
          <Field label="Department" value={employeeForm.department} onChange={(v) => setEmployeeForm((s) => ({ ...s, department: v }))} required/>
          <Field label="Designation" value={employeeForm.designation} onChange={(v) => setEmployeeForm((s) => ({ ...s, designation: v }))}/>
          <SelectField label="Employment type" value={employeeForm.employmentType} onChange={(v) => setEmployeeForm((s) => ({ ...s, employmentType: v }))} options={[{value:"FULL_TIME",label:"Full time"},{value:"PART_TIME",label:"Part time"},{value:"CONTRACT",label:"Contract"},{value:"INTERN",label:"Intern"}]}/>
          <Field label="Reporting manager user ID (optional)" value={employeeForm.reportingManagerId} onChange={(v) => setEmployeeForm((s) => ({ ...s, reportingManagerId: v }))}/>
          <Field label="Joining date" type="date" value={employeeForm.joiningDate} onChange={(v) => setEmployeeForm((s) => ({ ...s, joiningDate: v }))}/>
          <SelectField label="Recruitment source" value={employeeForm.recruitmentSource} onChange={(v) => setEmployeeForm((s) => ({ ...s, recruitmentSource: v }))} options={["LinkedIn","Naukri","Indeed","Employee Referral","Consultant or Recruitment Agency","Walk-in","Company Website","Social Media","Campus Placement","Other"].map((s) => ({value:s,label:s}))}/>
          <Field label="Recruitment campaign" value={employeeForm.recruitmentCampaign} onChange={(v) => setEmployeeForm((s) => ({ ...s, recruitmentCampaign: v }))}/>
          <Field label="Application date" type="date" value={employeeForm.applicationDate} onChange={(v) => setEmployeeForm((s) => ({ ...s, applicationDate: v }))}/>
          <Field label="Interview date" type="date" value={employeeForm.interviewDate} onChange={(v) => setEmployeeForm((s) => ({ ...s, interviewDate: v }))}/>
          <SelectField label="Employment status" value={employeeForm.status} onChange={(v) => setEmployeeForm((s) => ({ ...s, status: v }))} options={editing ? [{value:"ACTIVE",label:"Active"},{value:"ON_LEAVE",label:"On leave"},{value:"INACTIVE",label:"Inactive"}] : [{value:"ACTIVE",label:"Active"},{value:"ON_LEAVE",label:"On leave"}]}/>
          <Field label="Monthly gross salary (₹)" type="number" value={employeeForm.monthlySalary} onChange={(v) => setEmployeeForm((s) => ({ ...s, monthlySalary: v }))}/>
          <Field label="Salary due day (1–28)" type="number" value={employeeForm.salaryDueDay} onChange={(v) => setEmployeeForm((s) => ({ ...s, salaryDueDay: v }))}/>
          <label className="block space-y-1.5 text-sm sm:col-span-2 xl:col-span-3"><span className="text-muted-foreground">Admin notes</span><textarea className="w-full rounded-xl border border-white/10 bg-background px-3 py-2.5" rows={2} value={employeeForm.notes} onChange={(e) => setEmployeeForm((s) => ({ ...s, notes: e.target.value }))}/></label>
          <div className="sm:col-span-2 xl:col-span-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-semibold text-foreground">Assigned Permissions</span>
              <div className="flex flex-wrap items-center gap-1.5">
                {PERMISSION_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setEmployeeForm((s) => ({ ...s, permissions: preset.permissions.join(", ") }))}
                    className="rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-xs font-medium hover:bg-white/10 transition"
                  >
                    {preset.label}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setEmployeeForm((s) => ({ ...s, permissions: ALL_PERMISSION_KEYS.join(", ") }))}
                  className="rounded-lg border border-primary/30 px-2 py-1 text-xs font-medium text-primary hover:bg-primary/10 transition"
                >
                  All
                </button>
                <button
                  type="button"
                  onClick={() => setEmployeeForm((s) => ({ ...s, permissions: "" }))}
                  className="rounded-lg border border-red-500/30 px-2 py-1 text-xs font-medium text-red-400 hover:bg-red-500/10 transition"
                >
                  Clear
                </button>
              </div>
            </div>
            {/* Quick interactive chips */}
            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto rounded-xl border border-white/10 bg-white/[0.02] p-2.5">
              {ALL_PERMISSION_KEYS.map((key) => {
                const currentList = employeeForm.permissions ? employeeForm.permissions.split(/[\s,]+/).map((p) => p.trim()).filter(Boolean) : [];
                const active = currentList.includes(key);
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      const next = active ? currentList.filter((k) => k !== key) : [...currentList, key];
                      setEmployeeForm((s) => ({ ...s, permissions: next.join(", ") }));
                    }}
                    className={`rounded-lg border px-2 py-1 text-[11px] font-medium transition ${
                      active
                        ? "border-sky-500/50 bg-sky-500/20 text-sky-200"
                        : "border-white/10 bg-white/5 text-muted-foreground hover:border-white/20 hover:text-foreground"
                    }`}
                  >
                    {active ? "✓ " : "+ "}{key}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-muted-foreground">Click buttons above to quickly toggle permissions. New employees receive standard defaults when left blank.</p>
          </div>
          <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-3"><button disabled={busy} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy ? "Saving…" : editing ? "Save changes" : "Create employee & send invitation"}</button><button type="button" className="rounded-xl border border-white/10 px-4 py-2.5 text-sm" onClick={() => { setShowForm(false); setEditing(null); }}>Cancel</button></div>
        </form>
      </Panel>}

      {tab === "employees" && <Panel
        title={
          <div className="flex items-center gap-2">
            <span>Employee directory</span>
            <SectionInfoTooltip
              title="Employee Directory"
              content="Comprehensive personnel records, recruitment sources, account provisioning, permission management, and profile history."
            />
          </div>
        }
        sub="Search by name, email, employee ID, department or phone"
        action={<span className="text-xs text-muted-foreground">{shownEmployees.length} records</span>}
      >
        <div className="mb-4 grid gap-3 sm:grid-cols-[1fr_200px]"><input aria-label="Search employees" className="rounded-xl border border-white/10 bg-background px-3 py-2.5 text-sm" placeholder="Search employees…" value={query} onChange={(e) => setQuery(e.target.value)}/><select className="rounded-xl border border-white/10 bg-background px-3 py-2.5 text-sm" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}><option value="ALL">All statuses</option><option value="ACTIVE">Active</option><option value="ON_LEAVE">On leave</option><option value="INACTIVE">Inactive</option></select></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[880px] text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th className="p-3">Employee</th><th className="p-3">Department</th><th className="p-3">Recruitment source</th><th className="p-3">Status / account</th><th className="p-3">Monthly salary</th><th className="p-3">Actions</th></tr></thead><tbody>{shownEmployees.map((e) => <tr key={e.id} className="border-t border-white/10 align-top"><td className="p-3"><div className="flex min-w-0 items-start gap-3"><div className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full border border-primary/20 bg-primary/10 text-xs font-semibold text-primary">{e.avatarUrl ? <img src={e.avatarUrl} alt="" className="h-full w-full object-cover"/> : <span>{e.name.split(" ").map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span>}</div><div className="min-w-0"><p className="font-semibold">{e.name}</p><p className="mt-1 text-xs text-muted-foreground">{e.employeeCode || "No ID"} · {e.designation || "No designation"}</p><p className="mt-1 text-xs text-muted-foreground">{e.officialEmail}</p><p className="text-xs text-muted-foreground">{e.phone}</p></div></div></td><td className="p-3">{e.department}<p className="mt-1 text-xs text-muted-foreground">{e.employmentType.replaceAll("_"," ")}</p></td><td className="p-3">{e.recruitmentSource || "Other"}<p className="mt-1 text-xs text-muted-foreground">{e.recruitmentCampaign}</p></td><td className="space-y-1 p-3"><Status value={e.status}/><p><Status value={e.accountStatus || "UNKNOWN"}/></p></td><td className="p-3">{money(e.monthlySalary)}</td><td className="p-3"><div className="flex flex-wrap gap-2"><button type="button" onClick={() => void openEmployeeProfile(e)} className="rounded-lg border border-primary/25 px-2.5 py-1.5 text-xs text-primary">Full profile</button><button type="button" onClick={() => startEdit(e)} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs">Edit</button><button type="button" onClick={() => openPermissionsModal(e)} className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-500/20 transition"><ShieldCheck size={12} />Permissions</button>{e.status !== "INACTIVE" && (<button type="button" onClick={() => openDirectTaskModal(e)} className="inline-flex items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20 transition"><ListChecks size={12} />Assign Task</button>)}{e.status !== "INACTIVE" && (!e.accountUserId ? <button onClick={() => void createAccount(e)} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs">Create login</button> : e.accountStatus === "INVITED_OR_DISABLED" ? <button onClick={() => void resendInvite(e)} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs">Resend invite</button> : null)}<button disabled={busy} onClick={async () => { if (!window.confirm(`${e.status === "INACTIVE" ? "Reactivate" : "Deactivate"} ${e.name}?`)) return; try { await api.patch(`/employees/${e.id}`, { status: e.status === "INACTIVE" ? "ACTIVE" : "INACTIVE" }); toast.success("Employee status updated."); await reload(); } catch (err: any) { toast.error(err?.response?.data?.error || "Could not update status."); } }} className="rounded-lg border border-white/10 px-2.5 py-1.5 text-xs">{e.status === "INACTIVE" ? "Reactivate" : "Deactivate"}</button></div></td></tr>)}</tbody></table>{!shownEmployees.length && <p className="p-8 text-center text-sm text-muted-foreground">No employee profiles match these filters.</p>}</div>
      </Panel>}

      {tab === "tasks" && <div className="space-y-4">
        <Panel
          title={
            <div className="flex items-center gap-2">
              <span>Assign a task</span>
              <SectionInfoTooltip
                title="Task Assignment"
                content="Create and dispatch trackable tasks to one or more employees with deadlines, priorities, and internal attachments."
              />
            </div>
          }
          sub="Assigned tasks are distinct from employees' personal tasks."
        >
          <form onSubmit={assignTask} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <div className="space-y-2 rounded-xl border border-white/10 p-3 sm:col-span-2 xl:grid-cols-3">
              <p className="text-sm font-medium">Assign to employees <span className="text-muted-foreground">({taskForm.employeeIds.length} selected)</span></p>
              <div className="grid max-h-44 gap-2 overflow-y-auto sm:grid-cols-2 xl:grid-cols-3">
                {employees.filter((employee) => employee.status !== "INACTIVE" && !!employee.accountUserId).map((employee) => (
                  <label key={employee.id} className="flex items-center gap-2 rounded-lg border border-white/5 px-3 py-2 text-sm">
                    <input type="checkbox" checked={taskForm.employeeIds.includes(employee.id)} onChange={(event) => setTaskForm((current) => {
                      const employeeIds = event.target.checked
                        ? Array.from(new Set([...current.employeeIds, employee.id]))
                        : current.employeeIds.filter((id) => id !== employee.id);
                      return { ...current, employeeIds, employeeId: employeeIds[0] || "" };
                    })}/>
                    <span>{employee.name} · {employee.department}</span>
                  </label>
                ))}
              </div>
              {!taskForm.employeeIds.length && <p className="text-xs text-amber-300">Select at least one employee before assigning.</p>}
            </div>
            <Field label="Task title" required value={taskForm.title} onChange={(v) => setTaskForm((s) => ({ ...s, title: v }))}/>
            <SelectField label="Priority" value={taskForm.priority} onChange={(v) => setTaskForm((s) => ({ ...s, priority: v }))} options={["LOW","MEDIUM","HIGH","URGENT"].map((v)=>({value:v,label:v}))}/>
            <Field label="Deadline" type="datetime-local" value={taskForm.deadlineAt} onChange={(v) => setTaskForm((s) => ({ ...s, deadlineAt: v }))}/>
            <Field label="Category" value={taskForm.category} onChange={(v) => setTaskForm((s) => ({ ...s, category: v }))}/>
            <Field label="Description" value={taskForm.description} onChange={(v) => setTaskForm((s) => ({ ...s, description: v }))}/>
            <button disabled={busy || taskForm.employeeIds.length === 0} className="w-fit rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy ? "Assigning…" : "Assign task"}</button>
          </form>
        </Panel>
        <Panel
          title={
            <div className="flex items-center gap-2">
              <span>Company task board</span>
              <SectionInfoTooltip
                title="Company Tasks"
                content="Monitor status, reassign assignees, download attachments, and review audit trail for all company-assigned tasks."
              />
            </div>
          }
          sub="Filterable task lifecycle and deadlines"
          action={<span className="text-xs text-muted-foreground">{filteredTasks.length} tasks</span>}
        >
          <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th className="p-3">Task</th><th className="p-3">Employee</th><th className="p-3">Priority</th><th className="p-3">Deadline</th><th className="p-3">Status</th><th className="p-3">Update</th></tr></thead><tbody>{filteredTasks.map((t)=><tr key={t._id} className="border-t border-white/10"><td className="p-3"><b>{t.title}</b><button onClick={()=>void openTaskActivity(t._id)} className="ml-2 rounded-lg border border-white/10 px-2 py-1 text-xs">{taskActivityId===t._id?"Hide activity":"History & comments"}</button><p className="mt-1 text-xs text-muted-foreground">{t.taskType} · {t.description}</p><div className="mt-2 flex flex-wrap gap-2">{(t.attachments || []).map((attachment)=><span key={attachment._id} className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1"><button onClick={()=>void downloadTaskAttachment(t._id,attachment)} className="text-xs underline">{attachment.originalFileName}</button><button aria-label={"Delete " + attachment.originalFileName} onClick={()=>void deleteTaskAttachment(t._id,attachment)} className="px-1 text-xs text-red-300">×</button></span>)}<label className="cursor-pointer rounded-lg border border-white/10 px-2 py-1 text-xs">+ Attach file<input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp" className="sr-only" onChange={(event)=>{const file=event.target.files?.[0];if(file)void uploadTaskAttachment(t._id,file);event.target.value="";}}/></label></div></td><td className="p-3">{t.assignees?.length ? t.assignees.map((a)=>a.name + " (" + a.status.replaceAll("_"," ") + ")").join(", ") : employees.find((e)=>e.id===t.employeeId)?.name || "Employee record"}</td><td className="p-3">{t.priority}</td><td className="p-3">{dt(t.deadlineAt)}</td><td className="p-3"><Status value={t.status}/></td><td className="p-3"><div className="flex flex-col items-start gap-2"><select value={t.status} onChange={(e)=>void updateTask(t,e.target.value)} className="rounded-lg border border-white/10 bg-background p-2 text-xs">{["ASSIGNED","ACCEPTED","IN_PROGRESS","ON_HOLD","COMPLETED","CANCELLED"].map((v)=><option key={v}>{v}</option>)}</select>{t.taskType==="ASSIGNED"&&!["COMPLETED","CANCELLED"].includes(t.status)&&<button onClick={()=>startReassignTask(t)} className="rounded-lg border border-white/10 px-2 py-1.5 text-xs">Edit assignees</button>}</div></td></tr>)}</tbody></table>{filteredTasks.length===0&&<p className="p-6 text-sm text-muted-foreground">No tasks found for the selected department filter.</p>}</div>
        </Panel>
        {taskActivityId && <Panel title={"Task history & comments · " + (tasks.find((task) => task._id === taskActivityId)?.title || "Task")} sub="Each action is recorded by Truvi. Comments and history are visible only to the Admin and authorized task assignees.">
          <div className="grid gap-4 lg:grid-cols-2">
            <div><h3 className="mb-2 text-sm font-semibold">Comments</h3><div className="max-h-72 space-y-2 overflow-y-auto">{(taskActivity?.comments||[]).map((comment)=><div key={comment._id} className="rounded-xl border border-white/10 p-3"><p className="whitespace-pre-wrap text-sm">{comment.body}</p><p className="mt-2 text-xs text-muted-foreground">{comment.authorUserId} · {dt(comment.createdAt)}</p></div>)}{taskActivity && taskActivity.comments.length===0&&<p className="text-sm text-muted-foreground">No comments yet.</p>}</div>
              <form onSubmit={addTaskComment} className="mt-3 flex gap-2"><input value={taskCommentDraft} onChange={(e)=>setTaskCommentDraft(e.target.value)} maxLength={3000} required placeholder="Add a task comment…" className="min-w-0 flex-1 rounded-xl border border-white/10 bg-background px-3 py-2 text-sm"/><button className="rounded-xl bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground">Post</button></form>
            </div>
            <div><h3 className="mb-2 text-sm font-semibold">History</h3><div className="max-h-96 space-y-2 overflow-y-auto">{(taskActivity?.history||[]).map((entry)=><div key={entry._id} className="rounded-xl border border-white/10 p-3"><div className="flex flex-wrap items-start justify-between gap-2"><b className="text-sm">{entry.action.replaceAll("_"," ")}</b><span className="text-xs text-muted-foreground">{dt(entry.createdAt)}</span></div><p className="mt-1 text-xs text-muted-foreground">Actor: {entry.actorUserId}</p>{entry.reason&&<p className="mt-1 text-xs">Reason: {entry.reason}</p>}{entry.afterValue&&<pre className="mt-2 whitespace-pre-wrap break-words text-[11px] text-muted-foreground">{JSON.stringify(entry.afterValue,null,2)}</pre>}</div>)}{taskActivity && taskActivity.history.length===0&&<p className="text-sm text-muted-foreground">No history events are available.</p>}</div></div>
          </div>
        </Panel>}
        {reassignTaskId && <Panel title={"Update assignees · " + (tasks.find((task) => task._id === reassignTaskId)?.title || "Task")} sub="Choose one or more active employees with linked login accounts. Completed assignments remain completed for employees who stay assigned.">
          <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{employees.filter((employee) => employee.accountUserId && employee.status !== "INACTIVE").map((employee) => <label key={employee.id} className="flex items-center gap-2 rounded-lg border border-white/10 p-3 text-sm"><input type="checkbox" checked={reassignEmployeeIds.includes(employee.id)} onChange={(event) => setReassignEmployeeIds((current) => event.target.checked ? Array.from(new Set([...current, employee.id])) : current.filter((id) => id !== employee.id))}/><span>{employee.name} · {employee.department}</span></label>)}</div>
          <div className="mt-4 flex flex-wrap gap-2"><button disabled={busy || !reassignEmployeeIds.length} onClick={()=>void saveTaskAssignees()} className="rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy?"Saving…":"Save assignees"}</button><button onClick={()=>{setReassignTaskId(null);setReassignEmployeeIds([]);}} className="rounded-xl border border-white/10 px-4 py-2.5 text-sm">Cancel</button></div>
        </Panel>}
      </div>}

      {tab === "leads" && <Panel
        title={
          <div className="flex items-center gap-2">
            <span>Lead Management &amp; Employee Assignment</span>
            <SectionInfoTooltip
              title="Employee Lead Assignment"
              content="View and reassign inbound buyer leads to employees, update deal stages, inspect lead temperature, and initiate direct calls."
            />
          </div>
        }
        sub="Central CRM lead pipeline mapped to department personnel with real-time assignment controls."
        action={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={leadAssigneeFilter}
              onChange={(e) => setLeadAssigneeFilter(e.target.value)}
              className="rounded-lg border border-white/10 bg-background px-2.5 py-1 text-xs font-medium"
            >
              <option value="ALL">All Assignees</option>
              {employees.filter(e => e.accountUserId).map((e) => (
                <option key={e.id} value={e.accountUserId!}>
                  {e.name} ({e.department})
                </option>
              ))}
            </select>
            <span className="text-xs text-muted-foreground">{filteredLeads.length} leads</span>
          </div>
        }
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[950px] text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="p-3">Buyer &amp; Contact</th>
                <th className="p-3">Assigned Employee</th>
                <th className="p-3">Stage</th>
                <th className="p-3">Temperature</th>
                <th className="p-3">Next Action / Follow-up</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredLeads.map((l) => {
                const assigneeIds = l.assignedToIds?.length
                  ? l.assignedToIds
                  : (l.assignedToId ? [l.assignedToId] : []);
                const assignedEmps = employees.filter((e) => e.accountUserId && assigneeIds.includes(e.accountUserId));
                const isHot = l.leadTemperature === "HOT";
                const isWarm = l.leadTemperature === "WARM";
                return (
                  <tr
                    key={l._id}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest("a, button, input, select, label")) return;
                      setDetailLead(l);
                    }}
                    className="border-t border-white/10 align-middle cursor-pointer hover:bg-white/[0.02] transition"
                  >
                    <td className="p-3">
                      <button
                        type="button"
                        onClick={() => setDetailLead(l)}
                        className="font-semibold text-foreground hover:text-sky-400 hover:underline text-left"
                      >
                        {l.clientName}
                      </button>
                      <div className="mt-0.5 text-xs text-muted-foreground">
                        TRV-L-{String(l.leadNo || "").padStart(6, "0")} · {l.source || "Direct"}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-xs">
                        <span className="font-mono text-muted-foreground">{l.clientPhone}</span>
                        {l.clientPhone && (
                          <a
                            href={`tel:${l.clientPhone}`}
                            className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-emerald-400 bg-emerald-500/10 hover:bg-emerald-500/20"
                            title="Call buyer"
                          >
                            <Phone size={10} /> Call
                          </a>
                        )}
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {assignedEmps.length > 0 ? (
                          assignedEmps.map((emp) => (
                            <span
                              key={emp.id}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-white/5 px-2 py-0.5 text-xs font-medium text-foreground"
                            >
                              {emp.name}
                              <span className="text-[10px] text-muted-foreground">({emp.department})</span>
                            </span>
                          ))
                        ) : (
                          <span className="text-xs italic text-amber-400/90">Unassigned</span>
                        )}
                        <button
                          type="button"
                          onClick={() => startReassignLead(l)}
                          className="rounded-lg border border-primary/40 bg-primary/10 px-2 py-0.5 text-[11px] font-semibold text-primary hover:bg-primary/20 transition"
                        >
                          {assignedEmps.length ? "Edit assignees" : "+ Assign"}
                        </button>
                      </div>
                    </td>
                    <td className="p-3">
                      <select
                        value={l.stage}
                        onChange={(e) => void updateLeadStage(l._id, e.target.value)}
                        className="rounded-lg border border-white/10 bg-background px-2.5 py-1.5 text-xs font-medium focus:border-primary"
                      >
                        {["NEW", "CONTACTED", "INTERESTED", "SITE_VISIT_SCHEDULED", "SITE_VISIT_DONE", "NEGOTIATION", "TOKEN_PAID", "WON", "LOST", "DROPPED"].map((s) => (
                          <option key={s} value={s}>{s.replaceAll("_", " ")}</option>
                        ))}
                      </select>
                    </td>
                    <td className="p-3">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-block size-2 rounded-full ${
                            isHot ? "bg-red-500" : isWarm ? "bg-amber-400" : "bg-sky-400"
                          }`}
                        />
                        <select
                          value={l.leadTemperature || "WARM"}
                          onChange={(e) => void updateLeadTemperature(l._id, e.target.value)}
                          className="rounded-lg border border-white/10 bg-background px-2 py-1 text-xs font-medium"
                        >
                          <option value="HOT">Hot</option>
                          <option value="WARM">Warm</option>
                          <option value="COLD">Cold</option>
                        </select>
                      </div>
                    </td>
                    <td className="p-3">
                      <div className="text-xs font-medium">
                        {l.nextFollowUpAt ? dt(l.nextFollowUpAt) : <span className="text-muted-foreground">No follow-up set</span>}
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted-foreground">
                        Added: {date(l.createdAt)}
                      </div>
                    </td>
                    <td className="p-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailLead(l)}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-300 hover:bg-sky-500/20 transition"
                        >
                          View Form
                        </button>
                        <Link
                          to="/admin/leads"
                          className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1 text-xs hover:border-primary/40 hover:text-primary transition"
                        >
                          Open CRM
                        </Link>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {filteredLeads.length === 0 && (
            <p className="p-6 text-center text-sm text-muted-foreground">
              No buyer leads match the selected department and assignee filters.
            </p>
          )}
        </div>
        {reassignLeadItem && (
          <div className="mt-5 rounded-xl border border-primary/30 bg-background/70 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold">Assign Employees · {reassignLeadItem.clientName}</h3>
                <p className="text-xs text-muted-foreground">Select one or more active employees for this lead.</p>
              </div>
              <button
                type="button"
                onClick={() => { setReassignLeadItem(null); setReassignLeadUserIds([]); }}
                className="text-xs text-muted-foreground hover:text-foreground"
              >
                Close
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {employees
                .filter((employee) => employee.accountUserId && employee.status !== "INACTIVE")
                .map((employee) => {
                  const uid = employee.accountUserId!;
                  const checked = reassignLeadUserIds.includes(uid);
                  return (
                    <label
                      key={employee.id}
                      className={`flex items-center gap-2 rounded-lg border p-3 text-xs cursor-pointer transition ${
                        checked ? "border-primary/50 bg-primary/10" : "border-white/10 hover:bg-white/5"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) =>
                          setReassignLeadUserIds((current) =>
                            event.target.checked
                              ? Array.from(new Set([...current, uid]))
                              : current.filter((id) => id !== uid)
                          )
                        }
                      />
                      <span className="font-medium text-foreground">{employee.name}</span>
                      <span className="ml-auto text-muted-foreground">{employee.department}</span>
                    </label>
                  );
                })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void saveLeadAssignees()}
                className="rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground disabled:opacity-50"
              >
                {busy ? "Saving…" : `Save assignees (${reassignLeadUserIds.length})`}
              </button>
              <button
                type="button"
                onClick={() => setReassignLeadUserIds([])}
                className="rounded-xl border border-white/10 px-3 py-2 text-xs hover:bg-white/5"
              >
                Clear all
              </button>
              <button
                type="button"
                onClick={() => { setReassignLeadItem(null); setReassignLeadUserIds([]); }}
                className="rounded-xl border border-white/10 px-3 py-2 text-xs hover:bg-white/5"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </Panel>}

      {tab === "visits" && <Panel
        title={
          <div className="flex items-center gap-2">
            <span>Site visits schedule</span>
            <SectionInfoTooltip
              title="Site Visits"
              content="Track buyer site visits scheduled by department staff, update completion statuses, and inspect scheduled locations."
            />
          </div>
        }
        sub="Proposed employee visits stored in the central site_visits table."
        action={<span className="text-xs text-muted-foreground">{filteredVisits.length} visits</span>}
      >
        <div className="overflow-x-auto"><table className="w-full min-w-[750px] text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th className="p-3">Buyer</th><th className="p-3">Project</th><th className="p-3">Schedule</th><th className="p-3">Status</th><th className="p-3">Update status</th></tr></thead><tbody>{filteredVisits.map((v)=><tr key={v._id} className="border-t border-white/10"><td className="p-3">{v.clientName||"Buyer"}<p className="text-xs text-muted-foreground">{v.clientPhone}</p></td><td className="p-3">{v.projectName||v.projectId}</td><td className="p-3">{dt(v.scheduledAt)}</td><td className="p-3"><Status value={v.status}/></td><td className="p-3"><select value={v.status} onChange={(e)=>void updateVisit(v,e.target.value)} className="rounded-lg border border-white/10 bg-background p-2 text-xs">{["SCHEDULED","CONFIRMED","COMPLETED","CANCELLED","NO_SHOW"].map((s)=><option key={s}>{s}</option>)}</select></td></tr>)}</tbody></table>{filteredVisits.length===0&&<p className="p-6 text-sm text-muted-foreground">No site visits found for this department filter.</p>}</div>
      </Panel>}

      {tab === "attendance" && <div className="space-y-4">
        <Panel
          title={
            <div className="flex items-center gap-2">
              <span>Correct an attendance record</span>
              <SectionInfoTooltip
                title="Attendance Audit"
                content="Manually adjust employee check-in/out records with mandatory reason logging for compliance and payroll."
              />
            </div>
          }
          sub="A correction reason is mandatory and is stored with an audit event."
        >
          <form onSubmit={correctAttendance} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <SelectField label="Attendance record" required value={correction.id} onChange={(v)=>setCorrection((s)=>({...s,id:v}))} options={[{value:"",label:"Choose a record"},...filteredAttendance.map((a)=>({value:a._id,label:`${employees.find((e)=>e.id===a.employeeId)?.name||"Employee"} · ${a.attendanceDate}`}))]}/>
            <SelectField label="Correct status" value={correction.status} onChange={(v)=>setCorrection((s)=>({...s,status:v}))} options={["PRESENT","ABSENT","HALF_DAY","ON_LEAVE","HOLIDAY"].map((s)=>({value:s,label:s.replaceAll("_"," ")}))}/>
            <Field label="Reason for correction" required value={correction.correctionReason} onChange={(v)=>setCorrection((s)=>({...s,correctionReason:v}))}/>
            <button className="self-end rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">Save correction</button>
          </form>
        </Panel>
        <Panel
          title={
            <div className="flex items-center gap-2">
              <span>Attendance history</span>
              <SectionInfoTooltip
                title="Attendance History"
                content="Daily attendance logs, check-in/out timestamps, and total recorded hours per employee."
              />
            </div>
          }
          sub="All displayed times use server-recorded timestamps."
          action={<span className="text-xs text-muted-foreground">{filteredAttendance.length} records</span>}
        >
          <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th className="p-3">Employee</th><th className="p-3">Date</th><th className="p-3">Status</th><th className="p-3">Check in</th><th className="p-3">Check out</th><th className="p-3">Hours</th></tr></thead><tbody>{filteredAttendance.map((a)=><tr key={a._id} className="border-t border-white/10"><td className="p-3">{employees.find((e)=>e.id===a.employeeId)?.name||"Employee"}</td><td className="p-3">{a.attendanceDate}</td><td className="p-3"><Status value={a.status}/></td><td className="p-3">{dt(a.checkInAt)}</td><td className="p-3">{dt(a.checkOutAt)}</td><td className="p-3">{a.workingMinutes == null ? "—" : `${Math.floor(a.workingMinutes/60)}h ${a.workingMinutes%60}m`}</td></tr>)}</tbody></table>{filteredAttendance.length===0&&<p className="p-6 text-sm text-muted-foreground">No attendance records found for this department filter.</p>}</div>
        </Panel>
      </div>}

      {tab === "reports" && <div className="space-y-4">
        <Panel
          title={
            <div className="flex items-center gap-2">
              <span>Employee performance reports</span>
              <SectionInfoTooltip
                title="Performance Scorecards"
                content="Department-level breakdown of tasks completed, buyer leads handled, calls logged, and site visits performed."
              />
            </div>
          }
          sub="Metrics are calculated from central CRM records, task history, site visits, and explicit attendance records."
        >
          <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Field label="From date" type="date" value={perfFrom} onChange={setPerfFrom}/>
            <Field label="To date" type="date" value={perfTo} onChange={setPerfTo}/>
            <SelectField label="Department" value={perfDepartment} onChange={setPerfDepartment} options={[{value:"ALL",label:"All departments"},...Array.from(new Set(employees.map((e)=>e.department))).sort().map((d)=>({value:d,label:d}))]}/>
            <button disabled={busy} onClick={()=>void loadPerformance()} className="self-end rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy?"Loading…":"Apply filters"}</button>
          </div>
          <div className="overflow-x-auto"><table className="w-full min-w-[1050px] text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th className="p-3">Employee</th><th className="p-3">Tasks completed</th><th className="p-3">Open / overdue</th><th className="p-3">Leads submitted</th><th className="p-3">Leads assigned</th><th className="p-3">Calls logged</th><th className="p-3">Visits scheduled / completed</th><th className="p-3">Present days</th></tr></thead><tbody>{filteredPerformance.map((m)=><tr key={m.employeeId} className="border-t border-white/10"><td className="p-3"><b>{m.name}</b><p className="mt-1 text-xs text-muted-foreground">{m.employeeCode||"No ID"} · {m.department}</p><p className="text-xs text-muted-foreground">{m.designation}</p></td><td className="p-3">{m.tasksCompleted}</td><td className="p-3">{m.tasksOpen} / {m.tasksOverdue}</td><td className="p-3">{m.leadsSubmitted}</td><td className="p-3">{m.leadsAssigned}</td><td className="p-3">{m.callsLogged}</td><td className="p-3">{m.siteVisitsScheduled} / {m.siteVisitsCompleted}</td><td className="p-3">{m.attendancePresentDays}</td></tr>)}</tbody></table>{filteredPerformance.length===0&&<p className="p-6 text-sm text-muted-foreground">No metrics are available for these filters.</p>}</div>
        </Panel>
        <p className="text-xs leading-5 text-muted-foreground">“Calls logged” means call outcomes entered by employees, not detected phone calls or call recordings. Missing attendance is not counted as absence. Conversion rate is omitted unless a reliable closed-won data field is verified.</p>
      </div>}

      {tab === "activity" && <Panel
        title={
          <div className="flex items-center gap-2">
            <span>Employee activity and audit history</span>
            <SectionInfoTooltip
              title="Employee Audit Trail"
              content="Chronological log of employee status transitions, permissions changes, payroll generation, and task assignees."
            />
          </div>
        }
        sub="Append-only audit entries for employee, task, lead, attendance, site-visit, permission, and salary actions."
      >
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div className="min-w-[240px] flex-1"><SelectField label="Filter by employee" value={auditEmployeeId} onChange={setAuditEmployeeId} options={[{value:"ALL",label:"All employee activity"},...employees.map((e)=>({value:e.id,label:e.name+" · "+(e.employeeCode||e.department)}))]}/></div>
          <button disabled={busy} onClick={()=>void loadAuditLogs()} className="rounded-xl border border-white/10 px-4 py-2.5 text-sm disabled:opacity-50">{busy?"Loading…":"Apply filter"}</button>
          <Link to="/admin/audit-logs" className="rounded-xl border border-white/10 px-4 py-2.5 text-sm">Open all system audit logs</Link>
        </div>
        <div className="overflow-x-auto"><table className="w-full min-w-[850px] text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th className="p-3">Timestamp</th><th className="p-3">Action</th><th className="p-3">Actor</th><th className="p-3">Resource</th><th className="p-3">Details</th></tr></thead><tbody>{auditLogs.map((a)=><tr key={a._id} className="border-t border-white/10 align-top"><td className="whitespace-nowrap p-3">{dt(a.createdAt)}</td><td className="p-3"><span className="font-medium">{a.action}</span></td><td className="p-3">{a.actorName||"System"}<p className="mt-1 text-xs text-muted-foreground">{a.actorEmail}</p></td><td className="p-3">{a.resourceType||"—"}<p className="mt-1 max-w-[180px] break-all text-xs text-muted-foreground">{a.resourceId}</p></td><td className="max-w-[300px] p-3"><pre className="whitespace-pre-wrap break-words text-xs text-muted-foreground">{JSON.stringify(a.metadata||{},null,2)}</pre></td></tr>)}</tbody></table>{auditLogs.length===0&&<p className="p-6 text-sm text-muted-foreground">No employee-management audit events match this filter.</p>}</div>
      </Panel>}

      {tab === "leave" && <Panel
        title={
          <div className="flex items-center gap-2">
            <span>Employee leave requests</span>
            <SectionInfoTooltip
              title="Leave Approvals"
              content="Review and approve/reject employee time-off requests with optional reviewer notes. Approved leaves automatically block conflicting check-ins."
            />
          </div>
        }
        sub="Approve or reject pending requests. Approval records ON_LEAVE days in attendance."
        action={<span className="text-xs text-muted-foreground">{filteredLeave.length} requests</span>}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead className="text-xs text-muted-foreground"><tr><th className="p-3">Employee</th><th className="p-3">Type / dates</th><th className="p-3">Days</th><th className="p-3">Reason</th><th className="p-3">Status / review</th><th className="p-3">Actions</th></tr></thead>
            <tbody>{filteredLeave.map((request)=><tr key={request._id} className="border-t border-white/10 align-top">
              <td className="p-3"><b>{request.employeeName || employees.find((e)=>e.id===request.employeeId)?.name || "Employee"}</b><p className="mt-1 text-xs text-muted-foreground">{request.employeeCode || request.department}</p></td>
              <td className="p-3">{request.leaveType.replaceAll("_"," ")}<p className="mt-1 text-xs text-muted-foreground">{request.startDate} → {request.endDate}</p></td>
              <td className="p-3">{request.totalDays}</td><td className="max-w-[280px] whitespace-pre-wrap p-3">{request.reason}</td>
              <td className="p-3"><Status value={request.status}/>{request.reviewNotes && <p className="mt-1 max-w-[240px] text-xs text-muted-foreground">{request.reviewNotes}</p>}</td>
              <td className="p-3">{request.status === "PENDING" ? <div className="flex flex-wrap gap-2"><button onClick={()=>void reviewLeave(request,"APPROVED")} className="rounded-lg border border-emerald-500/30 px-2.5 py-1.5 text-xs text-emerald-300">Approve</button><button onClick={()=>void reviewLeave(request,"REJECTED")} className="rounded-lg border border-red-500/30 px-2.5 py-1.5 text-xs text-red-300">Reject</button></div> : "—"}</td>
            </tr>)}</tbody>
          </table>
          {filteredLeave.length===0 && <p className="p-6 text-center text-sm text-muted-foreground">No employee leave requests found for this department filter.</p>}
        </div>
      </Panel>}

      {tab === "salary" && <div className="space-y-4">
        <Panel
          title={
            <div className="flex items-center gap-2">
              <span>Create monthly payroll record</span>
              <SectionInfoTooltip
                title="Payroll Drafting"
                content="Create a monthly draft payroll record with base salary, allowances, and deductions before managerial approval."
              />
            </div>
          }
          sub="Creates a Draft record only. This does not transfer money or automatically mark a salary as paid."
        >
          <form onSubmit={createSalary} className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            <SelectField label="Employee" required value={salaryForm.employeeId} onChange={(v)=>setSalaryForm((s)=>({...s,employeeId:v}))} options={[{value:"",label:"Choose employee"},...employees.map((e)=>({value:e.id,label:`${e.name} · ${e.employeeCode||"No ID"}`}))]}/>
            <Field label="Payroll month" type="month" required value={salaryForm.monthKey} onChange={(v)=>setSalaryForm((s)=>({...s,monthKey:v}))}/>
            <Field label="Gross salary (₹)" type="number" required value={salaryForm.grossSalary} onChange={(v)=>setSalaryForm((s)=>({...s,grossSalary:v}))}/>
            <Field label="Allowances (₹)" type="number" value={salaryForm.allowances} onChange={(v)=>setSalaryForm((s)=>({...s,allowances:v}))}/>
            <Field label="Deductions (₹)" type="number" value={salaryForm.deductions} onChange={(v)=>setSalaryForm((s)=>({...s,deductions:v}))}/>
            <Field label="Notes" value={salaryForm.notes} onChange={(v)=>setSalaryForm((s)=>({...s,notes:v}))}/>
            <button disabled={busy} className="w-fit rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground disabled:opacity-50">{busy ? "Saving…" : "Create draft record"}</button>
          </form>
        </Panel>
        <Panel
          title={
            <div className="flex items-center gap-2">
              <span>Salary records</span>
              <SectionInfoTooltip
                title="Payroll Status"
                content="Review monthly gross, allowances, deductions, net payable amount, approval states, and record payout references."
              />
            </div>
          }
          sub="Approvals and status transitions are validated server-side."
          action={<span className="text-xs text-muted-foreground">{filteredSalaries.length} records</span>}
        >
          <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left text-sm"><thead className="text-xs text-muted-foreground"><tr><th className="p-3">Employee</th><th className="p-3">Month</th><th className="p-3">Gross</th><th className="p-3">Allowances</th><th className="p-3">Deductions</th><th className="p-3">Net payable</th><th className="p-3">Status</th><th className="p-3">Next action</th></tr></thead><tbody>{filteredSalaries.map((s)=><tr key={s._id} className="border-t border-white/10"><td className="p-3"><b>{s.employeeName||employees.find((e)=>e.id===s.employeeId)?.name||"Employee"}</b><p className="text-xs text-muted-foreground">{s.employeeCode}</p></td><td className="p-3">{s.monthKey}</td><td className="p-3">{money(s.grossSalary)}</td><td className="p-3">{money(s.allowances)}</td><td className="p-3">{money(s.deductions)}</td><td className="p-3 font-semibold">{money(s.netPayable)}</td><td className="p-3"><Status value={s.status}/></td><td className="p-3"><div className="flex flex-wrap gap-1">{s.status==="DRAFT"&&<button onClick={()=>void advanceSalary(s,"PENDING_APPROVAL")} className="rounded-lg border border-white/10 px-2 py-1.5 text-xs">Submit approval</button>}{s.status==="PENDING_APPROVAL"&&<button onClick={()=>void advanceSalary(s,"APPROVED")} className="rounded-lg border border-white/10 px-2 py-1.5 text-xs">Approve</button>}{s.status==="APPROVED"&&<button onClick={()=>void advanceSalary(s,"PAID")} className="rounded-lg border border-white/10 px-2 py-1.5 text-xs">Record paid</button>}{!["PAID","ON_HOLD"].includes(s.status)&&<button onClick={()=>void advanceSalary(s,"ON_HOLD")} className="rounded-lg border border-white/10 px-2 py-1.5 text-xs">Hold</button>}{s.status==="ON_HOLD"&&<button onClick={()=>void advanceSalary(s,"DRAFT")} className="rounded-lg border border-white/10 px-2 py-1.5 text-xs">Return to draft</button>}</div></td></tr>)}</tbody></table>{filteredSalaries.length===0&&<p className="p-6 text-sm text-muted-foreground">No salary records found for this department filter.</p>}</div>
        </Panel>
        <p className="text-xs leading-5 text-muted-foreground">Marking a record paid requires a payment date and reference. Truvi does not execute a bank transfer or UPI payout.</p>
      </div>}

      {selectedProfile && createPortal(<div className="truvi-admin-profile-overlay" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setSelectedProfile(null); }}>
        <section className="truvi-admin-profile-modal" role="dialog" aria-modal="true" aria-label={"Employee profile: " + selectedProfile.employee.name}>
          <header className="truvi-admin-profile-modal__header">
            <div className="flex min-w-0 items-center gap-4">
              <div className="truvi-admin-profile-modal__avatar">
                {(selectedProfile.account?.avatarUrl || selectedProfile.employee.avatarUrl)
                  ? <img src={(selectedProfile.account?.avatarUrl || selectedProfile.employee.avatarUrl) as string} alt={selectedProfile.employee.name}/>
                  : <span>{selectedProfile.employee.name.split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase()}</span>}
              </div>
              <div className="min-w-0">
                <p className="truvi-admin-profile-modal__eyebrow">EMPLOYEE PROFILE</p>
                <h2>{selectedProfile.employee.name}</h2>
                <p>{selectedProfile.employee.designation || "Employee"} · {selectedProfile.employee.department || "Department not assigned"}</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <Status value={selectedProfile.employee.status}/>
                  <Status value={selectedProfile.employee.accountStatus || "UNKNOWN"}/>
                </div>
              </div>
            </div>
            <button type="button" className="truvi-admin-profile-modal__close" onClick={() => setSelectedProfile(null)} aria-label="Close employee profile"><X size={18}/></button>
          </header>

          {profileLoading && <div className="truvi-admin-profile-modal__loading" role="status"><RefreshCw size={16} className="animate-spin"/> Refreshing employee profile…</div>}

          <div className="truvi-admin-profile-modal__body">
            <section className="truvi-admin-profile-card">
              <div className="truvi-admin-profile-card__title"><div><h3>Account & contact</h3><p>Employee-owned account details and verification state.</p></div><UserRound size={17}/></div>
              <div className="truvi-admin-profile-details-grid">
                <div><span className="inline-flex items-center gap-1"><Mail size={11} aria-hidden="true"/>Official email</span><strong className="break-all">{selectedProfile.account?.email || selectedProfile.employee.officialEmail || "—"}</strong><small className={selectedProfile.account?.emailVerified ? "is-good" : "is-pending"}>{selectedProfile.account?.emailVerified ? "Email verified" : "Email not verified"}</small></div>
                <div><span className="inline-flex items-center gap-1"><Phone size={11} aria-hidden="true"/>Phone number</span><strong>{selectedProfile.account?.phone || selectedProfile.employee.phone || "—"}</strong><small className={selectedProfile.account?.phoneVerified ? "is-good" : "is-pending"}>{selectedProfile.account?.phoneVerified ? "Phone verified" : "Phone not verified"}</small></div>
                <div><span>Account role</span><strong>{selectedProfile.account?.role || "EMPLOYEE"}</strong></div>
                <div><span>Account status</span><strong>{selectedProfile.account?.disabled ? "Disabled / awaiting activation" : selectedProfile.account ? "Enabled" : "No linked account"}</strong></div>
                <div><span>Account created</span><strong>{date(selectedProfile.account?.createdAt || null)}</strong></div>
                <div><span>Last active</span><strong>{selectedProfile.account?.lastActiveAt ? dt(selectedProfile.account.lastActiveAt) : "No activity timestamp"}</strong></div>
              </div>
              {(selectedProfile.account?.bio || selectedProfile.employee.bio) && <div className="truvi-admin-profile-bio"><span>Profile bio</span><p>{selectedProfile.account?.bio || selectedProfile.employee.bio}</p></div>}
            </section>

            <section className="truvi-admin-profile-card">
              <div className="truvi-admin-profile-card__title"><div><h3>Employment details</h3><p>HR details managed by authorised administrators.</p></div><ShieldCheck size={17}/></div>
              <div className="truvi-admin-profile-details-grid">
                <div><span>Employee ID</span><strong>{selectedProfile.employee.employeeCode || "—"}</strong></div>
                <div><span>Joining date</span><strong>{date(selectedProfile.employee.joiningDate)}</strong></div>
                <div><span>Department</span><strong>{selectedProfile.employee.department || "—"}</strong></div>
                <div><span>Designation</span><strong>{selectedProfile.employee.designation || "—"}</strong></div>
                <div><span>Employment type</span><strong>{(selectedProfile.employee.employmentType || "—").replaceAll("_", " ")}</strong></div>
                <div><span>Reporting manager</span><strong>{selectedProfile.employee.reportingManagerId || "Not assigned"}</strong></div>
                <div><span>Recruitment source</span><strong>{selectedProfile.employee.recruitmentSource || "—"}</strong></div>
                <div><span>Recruitment campaign</span><strong>{selectedProfile.employee.recruitmentCampaign || "—"}</strong></div>
                <div><span>Application date</span><strong>{date(selectedProfile.employee.applicationDate)}</strong></div>
                <div><span>Interview date</span><strong>{date(selectedProfile.employee.interviewDate)}</strong></div>
                <div><span>Monthly gross salary</span><strong>{money(selectedProfile.employee.monthlySalary)}</strong></div>
                <div><span>Salary due day</span><strong>{selectedProfile.employee.salaryDueDay || "—"}</strong></div>
              </div>
              {selectedProfile.employee.notes && <div className="truvi-admin-profile-bio"><span>Admin notes</span><p>{selectedProfile.employee.notes}</p></div>}
              <div className="truvi-admin-profile-permissions"><span>Assigned permissions</span><div>{(selectedProfile.employee.permissions || []).length ? selectedProfile.employee.permissions?.map((permission) => <code key={permission}>{permission}</code>) : <small>No explicit permissions recorded.</small>}</div></div>
            </section>

            <div className="truvi-admin-profile-activity-grid">
              <section className="truvi-admin-profile-card">
                <div className="truvi-admin-profile-card__title"><div><h3>Tasks</h3><p>Latest assigned and personal work.</p></div><span className="truvi-admin-profile-count">{selectedProfile.activity.tasks.length}</span></div>
                <div className="truvi-admin-profile-list">
                  {selectedProfile.activity.tasks.map((task) => <article key={task.id}><div><strong>{task.title}</strong><small>{task.taskType.replaceAll("_", " ")} · {task.deadlineAt ? "Due " + dt(task.deadlineAt) : "No deadline"}</small></div><Status value={task.status}/></article>)}
                  {!selectedProfile.activity.tasks.length && <p className="truvi-admin-profile-empty">No tasks recorded.</p>}
                </div>
              </section>

              <section className="truvi-admin-profile-card">
                <div className="truvi-admin-profile-card__title"><div><h3>Attendance</h3><p>Most recent attendance records.</p></div><span className="truvi-admin-profile-count">{selectedProfile.activity.attendance.length}</span></div>
                <div className="truvi-admin-profile-list">
                  {selectedProfile.activity.attendance.slice(0, 6).map((record) => <article key={record.id}><div><strong>{date(record.attendanceDate)}</strong><small>In: {record.checkInAt ? dt(record.checkInAt) : "—"} · Out: {record.checkOutAt ? dt(record.checkOutAt) : "—"}</small>{record.workingMinutes != null && <small>{Math.floor(record.workingMinutes / 60)}h {record.workingMinutes % 60}m recorded</small>}</div><Status value={record.status}/></article>)}
                  {!selectedProfile.activity.attendance.length && <p className="truvi-admin-profile-empty">No attendance records.</p>}
                </div>
              </section>

              <section className="truvi-admin-profile-card">
                <div className="truvi-admin-profile-card__title"><div><h3>Leave requests</h3><p>Submitted time-off history.</p></div><span className="truvi-admin-profile-count">{selectedProfile.activity.leaveRequests.length}</span></div>
                <div className="truvi-admin-profile-list">
                  {selectedProfile.activity.leaveRequests.slice(0, 6).map((request) => <article key={request.id}><div><strong>{request.leaveType.replaceAll("_", " ")} · {request.totalDays} day(s)</strong><small>{request.startDate} → {request.endDate}</small><small>{request.reason}</small></div><Status value={request.status}/></article>)}
                  {!selectedProfile.activity.leaveRequests.length && <p className="truvi-admin-profile-empty">No leave requests.</p>}
                </div>
              </section>

              <section className="truvi-admin-profile-card">
                <div className="truvi-admin-profile-card__title"><div><h3>Buyer leads</h3><p>Submitted or assigned CRM leads.</p></div><span className="truvi-admin-profile-count">{selectedProfile.activity.buyerLeads.length}</span></div>
                <div className="truvi-admin-profile-list">
                  {selectedProfile.activity.buyerLeads.slice(0, 6).map((lead) => <article key={lead.id}><div><strong>{lead.clientName}</strong><small>{lead.clientPhone} · {date(lead.createdAt)}</small></div><Status value={lead.stage}/></article>)}
                  {!selectedProfile.activity.buyerLeads.length && <p className="truvi-admin-profile-empty">No related buyer leads.</p>}
                </div>
              </section>

              <section className="truvi-admin-profile-card">
                <div className="truvi-admin-profile-card__title"><div><h3>Site visits</h3><p>Visits organised by this employee.</p></div><span className="truvi-admin-profile-count">{selectedProfile.activity.siteVisits.length}</span></div>
                <div className="truvi-admin-profile-list">
                  {selectedProfile.activity.siteVisits.slice(0, 6).map((visit) => <article key={visit.id}><div><strong>Site visit</strong><small>{dt(visit.scheduledAt)} · Project {visit.projectId}</small></div><Status value={visit.status}/></article>)}
                  {!selectedProfile.activity.siteVisits.length && <p className="truvi-admin-profile-empty">No site visits recorded.</p>}
                </div>
              </section>

              <section className="truvi-admin-profile-card">
                <div className="truvi-admin-profile-card__title"><div><h3>Salary & payroll</h3><p>Recent payroll records.</p></div><span className="truvi-admin-profile-count">{selectedProfile.activity.salaryRecords.length}</span></div>
                <div className="truvi-admin-profile-list">
                  {selectedProfile.activity.salaryRecords.slice(0, 6).map((record) => <article key={record.id}><div><strong>{record.monthKey} · {money(record.netPayable)}</strong><small>Gross {money(record.grossSalary)} · Allowances {money(record.allowances)} · Deductions {money(record.deductions)}</small>{record.status === "PAID" && <small>Paid {date(record.paymentDate)} · {record.paymentReference || "No payment reference"}</small>}</div><Status value={record.status}/></article>)}
                  {!selectedProfile.activity.salaryRecords.length && <p className="truvi-admin-profile-empty">No salary records.</p>}
                </div>
              </section>
            </div>
          </div>

          <footer className="truvi-admin-profile-modal__footer">
            <span>Private HR information · Visible to authorised administrators only</span>
            <button type="button" onClick={() => setSelectedProfile(null)}>Close profile</button>
          </footer>
        </section>
      </div>, document.body)}

      {permissionEmployee && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setPermissionEmployee(null); }}>
          <section className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl border border-white/10 bg-card shadow-2xl overflow-hidden" role="dialog" aria-modal="true" aria-label={`Permissions for ${permissionEmployee.name}`}>
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-white/10 p-4 sm:p-5">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                  <ShieldCheck className="text-sky-400" size={18} />
                  Manage Permissions · {permissionEmployee.name}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {permissionEmployee.department} · {permissionEmployee.designation || "Employee"} · {permissionEmployee.officialEmail}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPermissionEmployee(null)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-white/10 hover:text-foreground transition"
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div className="flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
              {/* Quick 1-Click Role Presets */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    1-Click Role Presets
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedPerms([...ALL_PERMISSION_KEYS])}
                      className="text-[11px] font-medium text-sky-400 hover:underline"
                    >
                      Select All
                    </button>
                    <span className="text-muted-foreground">·</span>
                    <button
                      type="button"
                      onClick={() => setSelectedPerms([])}
                      className="text-[11px] font-medium text-red-400 hover:underline"
                    >
                      Clear All
                    </button>
                  </div>
                </div>
                <div className="grid gap-2 sm:grid-cols-3">
                  {PERMISSION_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setSelectedPerms([...preset.permissions])}
                      className={`flex flex-col items-start rounded-xl border p-2.5 text-left transition ${preset.tone}`}
                    >
                      <span className="text-xs font-bold">{preset.label}</span>
                      <span className="mt-1 text-[10px] opacity-80">{preset.description}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Count Banner */}
              <div className="flex items-center justify-between rounded-xl border border-sky-500/20 bg-sky-500/5 px-3.5 py-2">
                <span className="text-xs font-medium text-sky-200">
                  <strong>{selectedPerms.length}</strong> of {ALL_PERMISSION_KEYS.length} permissions active
                </span>
                <span className="text-[11px] text-muted-foreground">Click buttons below to toggle permissions</span>
              </div>

              {/* Grouped Permissions */}
              <div className="space-y-4">
                {PERMISSION_GROUPS.map((group) => {
                  const allGroupKeys = group.permissions.map((p) => p.key);
                  const isAllGroupSelected = allGroupKeys.every((k) => selectedPerms.includes(k));
                  const toggleGroup = () => {
                    if (isAllGroupSelected) {
                      setSelectedPerms((prev) => prev.filter((k) => !allGroupKeys.includes(k)));
                    } else {
                      setSelectedPerms((prev) => Array.from(new Set([...prev, ...allGroupKeys])));
                    }
                  };

                  return (
                    <div key={group.group} className="rounded-xl border border-white/10 bg-white/[0.015] p-3.5 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <h3 className="text-xs font-bold text-foreground">{group.group}</h3>
                          <p className="text-[11px] text-muted-foreground">{group.description}</p>
                        </div>
                        <button
                          type="button"
                          onClick={toggleGroup}
                          className="text-[11px] font-medium text-primary hover:underline"
                        >
                          {isAllGroupSelected ? "Deselect Group" : "Select Group"}
                        </button>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {group.permissions.map((item) => {
                          const isSelected = selectedPerms.includes(item.key);
                          return (
                            <button
                              key={item.key}
                              type="button"
                              onClick={() => {
                                setSelectedPerms((prev) =>
                                  prev.includes(item.key) ? prev.filter((k) => k !== item.key) : [...prev, item.key]
                                );
                              }}
                              className={`flex items-start gap-2.5 rounded-xl border p-2.5 text-left transition ${
                                isSelected
                                  ? "border-sky-500/50 bg-sky-500/10 text-foreground shadow-sm"
                                  : "border-white/10 bg-background/50 text-muted-foreground hover:border-white/20 hover:text-foreground"
                              }`}
                            >
                              <div
                                className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition ${
                                  isSelected
                                    ? "border-sky-500 bg-sky-500 text-white"
                                    : "border-white/20 bg-white/5"
                                }`}
                              >
                                {isSelected && <Check size={11} className="stroke-[3]" />}
                              </div>
                              <div className="min-w-0">
                                <p className="text-xs font-semibold">{item.label}</p>
                                <p className="text-[10px] text-muted-foreground line-clamp-1">{item.desc}</p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between border-t border-white/10 bg-muted/20 p-4">
              <span className="text-xs text-muted-foreground">
                {selectedPerms.length} permissions will be assigned.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPermissionEmployee(null)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium hover:bg-white/5 transition"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={savingPerms}
                  onClick={() => void saveEmployeePermissions()}
                  className="rounded-xl bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground shadow hover:opacity-90 disabled:opacity-50 transition"
                >
                  {savingPerms ? "Saving…" : "Save Permissions"}
                </button>
              </div>
            </div>
          </section>
        </div>,
        document.body
      )}

      {directTaskEmployee && createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) setDirectTaskEmployee(null); }}>
          <section className="flex max-h-[90vh] w-full max-w-lg flex-col rounded-2xl border border-white/10 bg-card shadow-2xl overflow-hidden" role="dialog" aria-modal="true" aria-label={`Assign Task to ${directTaskEmployee.name}`}>
            <div className="flex items-center justify-between border-b border-white/10 p-4">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-foreground">
                  <ListChecks className="text-emerald-400" size={18} />
                  Assign Task · {directTaskEmployee.name}
                </h2>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {directTaskEmployee.department} · {directTaskEmployee.designation || "Employee"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDirectTaskEmployee(null)}
                className="rounded-lg p-1.5 text-muted-foreground hover:bg-white/10 hover:text-foreground transition"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={saveDirectTask} className="p-4 space-y-3 overflow-y-auto">
              <Field
                label="Task title"
                required
                value={directTaskForm.title}
                onChange={(v) => setDirectTaskForm((s) => ({ ...s, title: v }))}
                placeholder="e.g. Call back 5 new Meta leads from Truvi Haven"
              />
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField
                  label="Priority"
                  value={directTaskForm.priority}
                  onChange={(v) => setDirectTaskForm((s) => ({ ...s, priority: v }))}
                  options={["LOW", "MEDIUM", "HIGH", "URGENT"].map((v) => ({ value: v, label: v }))}
                />
                <Field
                  label="Deadline"
                  type="datetime-local"
                  value={directTaskForm.deadlineAt}
                  onChange={(v) => setDirectTaskForm((s) => ({ ...s, deadlineAt: v }))}
                />
              </div>
              <Field
                label="Category"
                value={directTaskForm.category}
                onChange={(v) => setDirectTaskForm((s) => ({ ...s, category: v }))}
                placeholder="e.g. CRM / Follow-up"
              />
              <label className="block space-y-1.5 text-sm">
                <span className="text-muted-foreground">Description</span>
                <textarea
                  className="w-full rounded-xl border border-white/10 bg-background px-3 py-2.5 text-sm outline-none focus:border-primary"
                  rows={3}
                  value={directTaskForm.description}
                  onChange={(e) => setDirectTaskForm((s) => ({ ...s, description: e.target.value }))}
                  placeholder="Details or instructions for the employee..."
                />
              </label>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setDirectTaskEmployee(null)}
                  className="rounded-xl border border-white/10 px-4 py-2 text-xs font-medium hover:bg-white/5 transition"
                >
                  Cancel
                </button>
                <button
                  disabled={savingDirectTask || !directTaskForm.title.trim()}
                  className="rounded-xl bg-primary px-5 py-2 text-xs font-semibold text-primary-foreground shadow hover:opacity-90 disabled:opacity-50 transition"
                >
                  {savingDirectTask ? "Assigning…" : "Assign Task"}
                </button>
              </div>
            </form>
          </section>
        </div>,
        document.body
      )}

      <LeadFormDetailsModal
        lead={detailLead}
        assigneeNames={
          detailLead
            ? employees
                .filter((e) => {
                  const ids = detailLead.assignedToIds?.length
                    ? detailLead.assignedToIds
                    : (detailLead.assignedToId ? [detailLead.assignedToId] : []);
                  return e.accountUserId && ids.includes(e.accountUserId);
                })
                .map((e) => e.name)
            : []
        }
        onClose={() => setDetailLead(null)}
      />
    </div>
  );
}
