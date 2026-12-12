import React, { useMemo, useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import {
  Search,
  Building2,
  Boxes,
  MapPin,
  BarChart3,
  Lightbulb,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  MinusCircle,
  ArrowDownCircle,
  ArrowUpCircle,
  Syringe,
  RefreshCw,
  Loader2,
  AlertOctagon,
  Calendar,
  Pill,
  X,
  ListChecks,
  Clock,
  ExternalLink,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  SlidersHorizontal,
  ChevronRight,
} from "lucide-react";
import { useAvdcData } from "./useAvdcData";
import avdcLogo from "./assets/avdc-logo.png";
import { useDispenseTheme, ThemeToggle } from "./DispenseTheme";
import "./dispense-theme.css";
import "./dashboard-theme.css";

const NAVY = "#0d2a63";
const NAVY_DEEP = "#0a1f4d";

const STATUS = {
  ok: { text: "text-slate-700", bg: "", badgeBg: "bg-[#eaf7ef]", badgeText: "text-[#16a34a]", icon: CheckCircle2, dot: "bg-[#22c55e]", label: "เพียงพอ" },
  near: { text: "text-[#d97706] font-bold", bg: "bg-[#fef6df]", badgeBg: "bg-[#fef6df]", badgeText: "text-[#b7860b]", icon: AlertTriangle, dot: "bg-[#f2c14e]", label: "ใกล้ต่ำกว่า Min" },
  low: { text: "text-[#dc2626] font-bold", bg: "bg-[#fdeaea] ring-1 ring-inset ring-[#f3b4b4]", badgeBg: "bg-[#fdeaea]", badgeText: "text-[#dc2626]", icon: XCircle, dot: "bg-[#e5534b]", label: "ต่ำกว่า Min" },
  over: { text: "text-[#7c3aed] font-bold", bg: "bg-[#f1ebff]", badgeBg: "bg-[#f1ebff]", badgeText: "text-[#6d28d9]", icon: ArrowUpCircle, dot: "bg-[#8b5cf6]", label: "มากกว่า Max" },
  none: { text: "text-slate-300", bg: "", badgeBg: "bg-slate-100", badgeText: "text-slate-400", icon: MinusCircle, dot: "bg-slate-300", label: "ไม่มี" },
};

function statusOf(cell) {
  if (!cell) return "none";
  const { quantity, min, max } = cell;
  // ไม่มีคงเหลือเลย (0 หรือไม่มีค่า) ให้ถือเป็น "ไม่มี" (เทา) เสมอ ไม่ตีเป็น "ต่ำกว่า Min" (แดง)
  // เพราะ "ต่ำกว่า Min" ควรสื่อถึงมีของอยู่บ้างแต่ไม่พอ ไม่ใช่กรณีไม่มีของเลย
  if (!quantity || quantity <= 0) return "none";
  if (min == null) return "ok";
  if (quantity < min) return "low";
  if (min > 0 && quantity <= min * 1.2) return "near";
  if (max != null && quantity > max) return "over";
  return "ok";
}

// =========================================================================
// SVG โลโก้ทางการ AVDC (ดั้งเดิม)
// =========================================================================
function OfficialAVDCLogo({ className = "h-20 w-20" }) {
  return (
    <svg className={className} viewBox="0 0 100 120" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M50 5 L90 25 V65 C90 85 70 105 50 110 C30 105 10 85 10 65 V25 L50 5 Z" fill="#0d2a63" stroke="#0d2a63" strokeWidth="2" />
      <g clipPath="url(#shield-clip)">
        <path d="M50 12 L83 28.5 V62 C83 78 68 94 50 98 C32 94 17 78 17 62 V28.5 L50 12 Z" fill="white" />
        <path d="M17 28.5 V57 H50 V12 Z" fill="#1e824c" />
        <path d="M50 12 V57 H83 V28.5 Z" fill="#20509e" />
        <path d="M17 57 V62 C17 78 32 94 50 98 V57 H17 Z" fill="#1b4f72" />
        <path d="M50 57 V98 C68 94 83 78 83 62 V57 H50 Z" fill="#cb2424" />
      </g>
      <path d="M50 12 L83 28.5 V62 C83 78 68 94 50 98 C32 94 17 78 17 62 V28.5 L50 12 Z" fill="none" stroke="white" strokeWidth="2.5" />
      <text x="50" y="40" fill="white" fontSize="17" fontWeight="900" textAnchor="middle" fontFamily="Kanit, sans-serif">AVDC</text>
      <path d="M26 65 H34 L38 52 L44 76 L48 60 L52 68 H74" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="34" cy="65" r="3.5" fill="#38bdf8" stroke="white" strokeWidth="1" />
      <path id="sub-curve" d="M 12 95 Q 50 122 88 95" fill="none" />
      <text fill="#0d2a63" fontSize="5.8" fontWeight="bold" fontFamily="Kanit, sans-serif">
        <textPath href="#sub-curve" startOffset="50%" textAnchor="middle">
          Antidote &amp; Vital Drug Center
        </textPath>
      </text>
      <defs>
        <clipPath id="shield-clip">
          <path d="M50 12 L83 28.5 V62 C83 78 68 94 50 98 C32 94 17 78 17 62 V28.5 L50 12 Z" />
        </clipPath>
      </defs>
    </svg>
  );
}

// =========================================================================
// Component การ์ดสรุปยอด (พร้อมระบบป้องกันข้อความตกหล่น)
// =========================================================================
function SummaryCard({ customIcon, label, value, unit, borderColor, bg, isLast, onClick, hint }) {
  const clickable = typeof onClick === "function";
  return (
    <div
      onClick={onClick}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={(e) => {
        if (clickable && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onClick(e);
        }
      }}
      className={`avd-summary group relative flex w-full min-w-0 items-center gap-3 overflow-hidden rounded-2xl p-3.5 pl-4 font-['Kanit'] ${clickable ? "cursor-pointer" : ""}`}
      style={{ "--tone": borderColor, "--tone-bg": bg }}
    >
      <div className="avd-summary-icon flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl">{customIcon}</div>
      <div className="min-w-0 flex-1">
        <span className="av-muted mb-1 block truncate text-xs font-bold leading-tight">{label}</span>
        <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0">
          <span className="av-text whitespace-nowrap text-2xl font-black leading-none tabular-nums md:text-3xl">{value}</span>
          {unit && <span className="av-faint text-xs font-bold leading-tight">{unit}</span>}
        </div>
        {hint && <span className="av-muted mt-1.5 block truncate text-[11px] font-semibold leading-tight">{hint}</span>}
      </div>
      {clickable && <ChevronRight className="av-faint h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5" />}
    </div>
  );
}

// =========================================================================
// Modal แสดงรายละเอียดเมื่อคลิกการ์ดสรุปยอด (ดึงข้อมูลจริงจาก useAvdcData)
// =========================================================================
function DetailModal({ open, onClose, title, subtitle, icon, children }) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 font-['Kanit'] backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="avd-modal w-full max-w-2xl max-h-[85vh] overflow-hidden rounded-3xl shadow-2xl flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-100 p-4">
          <div className="flex items-center gap-2.5 min-w-0">
            {icon}
            <div className="min-w-0">
              <h3 className="text-base font-bold text-slate-800 truncate">{title}</h3>
              {subtitle && <p className="text-xs text-slate-400 truncate">{subtitle}</p>}
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-4">{children}</div>
      </div>
    </div>
  );
}

function StatusBadge({ status }) {
  const s = STATUS[status];
  const Icon = s.icon;
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-semibold ${s.badgeBg} ${s.badgeText} font-['Kanit']`}>
      <Icon className="h-3.5 w-3.5" /> {s.label}
    </span>
  );
}

function formatThaiDateTime(iso) {
  if (!iso) return "-";
  try {
    const d = new Date(iso);
    const buddhistYear = d.getFullYear() + 543;
    const months = [
      "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
      "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
    ];
    const time = d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
    return `${d.getDate()} ${months[d.getMonth()]} ${buddhistYear}\n${time} น.`;
  } catch {
    return iso;
  }
}


export default function AVDCDashboard() {
  const { loading, refreshing, error, departments, drugRows, totalDrugCount, totalQuantity, lastUpdated, expiringLots, lotsByDrugDept, reload } = useAvdcData();
  const navigate = useNavigate();
  // โหมดสว่าง / มืด / อัตโนมัติ (UI เท่านั้น — ใช้ค่าร่วมกับหน้าบันทึกจ่ายยา)
  const { mode: themeMode, setMode: setThemeMode } = useDispenseTheme();
  const [query, setQuery] = useState("");
  const [filterDept, setFilterDept] = useState("all"); // "all" | ชื่อหน่วยงาน — แสดงเฉพาะยาที่มีของในหน่วยงานนี้
  const [filterStatus, setFilterStatus] = useState("all"); // "all" | "low" | "near" | "over" | "ok"
  const [sortBy, setSortBy] = useState(null); // null = เรียงตามชื่อยา (ค่าเริ่มต้น) | ชื่อหน่วยงาน = เรียงตามยอดคงเหลือของหน่วยงานนั้น
  const [sortDir, setSortDir] = useState("asc"); // "asc" | "desc"
  const [activeModal, setActiveModal] = useState(null); // "drugs" | "depts" | "qty" | "expiring" | "watch" | null
  const [watchStatus, setWatchStatus] = useState(null); // "low" | "near" | "over" — ใช้ตอนเปิด popup รายการที่ต้องติดตาม
  const [cellDetail, setCellDetail] = useState(null); // { drugName, deptName, deptId, cell } — ใช้ตอนคลิกยอดคงเหลือในตารางหลัก (แสดง popup แทนการเปลี่ยนหน้าไปคลังยา)

  // นาฬิกาปัจจุบัน (อัปเดตทุกนาที)
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  // ไปหน้าคลังยา พร้อมค้นหาชื่อยา/หน่วยงานที่ต้องการให้ทันที (ใช้ตอนคลิกยอดที่ต่ำกว่า Min ในตาราง)
  function goToWarehouse({ drugName, departmentId } = {}) {
    const params = new URLSearchParams();
    if (drugName) params.set("q", drugName);
    if (departmentId != null) params.set("dept", String(departmentId));
    const qs = params.toString();
    navigate(`/admin/warehouse${qs ? `?${qs}` : ""}`);
  }

  const homeDept = departments.find((d) => d.is_home);
  const warehouseDept = departments.find((d) => d.name === "คลังยา");

  // รายการยาทั้งหมด พร้อมยอดคงเหลือรวมทุกหน่วยงาน (สำหรับการ์ด "รายการ Antidote")
  const drugTotals = useMemo(
    () =>
      drugRows
        .map((d) => ({
          name: d.name,
          total: Object.values(d.byDept).reduce((sum, c) => sum + (c?.quantity || 0), 0),
          deptCount: Object.values(d.byDept).filter((c) => c && c.quantity > 0).length,
        }))
        .sort((a, b) => a.name.localeCompare(b.name, "th")),
    [drugRows]
  );

  // สรุปยอดคงเหลือ + จำนวนรายการยา แยกตามหน่วยงาน (สำหรับการ์ด "หน่วยงานที่มียา" และ "จำนวนยาคงเหลือ")
  const deptTotals = useMemo(
    () =>
      departments
        .map((dep) => ({
          ...dep,
          total: drugRows.reduce((sum, d) => sum + (d.byDept[dep.name]?.quantity || 0), 0),
          itemCount: drugRows.filter((d) => d.byDept[dep.name] && d.byDept[dep.name].quantity > 0).length,
        }))
        .sort((a, b) => b.total - a.total),
    [departments, drugRows]
  );

  const filteredDrugs = useMemo(() => {
    let rows = drugRows;

    if (query.trim()) {
      rows = rows.filter((d) => d.name.toLowerCase().includes(query.trim().toLowerCase()));
    }

    if (filterDept !== "all") {
      rows = rows.filter((d) => d.byDept[filterDept] && d.byDept[filterDept].quantity > 0);
    }

    if (filterStatus !== "all") {
      rows = rows.filter((d) => {
        // ถ้าเลือกกรองหน่วยงานไว้ด้วย ให้เช็คสถานะเฉพาะหน่วยงานนั้น ไม่งั้นเช็คว่ามีหน่วยงานไหนตรงเงื่อนไขบ้าง
        if (filterDept !== "all") return statusOf(d.byDept[filterDept]) === filterStatus;
        return Object.values(d.byDept).some((cell) => statusOf(cell) === filterStatus);
      });
    }

    if (sortBy) {
      rows = [...rows].sort((a, b) => {
        const qa = a.byDept[sortBy]?.quantity ?? -1;
        const qb = b.byDept[sortBy]?.quantity ?? -1;
        return sortDir === "asc" ? qa - qb : qb - qa;
      });
    } else {
      rows = [...rows].sort((a, b) => {
        const cmp = a.name.localeCompare(b.name, "th");
        return sortDir === "asc" ? cmp : -cmp;
      });
    }

    return rows;
  }, [query, drugRows, filterDept, filterStatus, sortBy, sortDir]);

  function toggleSort(colKey) {
    if (sortBy === colKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(colKey);
      setSortDir(colKey === null ? "asc" : "desc"); // คลิกหน่วยงานครั้งแรก เรียงมาก→น้อยก่อน (ดูของใกล้หมดง่ายกว่า)
    }
  }

  const summaryRows = useMemo(
    () =>
      drugRows
        .map((d) => ({
          name: d.name,
          home: d.byDept[homeDept?.name],
          warehouse: d.byDept[warehouseDept?.name],
        }))
        .filter((r) => r.home || r.warehouse),
    [drugRows, homeDept, warehouseDept]
  );

  const watchlist = useMemo(() => {
    const items = [];
    drugRows.forEach((d) => {
      Object.entries(d.byDept).forEach(([deptName, cell]) => {
        const status = statusOf(cell);
        if (status !== "ok" && status !== "none") {
          items.push({
            drugName: d.name,
            deptName,
            deptId: departments.find((dep) => dep.name === deptName)?.id ?? null,
            status,
            quantity: cell?.quantity ?? null,
            min: cell?.min ?? null,
            max: cell?.max ?? null,
            lots: lotsByDrugDept[`${d.name}||${deptName}`] || [],
          });
        }
      });
    });
    return items;
  }, [drugRows, lotsByDrugDept, departments]);

  const watchCounts = {
    low: watchlist.filter((w) => w.status === "low").length,
    near: watchlist.filter((w) => w.status === "near").length,
    over: watchlist.filter((w) => w.status === "over").length,
  };
  // ใช้แค่เลือกสีการ์ด "รายการที่ต้องติดตาม": เป็นโทนแดงเฉพาะตอนมีรายการต่ำกว่า Min จริง
  const hasCritical = watchCounts.low > 0;
  // ล็อตที่หมดอายุใกล้ที่สุด (ใช้แสดงบรรทัดสรุปใต้การ์ด "ยาใกล้หมดอายุ" เท่านั้น)
  const nearestExpiring = expiringLots.length
    ? expiringLots.reduce((a, b) => ((b.daysLeft ?? Infinity) < (a.daysLeft ?? Infinity) ? b : a))
    : null;

  // สัดส่วนสถานะยาทั้งหมด (นับทุก เพียงพอ/ใกล้ต่ำกว่า/ต่ำกว่า/เกิน Max ยกเว้น "ไม่มี") — ใช้ทำแถบสรุปในการ์ดรายการที่ต้องติดตาม
  const statusBreakdown = useMemo(() => {
    const counts = { ok: 0, near: 0, low: 0, over: 0 };
    drugRows.forEach((d) => {
      Object.values(d.byDept).forEach((cell) => {
        const status = statusOf(cell);
        if (status === "none") return;
        counts[status] += 1;
      });
    });
    const total = counts.ok + counts.near + counts.low + counts.over;
    return { counts, total };
  }, [drugRows]);

  // 3 รายการวิกฤตสุดสำหรับพรีวิวในการ์ด — ต่ำกว่า Min ก่อน (ยิ่งน้อยยิ่งเร่งด่วน) ตามด้วยใกล้ต่ำกว่า Min แล้วค่อยเกิน Max (ยิ่งเกินเยอะยิ่งเร่งด่วน)
  const topWatchItems = useMemo(() => {
    const priority = { low: 0, near: 1, over: 2 };
    return [...watchlist]
      .sort((a, b) => {
        if (priority[a.status] !== priority[b.status]) return priority[a.status] - priority[b.status];
        if (a.status === "over") return (b.quantity ?? 0) - (a.quantity ?? 0);
        return (a.quantity ?? 0) - (b.quantity ?? 0);
      })
      .slice(0, 3);
  }, [watchlist]);

  if (loading) {
    return (
      <div className="flex min-h-[400px] w-full items-center justify-center gap-2 av-app avd-dash text-slate-500 font-['Kanit']">
        <Loader2 className="h-5 w-5 animate-spin" /> กำลังโหลดข้อมูล...
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex min-h-[400px] w-full flex-col items-center justify-center gap-2 av-app avd-dash p-6 text-center text-slate-500 font-['Kanit']">
        <AlertOctagon className="h-8 w-8 text-red-400" />
        <p className="font-bold text-red-500">ดึงข้อมูลไม่สำเร็จ</p>
        <p className="max-w-md text-xs text-slate-400">{error.message || "โปรดตรวจสอบสิทธิ์ในการเชื่อมต่อ"}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full max-w-[100vw] overflow-x-hidden av-app avd-dash font-['Kanit'] text-slate-800 avdc-crisp-text">
      <style>{`
        .avdc-crisp-text, .avdc-crisp-text * {
          -webkit-font-smoothing: subpixel-antialiased;
          -moz-osx-font-smoothing: auto;
          text-rendering: optimizeLegibility;
          font-feature-settings: "kern" 1;
          font-kerning: normal;
        }
      `}</style>
      <div className="mx-auto max-w-[1460px] p-4 md:p-5">
        
        {/* ========================================================================= */}
        {/* 1. ส่วนบนสุด (Header Area) รองรับ Responsive Grid */}
        {/* ========================================================================= */}
        <div className="mb-4">
          
          {/* ส่วนหัว และ การ์ดข้อมูล 4 ใบ */}
          <div className="av-card av-header av-card-accent rounded-3xl p-4 pt-5 md:p-5 md:pt-6 flex flex-col justify-between gap-4 min-w-0">
            
            {/* โลโก้, ชื่อศูนย์ และ แถบอัปเดตล่าสุด */}
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3 md:gap-4 min-w-0">
                <div className="avd-logo shrink-0">
                  <img src={avdcLogo} alt="AVDC Logo" className="h-12 w-12 sm:h-20 sm:w-20 md:h-24 md:w-24 object-contain" />
                </div>
                <div className="min-w-0">
                  <h1 className="av-brand-title text-xl sm:text-3xl md:text-4xl font-black tracking-tight truncate">
                    AVDC DASHBOARD
                  </h1>
                  <p className="text-sm sm:text-lg md:text-xl font-bold leading-normal truncate">
                    <span className="text-[#16a34a]">Antidote</span> &amp; <span className="text-[#dc2626]">Vital Drug</span>{" "}
                    <span className="text-slate-700">Center</span>
                  </p>
                  <p className="text-xs md:text-sm font-semibold text-slate-400 truncate">ศูนย์ Antidote และ Vital Drug โรงพยาบาลกุมภวาปี</p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start sm:justify-end sm:self-center">
              {/* ปรับโหมดสว่าง / มืด */}
              <div className="av-glass rounded-2xl px-1.5 py-1.5">
                <ThemeToggle mode={themeMode} onChange={setThemeMode} />
              </div>

              {/* กล่องอัปเดตข้อมูล */}
              <div className="av-glass flex items-center gap-3 rounded-2xl px-3 py-2 text-sm">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0d2a63]/5 text-[#0d2a63]">
                  <Calendar className="h-4 w-4" />
                </div>
                <div className="leading-tight">
                  <div className="font-bold text-slate-400 text-[10.5px] mb-0.5">อัปเดตล่าสุด</div>
                  <div className="font-extrabold text-slate-700 text-xs md:text-sm whitespace-pre-line">
                    {formatThaiDateTime(now.toISOString())}
                  </div>
                </div>
                <button
                  onClick={() => reload()}
                  disabled={refreshing}
                  className="ml-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:bg-slate-50 disabled:opacity-60 shadow-sm"
                >
                  <RefreshCw className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`} />
                </button>
              </div>
              </div>
            </div>

            {/* การ์ดสรุปทั้ง 4 ใบ (Top Summary Cards) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <SummaryCard 
                customIcon={<MedicineBottleIcon />} 
                label="รายการ Antidote / Vital Drug" 
                value={totalDrugCount} 
                unit="รายการ" 
                borderColor="#c8ebd3"
                bg="#eaf7ef"
                hint={watchCounts.low > 0 ? `ต่ำกว่า Min ${watchCounts.low} รายการ` : "ไม่มีรายการต่ำกว่า Min"}
                onClick={() => setActiveModal("drugs")}
              />
              <SummaryCard 
                customIcon={<HospitalBuildingIcon />} 
                label="หน่วยงานที่มียา" 
                value={departments.length} 
                unit="หน่วยงาน" 
                borderColor="#fcebc4"
                bg="#fef6df"
                onClick={() => setActiveModal("depts")}
              />
              <SummaryCard 
                customIcon={<MedicineBoxIcon />} 
                label="จำนวนยาคงเหลือรวม" 
                value={totalQuantity.toLocaleString()} 
                unit="หน่วย" 
                borderColor="#e3dbfc"
                bg="#f1eefc"
                onClick={() => setActiveModal("qty")}
              />
              <SummaryCard 
                customIcon={<ExpiringSoonIcon />} 
                label="ยาใกล้หมดอายุ (90 วัน)" 
                value={expiringLots.length} 
                unit="ล็อต" 
                borderColor={expiringLots.length > 0 ? "#fb923c" : "#e2e8f0"}
                bg={expiringLots.length > 0 ? "#ffedd5" : "#f8fafc"}
                isLast={true}
                hint={nearestExpiring ? `ใกล้สุด: ${nearestExpiring.drugName} เหลือ ${nearestExpiring.daysLeft} วัน` : "ไม่มีล็อตใกล้หมดอายุ"}
                onClick={() => setActiveModal("expiring")}
              />
            </div>

          </div>

        </div>

        {/* ========================================================================= */}
        {/* 2. ส่วนข้อมูลอื่นๆ ตาราง และไซด์บาร์ */}
        {/* ========================================================================= */}
        <div className="space-y-4">
          
          {/* ตารางข้อมูลยา — เต็มความกว้างหน้าจอ (ไม่มีไซด์บาร์ขวาแล้ว ลดการเลื่อน scroll แนวนอน) */}
          <main className="space-y-4 min-w-0">
            
            {/* ตารางหลัก: ยาในแต่ละหน่วยงาน */}
            <div className="av-card rounded-3xl p-4 md:p-5 min-w-0">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-700">
                  <MapPin className="av-c-primary h-4 w-4 shrink-0" />
                  ยา Antidote &amp; Vital Drug ที่มีในหน่วยงาน (แสดงเฉพาะคงเหลือ)
                </h2>
                <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
                  <div className="relative w-full sm:w-56">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="ค้นหา Antidote / Vital Drug..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-10 pr-3.5 text-sm outline-none transition focus:border-blue-500 focus:bg-white"
                    />
                  </div>
                  <div className="relative w-full sm:w-44">
                    <SlidersHorizontal className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <select
                      value={filterDept}
                      onChange={(e) => setFilterDept(e.target.value)}
                      className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3.5 text-sm outline-none transition focus:border-blue-500 focus:bg-white"
                    >
                      <option value="all">ทุกหน่วยงาน</option>
                      {departments.map((dep) => (
                        <option key={dep.id} value={dep.name}>{dep.name}</option>
                      ))}
                    </select>
                  </div>
                  <div className="relative w-full sm:w-44">
                    <AlertTriangle className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                    <select
                      value={filterStatus}
                      onChange={(e) => setFilterStatus(e.target.value)}
                      className="w-full appearance-none rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-3.5 text-sm outline-none transition focus:border-blue-500 focus:bg-white"
                    >
                      <option value="all">ทุกสถานะ</option>
                      <option value="low">ต่ำกว่า Min</option>
                      <option value="near">ใกล้ต่ำกว่า Min</option>
                      <option value="over">เกิน Max</option>
                      <option value="ok">เพียงพอ</option>
                    </select>
                  </div>
                  {(filterDept !== "all" || filterStatus !== "all" || query) && (
                    <button
                      onClick={() => { setFilterDept("all"); setFilterStatus("all"); setQuery(""); }}
                      className="flex items-center gap-1 rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-400 hover:text-red-500"
                    >
                      <X className="h-3.5 w-3.5" /> ล้างตัวกรอง
                    </button>
                  )}
                </div>
              </div>

              <p className="mb-2 hidden items-center gap-1 text-xs font-semibold text-slate-400 md:flex lg:hidden">
                <span>👉</span> เลื่อนซ้าย-ขวาเพื่อดูข้อมูลหน่วยงานอื่น
              </p>

              {/* มือถือ: แสดงเป็นการ์ดยาละใบ เฉพาะหน่วยงานที่มียานั้น (ข้อมูลชุดเดียวกับตาราง) */}
              <div className="space-y-2.5 md:hidden">
                {filteredDrugs.length === 0 && (
                  <p className="py-8 text-center text-sm text-slate-400">ไม่พบรายการที่ตรงกับตัวกรองที่เลือก</p>
                )}
                {filteredDrugs.map((row) => {
                  const deptCells = departments.filter((dep) => row.byDept[dep.name]);
                  return (
                    <div key={row.name} className="rounded-2xl border border-slate-100 bg-slate-50/50 p-3">
                      <div className="mb-2 flex items-center gap-2 font-bold text-slate-700">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-[#eaf1fb] text-[#20509e]">
                          <Syringe className="h-3.5 w-3.5" />
                        </span>
                        <span className="min-w-0 flex-1 truncate">{row.name}</span>
                        <span className="shrink-0 text-xs font-semibold text-slate-400">{deptCells.length} หน่วยงาน</span>
                      </div>
                      {deptCells.length === 0 ? (
                        <p className="text-xs text-slate-400">ยังไม่มีในหน่วยงานใด</p>
                      ) : (
                        <div className="grid grid-cols-2 gap-1.5">
                          {deptCells.map((dep) => {
                            const cell = row.byDept[dep.name];
                            const status = statusOf(cell);
                            const st = STATUS[status];
                            const isHome = dep.id === homeDept?.id;
                            return (
                              <button
                                key={dep.id}
                                onClick={() => setCellDetail({ drugName: row.name, deptName: dep.name, deptId: dep.id, cell })}
                                className={`flex min-w-0 items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left ${isHome ? "border-[#c9dafc] bg-[#eef4ff]" : "border-slate-100 bg-white"}`}
                              >
                                <span className="min-w-0 truncate text-xs font-semibold text-slate-500">{dep.name}</span>
                                <span className={`flex shrink-0 items-baseline gap-[2px] rounded-md px-1.5 py-0.5 tabular-nums ${status === "none" ? "text-slate-400" : st.text} ${st.bg}`}>
                                  <span className="text-sm font-extrabold">{cell.quantity || 0}</span>
                                  {cell.max != null && <span className="text-[10px] font-bold text-slate-400">/{cell.max}</span>}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="hidden overflow-x-auto rounded-xl md:block">
                <table className="w-full min-w-[1180px] border-collapse text-sm tabular-nums">
                  <thead>
                    <tr>
                      <th
                        onClick={() => toggleSort(null)}
                        className="sticky left-0 z-10 cursor-pointer select-none bg-white p-2 text-left align-bottom font-bold text-slate-600 border-b border-slate-100 hover:text-[#007bff]"
                        title="เรียงตามชื่อยา"
                      >
                        <span className="inline-flex items-center gap-1">
                          Antidote / Vital Drug
                          {sortBy === null ? (
                            sortDir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />
                          ) : (
                            <ArrowUpDown className="h-3 w-3 text-slate-300" />
                          )}
                        </span>
                      </th>
                      {departments.map((dep) => {
                        const isHome = dep.id === homeDept?.id;
                        const isSorted = sortBy === dep.name;
                        return (
                          <th 
                            key={dep.id} 
                            onClick={() => toggleSort(dep.name)}
                            className={`p-2 text-center align-bottom font-bold border-b border-slate-100 min-w-[72px] cursor-pointer select-none transition ${
                              isHome ? "bg-[#0d2a63] text-white rounded-t-lg hover:bg-[#0d2a63]/90" : "text-slate-600 hover:text-[#007bff]"
                            }`}
                            title={`เรียงตามยอดคงเหลือของ ${dep.name}`}
                          >
                            <div className="flex items-center justify-center gap-1 text-xs truncate">
                              {dep.name}
                              {isSorted ? (
                                sortDir === "asc" ? <ArrowUp className="h-3 w-3 shrink-0" /> : <ArrowDown className="h-3 w-3 shrink-0" />
                              ) : (
                                <ArrowUpDown className={`h-3 w-3 shrink-0 ${isHome ? "text-blue-200" : "text-slate-300"}`} />
                              )}
                            </div>
                            <div className={`text-[10.5px] font-semibold ${isHome ? "text-blue-100" : "text-slate-400"}`}>
                              คงเหลือ
                            </div>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredDrugs.length === 0 && (
                      <tr>
                        <td colSpan={departments.length + 1} className="py-8 text-center text-sm text-slate-400">
                          ไม่พบรายการที่ตรงกับตัวกรองที่เลือก
                        </td>
                      </tr>
                    )}
                    {filteredDrugs.map((row) => (
                      <tr key={row.name} className="border-t border-slate-100 hover:bg-slate-50/50">
                        <td className="sticky left-0 z-10 whitespace-nowrap bg-white p-2.5 font-bold text-slate-700 shadow-[2px_0_5px_rgba(0,0,0,0.02)]">
                          <span className="flex items-center gap-2">
                            <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[#eaf1fb] text-[#20509e]">
                              <Syringe className="h-3 w-3" />
                            </span>
                            {row.name}
                          </span>
                        </td>
                        {departments.map((dep) => {
                          const cell = row.byDept[dep.name];
                          const status = statusOf(cell);
                          const isHome = dep.id === homeDept?.id;
                          const st = STATUS[status];
                          const hasStock = cell && cell.quantity > 0;
                          // ยาถูกกำหนดในหน่วยงานนี้ (มี cell) แต่ quantity = 0 → แสดง 0/max
                          const isZeroStock = cell && (!cell.quantity || cell.quantity <= 0);

                          return (
                            <td key={dep.id} className={`p-1.5 text-center ${isHome ? "bg-[#eef4ff]" : ""}`}>
                              {hasStock ? (
                                <button
                                  onClick={() => setCellDetail({ drugName: row.name, deptName: dep.name, deptId: dep.id, cell })}
                                  className={`mx-auto flex h-8 w-[64px] items-center justify-center rounded-md leading-none transition hover:ring-2 hover:ring-offset-1 ${st.text} ${st.bg}`}
                                  title={`ดูรายละเอียด: ${row.name} (${dep.name})${cell.max != null ? ` — Max ${cell.max}` : ""}`}
                                >
                                  <span className="flex items-baseline gap-[3px]">
                                    <span className="text-[15px] font-extrabold">{cell.quantity}</span>
                                    {cell.max != null && (
                                      <span className="text-[11px] font-bold text-slate-400">/{cell.max}</span>
                                    )}
                                  </span>
                                </button>
                              ) : isZeroStock ? (
                                // มี cell (ยาถูกกำหนดไว้) แต่ quantity = 0 → แสดง 0/max
                                <button
                                  onClick={() => setCellDetail({ drugName: row.name, deptName: dep.name, deptId: dep.id, cell })}
                                  className="mx-auto flex h-8 w-[64px] items-center justify-center rounded-md leading-none transition hover:ring-2 hover:ring-offset-1 text-slate-400"
                                  title={`ไม่มีคงเหลือ: ${row.name} (${dep.name})${cell.max != null ? ` — Max ${cell.max}` : ""}`}
                                >
                                  <span className="flex items-baseline gap-[3px]">
                                    <span className="text-[15px] font-extrabold">0</span>
                                    {cell.max != null && (
                                      <span className="text-[11px] font-bold text-slate-300">/{cell.max}</span>
                                    )}
                                  </span>
                                </button>
                              ) : (
                                // ไม่มี cell เลย (ยาไม่ถูกกำหนดในหน่วยงานนี้) → แสดง -
                                <div className="mx-auto flex h-8 w-[60px] items-center justify-center" title="ไม่มีในหน่วยงานนี้">
                                  <span className="h-1.5 w-1.5 rounded-full bg-slate-200" />
                                </div>
                              )}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* คำอธิบายด้านล่างตาราง */}
              <div className="mt-3.5 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <span className="font-bold text-slate-400">หมายเหตุ: แสดงเฉพาะ "คงเหลือ" (หน่วย: ขวด/หลอด/ชุด)</span>
                {Object.entries(STATUS).filter(([k]) => k !== "none").map(([key, s]) => (
                  <span key={key} className="flex items-center gap-1.5 font-semibold">
                    <span className={`inline-block h-2.5 w-2.5 rounded-full ${s.dot}`} /> {s.label}
                  </span>
                ))}
              </div>
            </div>

            {/* ตารางเปรียบเทียบ Min/Max */}
            <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_320px] xl:items-start">
              <div className="av-card rounded-3xl p-4 md:p-5 min-w-0">
                <h2 className="mb-3 flex items-center gap-2 text-base font-bold text-slate-700">
                  <BarChart3 className="av-c-primary h-4 w-4 shrink-0" />
                  <span className="truncate">สถานะคงคลัง (ศูนย์ AVDC และ คลังยา)</span>
                </h2>
                <p className="mb-2 flex items-center gap-1 text-xs font-semibold text-slate-400 sm:hidden">
                  <span>👉</span> เลื่อนซ้าย-ขวาเพื่อดูข้อมูลเพิ่มเติม
                </p>
                <div className="overflow-x-auto rounded-xl">
                  <table className="w-full min-w-[560px] border-collapse text-sm tabular-nums">
                    <thead>
                      <tr>
                        <th rowSpan={2} className="border-b border-slate-200 p-2 text-left font-bold text-slate-600">Antidote / Vital Drug</th>
                        <th colSpan={4} className="border-b border-slate-200 bg-[#eef6ff] p-2 text-center font-bold text-[#1e589e]">ศูนย์ AVDC (Phar-OPD)</th>
                        <th colSpan={4} className="border-b border-slate-200 bg-[#eaf7ef] p-2 text-center font-bold text-[#1b723a]">คลังยา</th>
                      </tr>
                      <tr className="text-xs text-slate-400">
                        <th className="p-1 text-center border-b border-slate-100">Min</th>
                        <th className="p-1 text-center border-b border-slate-100">Max</th>
                        <th className="p-1 text-center border-b border-slate-100">คงเหลือ</th>
                        <th className="p-1 text-center border-b border-slate-100">สถานะ</th>
                        <th className="p-1 text-center border-b border-slate-100">Min</th>
                        <th className="p-1 text-center border-b border-slate-100">Max</th>
                        <th className="p-1 text-center border-b border-slate-100">คงเหลือ</th>
                        <th className="p-1 text-center border-b border-slate-100">สถานะ</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summaryRows.map((s) => {
                        const homeStatus = statusOf(s.home);
                        const whStatus = statusOf(s.warehouse);
                        const homeNeedsAttention = homeStatus === "low" || homeStatus === "near" || homeStatus === "over";
                        const whNeedsAttention = whStatus === "low" || whStatus === "near" || whStatus === "over";
                        return (
                          <tr key={s.name} className="border-t border-slate-100 hover:bg-slate-50/50">
                            <td className="p-2 font-bold text-slate-700">{s.name}</td>
                            <td className="p-1 text-center text-slate-500 font-semibold">{s.home?.min ?? "-"}</td>
                            <td className="p-1 text-center text-slate-500 font-semibold">{s.home?.max ?? "-"}</td>
                            <td className={`p-1 text-center font-extrabold ${STATUS[homeStatus].text}`}>{s.home && s.home.quantity !== 0 ? s.home.quantity : "-"}</td>
                            <td className="p-1 text-center">
                              {homeNeedsAttention ? (
                                <button
                                  onClick={() => setCellDetail({ drugName: s.name, deptName: homeDept?.name, deptId: homeDept?.id, cell: s.home })}
                                  className="transition hover:opacity-75"
                                  title={`ดูรายละเอียด: ${s.name} (${homeDept?.name})`}
                                >
                                  <StatusBadge status={homeStatus} />
                                </button>
                              ) : (
                                <StatusBadge status={homeStatus} />
                              )}
                            </td>
                            <td className="p-1 text-center text-slate-500 font-semibold">{s.warehouse?.min ?? "-"}</td>
                            <td className="p-1 text-center text-slate-500 font-semibold">{s.warehouse?.max ?? "-"}</td>
                            <td className={`p-1 text-center font-extrabold ${STATUS[whStatus].text}`}>{s.warehouse && s.warehouse.quantity !== 0 ? s.warehouse.quantity : "-"}</td>
                            <td className="p-1 text-center">
                              {whNeedsAttention ? (
                                <button
                                  onClick={() => setCellDetail({ drugName: s.name, deptName: warehouseDept?.name, deptId: warehouseDept?.id, cell: s.warehouse })}
                                  className="transition hover:opacity-75"
                                  title={`ดูรายละเอียด: ${s.name} (${warehouseDept?.name})`}
                                >
                                  <StatusBadge status={whStatus} />
                                </button>
                              ) : (
                                <StatusBadge status={whStatus} />
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* ฝั่งขวา: รายการที่ต้องติดตาม + คำแนะนำการแปลผล + ติดต่อสอบถาม อยู่แถวเดียวกับตารางสถานะคงคลัง */}
              <div className="flex flex-col gap-4">

              {/* การ์ดรายการติดตามด่วน */}
              <div className={`rounded-3xl p-4 flex flex-col justify-between ${hasCritical ? "border border-red-100 bg-[#fff5f5] shadow-sm" : "av-card"}`}>
                <div>
                  <h3 className={`mb-3 text-sm font-black tracking-wide uppercase ${hasCritical ? "text-red-700" : "text-slate-700"}`}>รายการที่ต้องติดตาม</h3>
                  <div className="space-y-2.5">
                    <button
                      onClick={() => { setWatchStatus("low"); setActiveModal("watch"); }}
                      className="flex w-full items-center justify-between rounded-xl bg-white/90 px-3 py-2 text-sm border border-red-100 transition hover:bg-white hover:shadow-sm"
                      title="คลิกเพื่อดูรายการ"
                    >
                      <span className="flex items-center gap-1.5 font-bold text-[#dc2626]">
                        <ArrowDownCircle className="h-4 w-4" /> ต่ำกว่า Min
                      </span>
                      <span className="font-extrabold text-slate-700">{watchCounts.low} รายการ</span>
                    </button>
                    <button
                      onClick={() => { setWatchStatus("near"); setActiveModal("watch"); }}
                      className="flex w-full items-center justify-between rounded-xl bg-white/90 px-3 py-2 text-sm border border-amber-100 transition hover:bg-white hover:shadow-sm"
                      title="คลิกเพื่อดูรายการ"
                    >
                      <span className="flex items-center gap-1.5 font-bold text-amber-600">
                        <AlertTriangle className="h-4 w-4" /> ใกล้ต่ำกว่า Min
                      </span>
                      <span className="font-extrabold text-slate-700">{watchCounts.near} รายการ</span>
                    </button>
                    <button
                      onClick={() => { setWatchStatus("over"); setActiveModal("watch"); }}
                      className="flex w-full items-center justify-between rounded-xl bg-white/90 px-3 py-2 text-sm border border-[#e4d9ff] transition hover:bg-white hover:shadow-sm"
                      title="คลิกเพื่อดูรายการ"
                    >
                      <span className="flex items-center gap-1.5 font-bold text-[#6d28d9]">
                        <ArrowUpCircle className="h-4 w-4" /> เกิน Max
                      </span>
                      <span className="font-extrabold text-slate-700">{watchCounts.over} รายการ</span>
                    </button>
                  </div>

                  {/* แถบสัดส่วนสถานะยาทั้งหมด */}
                  <div className={`mt-3 rounded-xl border bg-white/90 p-3 ${hasCritical ? "border-red-100" : "border-slate-100"}`}>
                    <p className="mb-2 text-xs font-bold text-slate-500">สัดส่วนสถานะยาทั้งหมด</p>
                    <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100">
                      {statusBreakdown.total > 0 && (
                        <>
                          <div className={STATUS.ok.dot} style={{ width: `${(statusBreakdown.counts.ok / statusBreakdown.total) * 100}%` }} />
                          <div className={STATUS.near.dot} style={{ width: `${(statusBreakdown.counts.near / statusBreakdown.total) * 100}%` }} />
                          <div className={STATUS.low.dot} style={{ width: `${(statusBreakdown.counts.low / statusBreakdown.total) * 100}%` }} />
                          <div className={STATUS.over.dot} style={{ width: `${(statusBreakdown.counts.over / statusBreakdown.total) * 100}%` }} />
                        </>
                      )}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-bold">
                      <span className={STATUS.ok.badgeText}>เพียงพอ {statusBreakdown.total ? Math.round((statusBreakdown.counts.ok / statusBreakdown.total) * 100) : 0}%</span>
                      <span className={STATUS.near.badgeText}>ใกล้หมด {statusBreakdown.total ? Math.round((statusBreakdown.counts.near / statusBreakdown.total) * 100) : 0}%</span>
                      <span className={STATUS.low.badgeText}>ต่ำกว่า Min {statusBreakdown.total ? Math.round((statusBreakdown.counts.low / statusBreakdown.total) * 100) : 0}%</span>
                      <span className={STATUS.over.badgeText}>เกิน Max {statusBreakdown.total ? Math.round((statusBreakdown.counts.over / statusBreakdown.total) * 100) : 0}%</span>
                    </div>
                  </div>

                  {/* รายการล่าสุดที่ต้องดูก่อน — พรีวิว 3 รายการวิกฤตสุด */}
                  {topWatchItems.length > 0 && (
                    <div className={`mt-3 rounded-xl border bg-white/90 p-3 ${hasCritical ? "border-red-100" : "border-slate-100"}`}>
                      <p className="mb-2 text-xs font-bold text-slate-500">ต้องดูก่อน (เร่งด่วนสุด)</p>
                      <div className="space-y-1">
                        {topWatchItems.map((w, idx) => {
                          const s = STATUS[w.status];
                          return (
                            <button
                              key={`${w.drugName}-${w.deptName}-${idx}`}
                              onClick={() => goToWarehouse({ drugName: w.drugName, departmentId: w.deptId })}
                              className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left transition hover:bg-slate-50"
                              title="คลิกเพื่อไปหน้าคลังยา"
                            >
                              <span className="min-w-0 truncate text-xs font-semibold text-slate-700">
                                {w.drugName} <span className="font-normal text-slate-400">— {w.deptName}</span>
                              </span>
                              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${s.badgeBg} ${s.badgeText}`}>{s.label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-4 space-y-2">
                  <div className={`rounded-xl py-2.5 text-center text-base font-black ${hasCritical ? "bg-red-600 text-white" : "border border-slate-200 bg-slate-100 text-slate-700"}`}>
                    รวม {watchCounts.low + watchCounts.near + watchCounts.over} รายการ
                  </div>
                  <button
                    onClick={() => { setWatchStatus("all"); setActiveModal("watch"); }}
                    className={`flex w-full items-center justify-center gap-1.5 rounded-xl border bg-white py-2 text-sm font-bold transition ${hasCritical ? "border-red-200 text-red-600 hover:bg-red-50" : "border-slate-200 text-slate-600 hover:bg-slate-50"}`}
                  >
                    <ListChecks className="h-4 w-4" /> ดูรายการทั้งหมด
                  </button>
                </div>
              </div>

              {/* คำแนะนำการแปลผล (คงเหลือ) — ย้ายมาอยู่แถวเดียวกับรายการที่ต้องติดตาม */}
              <details className="group av-card rounded-3xl p-4">
                <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-bold text-slate-600 [&::-webkit-details-marker]:hidden">
                  คำแนะนำการแปลผล (คงเหลือ)
                  <ChevronRight className="h-4 w-4 text-slate-400 transition-transform group-open:rotate-90" />
                </summary>
                <div className="mt-3 space-y-2.5 text-sm">
                  {Object.entries(STATUS).map(([key, s]) => {
                    const Icon = s.icon;
                    let desc = "";
                    if (key === "ok") desc = "คงเหลืออยู่ในช่วง Min - Max";
                    if (key === "near") desc = "คงเหลือ ≤ 20% เหนือ Min";
                    if (key === "low") desc = "คงเหลือต่ำกว่า Min";
                    if (key === "over") desc = "คงเหลือมากกว่า Max";
                    if (key === "none") desc = "ไม่มีสำรองในหน่วยงานนี้";
                    return (
                      <div key={key} className="flex items-start gap-2.5 font-['Kanit']">
                        <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${s.badgeText}`} />
                        <div>
                          <span className={`font-bold ${s.badgeText}`}>{s.label}</span>
                          <p className="text-xs text-slate-500 mt-0.5 leading-snug">{desc}</p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </details>

              <div className="rounded-3xl border border-blue-100 bg-[#eef6ff] p-4 shadow-sm">
                <p className="mb-1 flex items-center gap-1.5 text-sm font-bold text-[#20509e]">
                  <Lightbulb className="h-[18px] w-[18px]" /> ไม่พบยาในหน่วยงานของท่าน?
                </p>
                <p className="text-sm text-slate-600">โปรดติดต่อ ศูนย์ AVDC (Phar-OPD)</p>
                <p className="text-base font-bold text-slate-800 mt-1">โทร. 042-33440 , 042-334412-3 ต่อ 3101</p>
                <p className="text-base font-bold text-slate-800 mt-1">มือถือ 063-2026622</p>
              </div>

              </div>

            </div>
          </main>

        </div>

      </div>

      {/* ================= Modal: รายการ Antidote / Vital Drug ================= */}
      <DetailModal
        open={activeModal === "drugs"}
        onClose={() => setActiveModal(null)}
        title="รายการ Antidote / Vital Drug"
        subtitle={`ทั้งหมด ${totalDrugCount} รายการ`}
        icon={<MedicineBottleIcon className="h-8 w-8 shrink-0" />}
      >
        <div className="mb-3 relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="พิมพ์ชื่อยาเพื่อค้นหา..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-10 pr-3.5 text-sm outline-none transition focus:border-blue-500 focus:bg-white"
          />
        </div>
        <div className="space-y-1.5">
          {drugTotals
            .filter((d) => !query.trim() || d.name.toLowerCase().includes(query.trim().toLowerCase()))
            .map((d) => (
              <div key={d.name} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-sm hover:bg-slate-50">
                <span className="flex items-center gap-2 font-semibold text-slate-700">
                  <Syringe className="h-3.5 w-3.5 text-[#20509e]" /> {d.name}
                </span>
                <span className="flex items-center gap-2 shrink-0">
                  <span className="text-slate-400">{d.deptCount} หน่วยงาน</span>
                  <span className="font-black text-slate-800">{d.total.toLocaleString()} หน่วย</span>
                </span>
              </div>
            ))}
          {drugTotals.filter((d) => !query.trim() || d.name.toLowerCase().includes(query.trim().toLowerCase())).length === 0 && (
            <p className="py-6 text-center text-sm text-slate-400">ไม่พบรายการยาที่ตรงกับคำค้นหา</p>
          )}
        </div>
      </DetailModal>

      {/* ================= Modal: หน่วยงานที่มียา ================= */}
      <DetailModal
        open={activeModal === "depts"}
        onClose={() => setActiveModal(null)}
        title="หน่วยงานที่มียา Antidote / Vital Drug"
        subtitle={`ทั้งหมด ${departments.length} หน่วยงาน`}
        icon={<HospitalBuildingIcon className="h-8 w-8 shrink-0" />}
      >
        <div className="space-y-1.5">
          {deptTotals.map((dep) => (
            <div key={dep.id} className="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2 text-sm hover:bg-slate-50">
              <span className="flex items-center gap-2 font-semibold text-slate-700 min-w-0">
                <Building2 className="h-3.5 w-3.5 shrink-0 text-[#e2931a]" />
                <span className="truncate">{dep.name}</span>
                {dep.is_home && (
                  <span className="shrink-0 rounded-full bg-[#eaf1fb] px-2.5 py-1 text-sm font-bold text-[#20509e]">ศูนย์ AVDC</span>
                )}
              </span>
              <span className="flex items-center gap-2 shrink-0">
                <span className="text-slate-400">{dep.itemCount} รายการ</span>
                <span className="font-black text-slate-800">{dep.total.toLocaleString()} หน่วย</span>
              </span>
            </div>
          ))}
          {deptTotals.length === 0 && <p className="py-6 text-center text-sm text-slate-400">ไม่พบข้อมูลหน่วยงาน</p>}
        </div>
      </DetailModal>

      {/* ================= Modal: จำนวนยาคงเหลือรวม ================= */}
      <DetailModal
        open={activeModal === "qty"}
        onClose={() => setActiveModal(null)}
        title="จำนวนยาคงเหลือรวม แยกตามหน่วยงาน"
        subtitle={`รวมทั้งหมด ${totalQuantity.toLocaleString()} หน่วย`}
        icon={<MedicineBoxIcon className="h-8 w-8 shrink-0" />}
      >
        <div className="space-y-2">
          {deptTotals.map((dep) => {
            const pct = totalQuantity > 0 ? Math.round((dep.total / totalQuantity) * 100) : 0;
            return (
              <div key={dep.id} className="rounded-xl border border-slate-100 px-3 py-2.5 text-sm">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="flex items-center gap-1.5 font-semibold text-slate-700 min-w-0 truncate">
                    <ListChecks className="h-3.5 w-3.5 shrink-0 text-[#5e3edc]" /> {dep.name}
                  </span>
                  <span className="font-black text-slate-800 shrink-0">{dep.total.toLocaleString()} หน่วย ({pct}%)</span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-[#7c5cf0]" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
          {deptTotals.length === 0 && <p className="py-6 text-center text-sm text-slate-400">ไม่พบข้อมูลคงเหลือ</p>}
        </div>
      </DetailModal>

      {/* ================= Modal: ยาใกล้หมดอายุ ================= */}
      <DetailModal
        open={activeModal === "expiring"}
        onClose={() => setActiveModal(null)}
        title="ยาใกล้หมดอายุ (ภายใน 90 วัน)"
        subtitle={`ทั้งหมด ${expiringLots.length} ล็อต`}
        icon={<ExpiringSoonIcon className="h-8 w-8 shrink-0" />}
      >
        <div className="space-y-1.5">
          {expiringLots.map((lot, idx) => {
            return (
              <button
                key={`${lot.drugName}-${lot.lot}-${idx}`}
                onClick={() => {
                  const drugRow = drugRows.find((d) => d.name === lot.drugName);
                  const cell = drugRow?.byDept[lot.departmentName];
                  const dept = departments.find((dep) => dep.name === lot.departmentName);
                  setActiveModal(null);
                  setCellDetail({ drugName: lot.drugName, deptName: lot.departmentName, deptId: dept?.id, cell });
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2 text-left text-sm hover:bg-slate-50"
                title="คลิกเพื่อดูรายละเอียด"
              >
                <span className="flex min-w-0 items-center gap-2 font-semibold text-slate-700">
                  <Syringe className="h-3.5 w-3.5 shrink-0 text-[#dc6b4f]" />
                  <span className="min-w-0">
                    <span className="block truncate">{lot.drugName} <span className="font-normal text-slate-400">(Lot {lot.lot})</span></span>
                    <span className="block text-sm font-normal text-slate-400">{lot.departmentName} • คงเหลือ {lot.quantity.toLocaleString()}</span>
                  </span>
                </span>
                <span className="flex shrink-0 flex-col items-end gap-0.5">
                  <span className="text-slate-500">{formatThaiDateTime(lot.expDate).split("\n")[0]}</span>
                  <span className="rounded-full bg-orange-50 px-2.5 py-1 text-sm font-bold text-[#dc6b4f]">
                    เหลือ {lot.daysLeft} วัน
                  </span>
                </span>
              </button>
            );
          })}
          {expiringLots.length === 0 && <p className="py-6 text-center text-sm text-slate-400">ไม่มียาใกล้หมดอายุภายใน 90 วัน</p>}
        </div>
        {expiringLots.length > 0 && (
          <button
            onClick={() => {
              setActiveModal(null);
              goToWarehouse();
            }}
            className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#dc6b4f] py-2.5 text-sm font-bold text-white hover:bg-[#c65a3f]"
          >
            <ExternalLink className="h-3.5 w-3.5" /> ไปหน้าคลังยาเพื่อจัดการ
          </button>
        )}
      </DetailModal>

      {/* ================= Modal: รายการที่ต้องติดตาม (ต่ำกว่า Min / ใกล้ต่ำกว่า Min / เกิน Max) ================= */}
      <DetailModal
        open={activeModal === "watch"}
        onClose={() => setActiveModal(null)}
        title={
          watchStatus === "all"
            ? "รายการที่ต้องติดตามทั้งหมด"
            : watchStatus === "low"
            ? "รายการต่ำกว่า Min"
            : watchStatus === "near"
            ? "รายการใกล้ต่ำกว่า Min"
            : "รายการเกิน Max"
        }
        subtitle={`ทั้งหมด ${watchStatus === "all" ? watchlist.length : watchCounts[watchStatus] ?? 0} รายการ`}
        icon={
          watchStatus === "all" ? (
            <ListChecks className="h-8 w-8 shrink-0 text-red-600" />
          ) : watchStatus === "over" ? (
            <ArrowUpCircle className="h-8 w-8 shrink-0 text-[#6d28d9]" />
          ) : watchStatus === "near" ? (
            <AlertTriangle className="h-8 w-8 shrink-0 text-amber-500" />
          ) : (
            <ArrowDownCircle className="h-8 w-8 shrink-0 text-[#dc2626]" />
          )
        }
      >
        <div className="space-y-2.5">
          {watchlist
            .filter((w) => (watchStatus === "all" ? true : w.status === watchStatus))
            .map((w, idx) => {
              const s = STATUS[w.status];
              return (
                <div key={`${w.drugName}-${w.deptName}-${idx}`} className="rounded-xl border border-slate-100 p-3 text-sm">
                  <div className="flex items-center gap-2 font-semibold text-slate-700">
                    <Syringe className="h-3.5 w-3.5 shrink-0 text-[#20509e]" />
                    <span className="min-w-0">
                      <span className="block truncate">{w.drugName}</span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f1fd] px-2 py-0.5 text-xs font-bold text-[#007bff] mt-0.5">
                        <Building2 className="h-3 w-3" /> {w.deptName}
                      </span>
                    </span>
                  </div>

                  <div className={`mt-2 flex items-center justify-between rounded-xl px-3 py-2 ${s.badgeBg}`}>
                    <div className="flex flex-col gap-1">
                      <span className={`text-sm font-semibold ${s.badgeText}`}>Min {w.min ?? "-"} / Max {w.max ?? "-"}</span>
                      <StatusBadge status={w.status} />
                    </div>
                    <span className={`text-lg font-black ${s.badgeText}`}>{w.quantity ?? 0} หน่วย</span>
                  </div>

                  {w.lots.length > 0 && (
                    <div className="mt-2 space-y-1.5">
                      {w.lots.map((lot, li) => {
                        const expired = lot.expDate && new Date(lot.expDate).getTime() < Date.now();
                        return (
                          <div key={`${lot.lot}-${li}`} className="flex items-center justify-between gap-2 text-sm">
                            <span className="truncate font-semibold text-slate-600">Lot {lot.lot || "-"}</span>
                            <span className="shrink-0 flex items-center gap-2">
                              <span className="text-slate-400">หมดอายุ {lot.expDate ? formatThaiDateTime(lot.expDate).split("\n")[0] : "-"}</span>
                              <span className={`rounded-full px-2.5 py-1 text-sm font-bold ${expired ? "bg-red-100 text-red-600" : "bg-[#eaf7ef] text-[#16a34a]"}`}>
                                {lot.quantity?.toLocaleString?.() ?? lot.quantity} หน่วย
                              </span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <button
                    onClick={() => {
                      setActiveModal(null);
                      goToWarehouse({ drugName: w.drugName, departmentId: w.deptId });
                    }}
                    className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#007bff] py-2 text-sm font-bold text-white hover:bg-[#0062cc]"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> ไปหน้าคลังยาเพื่อจัดการ
                  </button>
                </div>
              );
            })}
          {(watchStatus === "all" ? watchlist.length : watchCounts[watchStatus]) === 0 && (
            <p className="py-6 text-center text-sm text-slate-400">ไม่มีรายการในกลุ่มนี้</p>
          )}
        </div>
      </DetailModal>

      {/* ================= Modal: รายละเอียดยอดคงเหลือ (คลิกจากตารางหลัก แทนการเปลี่ยนหน้าไปคลังยา) ================= */}
      <DetailModal
        open={!!cellDetail}
        onClose={() => setCellDetail(null)}
        title={cellDetail?.drugName}
        subtitle={
          cellDetail?.deptName ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#e8f1fd] px-2 py-0.5 text-xs font-bold text-[#007bff]">
              <Building2 className="h-3 w-3" /> {cellDetail.deptName}
            </span>
          ) : null
        }
        icon={<Syringe className="h-8 w-8 shrink-0 text-[#20509e]" />}
      >
        {cellDetail && (() => {
          const { cell, drugName, deptName, deptId } = cellDetail;
          const lots = lotsByDrugDept[`${drugName}||${deptName}`] || [];
          const status = statusOf(cell);
          const s = STATUS[status];
          return (
            <div className="space-y-3">
              <div className={`flex items-center justify-between rounded-xl px-3 py-2.5 ${s.badgeBg}`}>
                <div className="flex flex-col gap-1">
                  <span className={`text-sm font-semibold ${s.badgeText}`}>Min {cell?.min ?? "-"} / Max {cell?.max ?? "-"}</span>
                  <StatusBadge status={status} />
                </div>
                <span className={`text-lg font-black ${s.badgeText}`}>{cell?.quantity ?? 0} หน่วย</span>
              </div>
              <div className="space-y-1.5">
                {lots.length > 1 && (
                  <p className="px-1 text-sm font-semibold text-slate-400">ทั้งหมด {lots.length} lot (เรียงตามวันหมดอายุใกล้สุดก่อน)</p>
                )}
                {lots.map((lot, idx) => {
                  const expired = lot.expDate && new Date(lot.expDate).getTime() < Date.now();
                  return (
                    <div key={`${lot.lot}-${idx}`} className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2 text-sm">
                      <span className="truncate font-semibold text-slate-700">Lot {lot.lot || "-"}</span>
                      <span className="flex shrink-0 items-center gap-2">
                        <span className="text-slate-400">หมดอายุ {lot.expDate ? formatThaiDateTime(lot.expDate).split("\n")[0] : "-"}</span>
                        <span className={`rounded-full px-2.5 py-1 text-sm font-bold ${expired ? "bg-red-100 text-red-600" : "bg-[#eaf7ef] text-[#16a34a]"}`}>
                          {lot.quantity?.toLocaleString?.() ?? lot.quantity} หน่วย
                        </span>
                      </span>
                    </div>
                  );
                })}
                {lots.length === 0 && <p className="py-4 text-center text-sm text-slate-400">ไม่มีข้อมูล lot แยกย่อยสำหรับรายการนี้</p>}
              </div>
              <button
                onClick={() => {
                  setCellDetail(null);
                  goToWarehouse({ drugName, departmentId: deptId });
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl bg-[#007bff] py-2.5 text-sm font-bold text-white hover:bg-[#0062cc]"
              >
                <ExternalLink className="h-3.5 w-3.5" /> ไปหน้าคลังยาเพื่อจัดการ
              </button>
            </div>
          );
        })()}
      </DetailModal>

      <footer className="w-full mt-8 py-6 border-t border-slate-200">
        <div className="mx-auto max-w-[1460px] px-4 flex flex-col items-center justify-center gap-3 text-center">

          {/* บรรทัดบน: กลุ่มงานและระบบ */}
          <div className="flex items-center gap-2">
            <div className="p-1 rounded-md bg-white shadow-xs border border-slate-200 text-blue-600">
              <Pill className="h-4 w-4" />
            </div>
            <span className="font-bold text-slate-700 text-sm">
              กลุ่มงานเภสัชกรรม รพ.กุมภวาปี
            </span>
          </div>

          {/* บรรทัดล่าง: เครดิตผู้พัฒนา และสถานะฐานข้อมูล */}
          <div className="flex items-center justify-center gap-3 text-sm text-slate-400 flex-wrap">
            <span>© 2026 ระบบบันทึกจ่ายยา Antidote</span>
            <span className="h-3.5 w-px bg-slate-300"></span>
            <span className="text-slate-500 font-semibold">พัฒนาโดย สายัญ ธุนันทา</span>
          </div>

        </div>
      </footer>

    </div>
  );
}

// =========================================================================
// ไอคอนส่วนประกอบการ์ดสถิติ (SVG)
// =========================================================================
function MedicineBottleIcon({ className = "h-11 w-11 text-[#16a34a]" }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="22" y="6" width="20" height="6" rx="2" fill="#16a34a" />
      <rect x="14" y="16" width="36" height="42" rx="6" fill="#eaf7ef" stroke="#16a34a" strokeWidth="4" />
      <line x1="20" y1="28" x2="34" y2="28" stroke="#16a34a" strokeWidth="4" strokeLinecap="round" />
      <line x1="20" y1="38" x2="30" y2="38" stroke="#16a34a" strokeWidth="4" strokeLinecap="round" />
      <line x1="20" y1="48" x2="26" y2="48" stroke="#16a34a" strokeWidth="4" strokeLinecap="round" />
      <circle cx="44" cy="46" r="10" fill="#16a34a" />
      <path d="M39 46 L42.5 49.5 L49 42.5" stroke="white" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function HospitalBuildingIcon({ className = "h-11 w-11 text-[#e2931a]" }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <rect x="18" y="8" width="28" height="48" rx="4" fill="#fef6df" stroke="#e2931a" strokeWidth="4" />
      <rect x="24" y="16" width="6" height="6" rx="1" fill="#e2931a" />
      <rect x="34" y="16" width="6" height="6" rx="1" fill="#e2931a" />
      <rect x="24" y="28" width="6" height="6" rx="1" fill="#e2931a" />
      <rect x="34" y="28" width="6" height="6" rx="1" fill="#e2931a" />
      <rect x="24" y="40" width="6" height="6" rx="1" fill="#e2931a" />
      <rect x="34" y="40" width="6" height="6" rx="1" fill="#e2931a" />
    </svg>
  );
}

function MedicineBoxIcon({ className = "h-11 w-11 text-[#7c5cf0]" }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M32 6 L56 18 V46 L32 58 L8 46 V18 Z" fill="#f1eefc" stroke="#5e3edc" strokeWidth="4" strokeLinejoin="round" />
      <path d="M8 18 L32 30 L56 18" stroke="#5e3edc" strokeWidth="4" strokeLinejoin="round" />
      <path d="M32 30 V58" stroke="#5e3edc" strokeWidth="4" />
      <rect x="24" y="34" width="16" height="12" rx="2" fill="#5e3edc" transform="skewY(-10)" />
    </svg>
  );
}

function ExpiringSoonIcon({ className = "h-11 w-11 text-[#dc6b4f]" }) {
  return (
    <svg className={className} viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="32" cy="34" r="22" fill="#fff1ee" stroke="#dc6b4f" strokeWidth="4" />
      <path d="M32 22 V34 L40 40" stroke="#dc6b4f" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="26" y="4" width="12" height="6" rx="2" fill="#dc6b4f" />
    </svg>
  );
}