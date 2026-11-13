import React, { useEffect, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  FileText,
  Download,
  Printer,
  Building2,
  AlertTriangle,
  Clock,
  SlidersHorizontal,
  Loader2,
  Wallet,
  CalendarRange,
  Layers,
  Pill,
  ListOrdered,
  ArrowLeftRight,
  Search,
  X,
} from "lucide-react";
import { useAvdcData } from "./useAvdcData";
import { supabase } from "./supabaseClient";
import avdcLogo from "./assets/avdc-logo.png";

const NAVY = "#0d2a63";

const STATUS_LABEL = {
  low: "ต่ำกว่า Min",
  near: "ใกล้ต่ำกว่า Min",
  over: "เกินกว่า Max",
  ok: "เพียงพอ",
  none: "ไม่มีคงเหลือ",
};

function statusOf(cell) {
  if (!cell) return "none";
  const { quantity, min, max } = cell;
  if (!quantity || quantity <= 0) return "none";
  if (min == null) return "ok";
  if (quantity < min) return "low";
  if (min > 0 && quantity <= min * 1.2) return "near";
  if (max != null && quantity > max) return "over";
  return "ok";
}

function thaiDateShort(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  const buddhistYear = d.getFullYear() + 543;
  const months = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  return `${d.getDate()} ${months[d.getMonth()]} ${buddhistYear}`;
}

function nowThaiDateTime() {
  const d = new Date();
  const buddhistYear = d.getFullYear() + 543;
  const months = [
    "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
    "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
  ];
  const time = d.toLocaleTimeString("th-TH", { hour: "2-digit", minute: "2-digit" });
  return `${d.getDate()} ${months[d.getMonth()]} ${buddhistYear} เวลา ${time} น.`;
}

// คำนวณช่วงวันที่ (from/to) จากปุ่มลัดที่เลือก — ใช้ร่วมกับรายงานที่อิง stock_movements (มีวันที่จริง)
// "custom" คืนค่า null ถ้ายังกรอกวันที่ไม่ครบ เพื่อไม่ให้ query ยิงออกไปแบบเดาช่วงเอง
function getDateRange(preset, customFrom, customTo) {
  const now = new Date();
  let from, to;
  if (preset === "month") {
    from = new Date(now.getFullYear(), now.getMonth(), 1);
    to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
  } else if (preset === "quarter") {
    const q = Math.floor(now.getMonth() / 3);
    from = new Date(now.getFullYear(), q * 3, 1);
    to = new Date(now.getFullYear(), q * 3 + 3, 0, 23, 59, 59, 999);
  } else if (preset === "year") {
    from = new Date(now.getFullYear(), 0, 1);
    to = new Date(now.getFullYear(), 11, 31, 23, 59, 59, 999);
  } else {
    from = customFrom ? new Date(`${customFrom}T00:00:00`) : null;
    to = customTo ? new Date(`${customTo}T23:59:59.999`) : null;
  }
  return { from, to };
}

// ข้อความผู้ป่วยสำหรับแสดงในรายงาน: "คำนำหน้า+ชื่อ (HN)"
function patientLabel(r) {
  const name = [r.patient_prefix, r.patient_name].filter(Boolean).join("") || "-";
  return r.patient_hn ? `${name} (${r.patient_hn})` : name;
}

const REPORT_TYPES = [
  { key: "stock", label: "คงคลังตามหน่วยงาน", desc: "ยอดคงเหลือของยาแต่ละตัว แยกตามหน่วยงาน", icon: Building2 },
  { key: "watch", label: "ยาที่ต้องติดตาม (Min/Max)", desc: "รายการต่ำกว่า Min / ใกล้ต่ำกว่า Min / เกิน Max", icon: AlertTriangle },
  { key: "expiring", label: "ยาใกล้หมดอายุ", desc: "ยาที่เหลืออายุไม่เกิน 90 วัน", icon: Clock },
  { key: "dispense_by_dept", label: "มูลค่าจ่ายยาแยกหน่วยงาน", desc: "สรุปจำนวนและมูลค่ายาที่จ่ายไป แยกตามหน่วยงาน ตามช่วงวันที่", icon: Wallet },
  { key: "dispense_by_dept_detail", label: "จ่ายยารายหน่วยงาน (รายการ)", desc: "แต่ละหน่วยงานจ่ายยาอะไรไปบ้าง พร้อมจำนวนและมูลค่าต่อรายการ", icon: Layers },
  { key: "dispense_by_drug", label: "จ่ายยาตามรายชื่อยา", desc: "ยาตัวไหนถูกจ่ายไปมาก/มูลค่าสูงสุด มองภาพรวมทุกหน่วยงาน", icon: Pill },
  { key: "dispense_detail", label: "รายละเอียดรายธุรกรรม", desc: "ประวัติการจ่ายยาทุกรายการ เรียงตามวันที่ ไว้ตรวจสอบย้อนหลัง", icon: ListOrdered },
  { key: "replenish_report", label: "การเติมยาให้หน่วยงาน", desc: "คลังยา / ศูนย์ AVDC / Phar-IPD เติมยาให้หน่วยงานไหนบ้าง ตามช่วงวันที่", icon: ArrowLeftRight },
];

// รายงานกลุ่มนี้ดึงจาก stock_movements (มีวันที่จ่ายจริง) ต่างจาก 3 รายงานแรกที่ดึงจากยอดคงคลังปัจจุบัน
const DATE_FILTERED_REPORTS = ["dispense_by_dept", "dispense_by_dept_detail", "dispense_by_drug", "dispense_detail", "replenish_report"];

export default function ReportsPage() {
  const { loading, departments, drugRows, expiringLots, lotsByDrugDept } = useAvdcData();
  const [reportType, setReportType] = useState("stock");
  const [filterDept, setFilterDept] = useState("all");
  const [preparedBy, setPreparedBy] = useState("");
  // ค้นหาในรายงานจ่ายยา: ชื่อยา และ ชื่อคนไข้/HN (กรองจากข้อมูลที่ดึงมาตามช่วงวันที่แล้ว)
  const [drugSearch, setDrugSearch] = useState("");
  const [patientSearch, setPatientSearch] = useState("");
  const drugTerm = drugSearch.trim().toLowerCase(); // คำค้นชื่อยา (ใช้กับทุกรายงาน)
  // รายงาน "จ่ายยาตามรายชื่อยา": แสดงรายชื่อผู้ป่วยและวันที่จ่ายใต้ยาแต่ละตัว (ปิดได้ถ้าต้องการดูแค่ยอดรวม)
  const [showByDrugDetail, setShowByDrugDetail] = useState(true);

  // ---------- ตัวกรองช่วงวันที่ (ใช้เฉพาะรายงานที่อิง stock_movements) ----------
  const [datePreset, setDatePreset] = useState("month"); // month | quarter | year | custom
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const isDateFilteredReport = DATE_FILTERED_REPORTS.includes(reportType);
  const { from: dateFrom, to: dateTo } = useMemo(
    () => getDateRange(datePreset, customFrom, customTo),
    [datePreset, customFrom, customTo]
  );

  // รายงานที่อิงข้อมูล "จ่ายยา" (reason='dispense') — แยกจากรายงาน "เติมยา" ที่ใช้ reason อื่น
  const DISPENSE_REPORTS = ["dispense_by_dept", "dispense_by_dept_detail", "dispense_by_drug", "dispense_detail"];
  const isDispenseReport = DISPENSE_REPORTS.includes(reportType);
  const isReplenishReport = reportType === "replenish_report";

  // ---------- ดึงข้อมูลการจ่ายยาดิบจาก stock_movements ตามช่วงวันที่ที่เลือก ----------
  const [dispenseRaw, setDispenseRaw] = useState([]);
  const [dispenseLoading, setDispenseLoading] = useState(false);
  const [dispenseError, setDispenseError] = useState(null);

  useEffect(() => {
    if (!isDispenseReport) return;
    // โหมด "กำหนดเอง" แต่ยังกรอกวันที่ไม่ครบ — รอผู้ใช้กรอกให้ครบก่อน ไม่ยิง query แบบเดาช่วง
    if (!dateFrom || !dateTo) {
      setDispenseRaw([]);
      return;
    }

    let cancelled = false;
    setDispenseLoading(true);
    setDispenseError(null);

    supabase
      .from("stock_movements")
      .select(
        "id, change_qty, unit_price, created_at, department_id, drug_id, lot, staff_name, patient_prefix, patient_name, patient_hn, departments(name), drugs(name, strength, form)"
      )
      .eq("reason", "dispense")
      .gte("created_at", dateFrom.toISOString())
      .lte("created_at", dateTo.toISOString())
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setDispenseError(error);
          setDispenseRaw([]);
        } else {
          setDispenseRaw(data || []);
        }
        setDispenseLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isDispenseReport, dateFrom, dateTo]);

  // กรองข้อมูลจ่ายยาตามคำค้นหา (ไม่สนตัวพิมพ์เล็ก/ใหญ่) แล้วให้ทุกรายงานจ่ายยาใช้ข้อมูลชุดนี้ร่วมกัน
  // - ชื่อยา: ค้นจากชื่อยา
  // - ชื่อคนไข้/HN: ค้นจาก "คำนำหน้า+ชื่อ", "ชื่อ" และ HN
  const dispenseFiltered = useMemo(() => {
    const patientTerm = patientSearch.trim().toLowerCase();
    if (!drugTerm && !patientTerm) return dispenseRaw;
    return dispenseRaw.filter((r) => {
      if (drugTerm && !(r.drugs?.name || "").toLowerCase().includes(drugTerm)) return false;
      if (patientTerm) {
        const haystack = `${r.patient_prefix || ""}${r.patient_name || ""} ${r.patient_name || ""} ${r.patient_hn || ""}`.toLowerCase();
        if (!haystack.includes(patientTerm)) return false;
      }
      return true;
    });
  }, [dispenseRaw, drugTerm, patientSearch]);

  // ---------- ดึงข้อมูล "เติมยา/โอนยา" ดิบจาก stock_movements (รองรับทั้งชื่อ reason เก่า transfer_* และใหม่ replenish_*) ----------
  const [replenishRaw, setReplenishRaw] = useState([]);
  const [replenishLoading, setReplenishLoading] = useState(false);
  const [replenishError, setReplenishError] = useState(null);

  useEffect(() => {
    if (!isReplenishReport) return;
    if (!dateFrom || !dateTo) {
      setReplenishRaw([]);
      return;
    }

    let cancelled = false;
    setReplenishLoading(true);
    setReplenishError(null);

    supabase
      .from("stock_movements")
      .select(
        "id, transfer_group_id, reason, change_qty, unit_price, created_at, department_id, drug_id, lot, staff_name, departments(name), drugs(name, strength, form)"
      )
      .in("reason", ["replenish_out", "replenish_in", "transfer_out", "transfer_in"])
      .gte("created_at", dateFrom.toISOString())
      .lte("created_at", dateTo.toISOString())
      .then(({ data, error }) => {
        if (cancelled) return;
        if (error) {
          setReplenishError(error);
          setReplenishRaw([]);
        } else {
          setReplenishRaw(data || []);
        }
        setReplenishLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isReplenishReport, dateFrom, dateTo]);

  // สลับมุมมองรายงาน "เติมยาให้หน่วยงาน": จัดกลุ่มตามปลายทาง (ใครได้รับ) หรือต้นทาง (ใครส่งไปให้ใคร)
  const [replenishGroupBy, setReplenishGroupBy] = useState("dest"); // dest | source

  // จับคู่แถว "ออกจากต้นทาง" กับ "เข้าปลายทาง" ด้วย transfer_group_id ให้เหลือ 1 รายการต่อการเติมยา 1 ครั้ง
  // ธุรกรรมยุคเก่า (reason = transfer_in/transfer_out) ไม่มี transfer_group_id บันทึกไว้ — ใช้วิธีจับคู่สำรอง
  // ด้วย (เวลาบันทึกตรงกันเป๊ะ + ยาตัวเดียวกัน + ล็อตเดียวกัน + จำนวนเท่ากัน) แทน เพราะระบบเดิมบันทึกทั้งสองฝั่งพร้อมกัน
  const replenishPairs = useMemo(() => {
    if (reportType !== "replenish_report") return [];
    const byGroup = {};
    replenishRaw.forEach((r) => {
      const key = r.transfer_group_id || `${r.created_at}|${r.drug_id}|${r.lot}|${Math.abs(r.change_qty)}`;
      if (!byGroup[key]) byGroup[key] = {};
      if (r.reason.endsWith("_out")) byGroup[key].out = r;
      else byGroup[key].in = r;
    });
    const SOURCE_DEPTS = ["คลังยา", "ศูนย์ AVDC (Phar-OPD)", "Phar-IPD"];
    return Object.values(byGroup)
      .filter((pair) => pair.out && pair.in)
      .filter((pair) => SOURCE_DEPTS.includes(pair.out.departments?.name))
      .map((pair) => {
        const qty = Math.abs(pair.out.change_qty || 0);
        const lineValue = pair.out.unit_price != null ? qty * pair.out.unit_price : null;
        return {
          sourceDept: pair.out.departments?.name || "-",
          destDept: pair.in.departments?.name || "-",
          drugName: pair.out.drugs?.name || "-",
          strength: pair.out.drugs?.strength || "-",
          form: pair.out.drugs?.form || "-",
          lot: pair.out.lot || "-",
          date: thaiDateShort(pair.out.created_at),
          qty,
          unitPrice: pair.out.unit_price != null ? pair.out.unit_price.toLocaleString("th-TH", { minimumFractionDigits: 2 }) : "-",
          lineValue: lineValue != null ? lineValue.toLocaleString("th-TH", { minimumFractionDigits: 2 }) : "-",
          staffName: pair.out.staff_name || "-",
          _lineValueRaw: lineValue,
          _sortDate: pair.out.created_at,
        };
      });
  }, [replenishRaw, reportType]);

  // จัดกลุ่มตามหน่วยงาน (ปลายทางหรือต้นทาง แล้วแต่ replenishGroupBy) — ตอบคำถาม "เติมให้ใครบ้าง" หรือ "ต้นทางไหนส่งไปให้ใคร"
  const replenishByDeptGroups = useMemo(() => {
    if (reportType !== "replenish_report") return [];
    const groups = {};
    replenishPairs.forEach((r) => {
      const groupKey = replenishGroupBy === "source" ? r.sourceDept : r.destDept;
      const otherDept = replenishGroupBy === "source" ? r.destDept : r.sourceDept;
      if (filterDept !== "all" && groupKey !== filterDept) return;
      if (drugTerm && !(r.drugName || "").toLowerCase().includes(drugTerm)) return;
      if (!groups[groupKey]) {
        groups[groupKey] = { deptName: groupKey, items: [], subtotalQty: 0, subtotalValue: 0, missingPriceCount: 0 };
      }
      groups[groupKey].items.push({ ...r, otherDept });
      groups[groupKey].subtotalQty += r.qty;
      if (r._lineValueRaw != null) groups[groupKey].subtotalValue += r._lineValueRaw;
      else groups[groupKey].missingPriceCount += 1;
    });
    return Object.values(groups)
      .map((g) => ({
        ...g,
        items: g.items.sort((a, b) => new Date(b._sortDate) - new Date(a._sortDate)),
        subtotalValueText: g.subtotalValue.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      }))
      .sort((a, b) => b.subtotalValue - a.subtotalValue);
  }, [replenishPairs, reportType, filterDept, replenishGroupBy, drugTerm]);

  // คอลัมน์รายการยา ใช้แสดงในตารางย่อยของแต่ละหน่วยงาน (รายงาน "เติมยาให้หน่วยงาน")
  // label คอลัมน์ "otherDept" เปลี่ยนความหมายตามมุมมองที่เลือก: กลุ่มตามปลายทาง -> โชว์ต้นทาง / กลุ่มตามต้นทาง -> โชว์ปลายทาง
  const replenishItemColumns = [
    { key: "otherDept", label: replenishGroupBy === "source" ? "ส่งไปให้" : "เติมจาก", width: "16%" },
    { key: "drugName", label: "ชื่อยา", width: "22%" },
    { key: "strength", label: "ความแรง", width: "9%" },
    { key: "lot", label: "Lot", width: "12%" },
    { key: "date", label: "วันที่เติม", width: "12%" },
    { key: "qty", label: "จำนวน", align: "right", width: "8%" },
    { key: "unitPrice", label: "ราคา/หน่วย", align: "right", width: "11%" },
    { key: "lineValue", label: "มูลค่า (บาท)", align: "right", width: "10%" },
  ];

  // ---------- รายงาน 4: มูลค่าจ่ายยาแยกหน่วยงาน ----------
  const dispenseByDeptRows = useMemo(() => {
    if (reportType !== "dispense_by_dept") return [];
    const map = {};
    dispenseFiltered.forEach((r) => {
      const deptName = r.departments?.name || "ไม่ระบุหน่วยงาน";
      if (filterDept !== "all" && deptName !== filterDept) return;
      if (!map[deptName]) {
        map[deptName] = { deptName, txCount: 0, totalQty: 0, totalValue: 0, missingPriceCount: 0 };
      }
      const qty = Math.abs(r.change_qty || 0);
      map[deptName].txCount += 1;
      map[deptName].totalQty += qty;
      if (r.unit_price != null) {
        map[deptName].totalValue += qty * r.unit_price;
      } else {
        map[deptName].missingPriceCount += 1;
      }
    });
    const rows = Object.values(map).sort((a, b) => b.totalValue - a.totalValue);
    const grandValue = rows.reduce((sum, r) => sum + r.totalValue, 0);
    return rows.map((r) => ({
      deptName: r.deptName,
      txCount: r.txCount,
      totalQty: r.totalQty,
      totalValue: r.totalValue.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      percentOfTotal: grandValue > 0 ? `${((r.totalValue / grandValue) * 100).toFixed(1)}%` : "-",
      missingPriceCount: r.missingPriceCount > 0 ? r.missingPriceCount : "-",
    }));
  }, [dispenseFiltered, reportType, filterDept]);

  // ---------- รายงาน 5: จ่ายยารายหน่วยงาน (รายการ) — กลุ่มตามหน่วยงาน แต่ละกลุ่มมีรายการยาที่จ่าย ----------
  const dispenseDetailGroups = useMemo(() => {
    if (reportType !== "dispense_by_dept_detail") return [];
    const groups = {};
    dispenseFiltered.forEach((r) => {
      const deptName = r.departments?.name || "ไม่ระบุหน่วยงาน";
      if (filterDept !== "all" && deptName !== filterDept) return;
      if (!groups[deptName]) {
        groups[deptName] = { deptName, items: [], subtotalQty: 0, subtotalValue: 0, missingPriceCount: 0 };
      }
      const qty = Math.abs(r.change_qty || 0);
      const lineValue = r.unit_price != null ? qty * r.unit_price : null;
      groups[deptName].items.push({
        drugName: r.drugs?.name || "-",
        strength: r.drugs?.strength || "-",
        form: r.drugs?.form || "-",
        date: thaiDateShort(r.created_at),
        patient: patientLabel(r),
        qty,
        unitPrice: r.unit_price != null ? r.unit_price.toLocaleString("th-TH", { minimumFractionDigits: 2 }) : "-",
        lineValue: lineValue != null ? lineValue.toLocaleString("th-TH", { minimumFractionDigits: 2 }) : "-",
        _sortDate: r.created_at,
      });
      groups[deptName].subtotalQty += qty;
      if (lineValue != null) groups[deptName].subtotalValue += lineValue;
      else groups[deptName].missingPriceCount += 1;
    });
    return Object.values(groups)
      .map((g) => ({
        ...g,
        items: g.items.sort((a, b) => new Date(b._sortDate) - new Date(a._sortDate)),
        subtotalValueText: g.subtotalValue.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      }))
      .sort((a, b) => b.subtotalValue - a.subtotalValue);
  }, [dispenseFiltered, reportType, filterDept]);

  // คอลัมน์รายการยา ใช้แสดงในตารางย่อยของแต่ละหน่วยงาน (รายงาน "จ่ายยารายหน่วยงาน (รายการ)")
  // เมื่อค้นหาด้วยชื่อคนไข้/HN หรือชื่อยา จะเพิ่มคอลัมน์ "ผู้ป่วย (HN)" ให้เห็นว่าแต่ละรายการจ่ายให้ใคร
  // (ลำดับสำคัญ: 3 คอลัมน์ท้ายสุดต้องเป็น จำนวน/ราคา/มูลค่า เสมอ เพราะแถวสรุปรวมและ Excel อิงตำแหน่งนี้)
  const showPatientColumn = patientSearch.trim() !== "" || drugTerm !== "";
  const detailItemColumns = showPatientColumn
    ? [
        { key: "drugName", label: "ชื่อยา", width: "20%" },
        { key: "strength", label: "ความแรง", width: "8%" },
        { key: "form", label: "รูปแบบยา", width: "8%" },
        { key: "date", label: "วันที่จ่าย", width: "13%" },
        { key: "patient", label: "ผู้ป่วย (HN)", width: "19%" },
        { key: "qty", label: "จำนวน", align: "right", width: "8%" },
        { key: "unitPrice", label: "ราคา/หน่วย (บาท)", align: "right", width: "12%" },
        { key: "lineValue", label: "มูลค่า (บาท)", align: "right", width: "12%" },
      ]
    : [
        { key: "drugName", label: "ชื่อยา", width: "26%" },
        { key: "strength", label: "ความแรง", width: "10%" },
        { key: "form", label: "รูปแบบยา", width: "10%" },
        { key: "date", label: "วันที่จ่าย", width: "15%" },
        { key: "qty", label: "จำนวน", align: "right", width: "9%" },
        { key: "unitPrice", label: "ราคา/หน่วย (บาท)", align: "right", width: "15%" },
        { key: "lineValue", label: "มูลค่า (บาท)", align: "right", width: "15%" },
      ];

  // ---------- รายงาน 6: จ่ายยาตามรายชื่อยา (มองภาพรวมทุกหน่วยงาน) ----------
  const dispenseByDrugRows = useMemo(() => {
    if (reportType !== "dispense_by_drug") return [];
    const map = {};
    dispenseFiltered.forEach((r) => {
      const deptName = r.departments?.name || "ไม่ระบุหน่วยงาน";
      if (filterDept !== "all" && deptName !== filterDept) return;
      const drugName = r.drugs?.name || "-";
      if (!map[drugName]) {
        map[drugName] = {
          drugName,
          strength: r.drugs?.strength || "-",
          form: r.drugs?.form || "-",
          txCount: 0,
          totalQty: 0,
          totalValue: 0,
          missingPriceCount: 0,
          deptSet: new Set(),
          details: [],
        };
      }
      const qty = Math.abs(r.change_qty || 0);
      // เก็บรายการจ่ายแต่ละครั้ง (วันที่/ผู้ป่วย/หน่วยงาน/จำนวน/มูลค่า) ไว้แสดงใต้ยาแต่ละตัว
      map[drugName].details.push({
        date: thaiDateShort(r.created_at),
        patient: patientLabel(r),
        deptName,
        qty,
        lineValue: r.unit_price != null ? (qty * r.unit_price).toLocaleString("th-TH", { minimumFractionDigits: 2 }) : "-",
        _sortDate: r.created_at,
      });
      map[drugName].txCount += 1;
      map[drugName].totalQty += qty;
      map[drugName].deptSet.add(deptName);
      if (r.unit_price != null) {
        map[drugName].totalValue += qty * r.unit_price;
      } else {
        map[drugName].missingPriceCount += 1;
      }
    });
    const rows = Object.values(map).sort((a, b) => b.totalValue - a.totalValue);
    const grandValue = rows.reduce((sum, r) => sum + r.totalValue, 0);
    return rows.map((r) => ({
      drugName: r.drugName,
      strength: r.strength,
      form: r.form,
      txCount: r.txCount,
      deptCount: r.deptSet.size,
      totalQty: r.totalQty,
      totalValue: r.totalValue.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      percentOfTotal: grandValue > 0 ? `${((r.totalValue / grandValue) * 100).toFixed(1)}%` : "-",
      missingPriceCount: r.missingPriceCount > 0 ? r.missingPriceCount : "-",
      // รายการจ่ายแต่ละครั้ง เรียงวันที่ล่าสุดก่อน (ใช้แสดงใต้ยาแต่ละตัว และใส่ใน Excel)
      details: r.details.sort((a, b) => new Date(b._sortDate) - new Date(a._sortDate)),
    }));
  }, [dispenseFiltered, reportType, filterDept]);

  // แถวรวมท้ายตาราง (subtotal) ของรายงาน "จ่ายยาตามรายชื่อยา" — คำนวณแยกจาก rows ข้างบนเพื่อเก็บผลรวมดิบไว้ก่อนแปลงเป็นข้อความ
  const dispenseByDrugTotals = useMemo(() => {
    if (reportType !== "dispense_by_drug") return null;
    let txCount = 0;
    let totalQty = 0;
    let totalValue = 0;
    const drugSet = new Set();
    dispenseFiltered.forEach((r) => {
      const deptName = r.departments?.name || "ไม่ระบุหน่วยงาน";
      if (filterDept !== "all" && deptName !== filterDept) return;
      const qty = Math.abs(r.change_qty || 0);
      txCount += 1;
      totalQty += qty;
      drugSet.add(r.drugs?.name || "-");
      if (r.unit_price != null) totalValue += qty * r.unit_price;
    });
    return {
      drugCount: drugSet.size,
      txCount,
      totalQty,
      totalValueText: totalValue.toLocaleString("th-TH", { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
    };
  }, [dispenseFiltered, reportType, filterDept]);

  // ---------- รายงาน 7: รายละเอียดรายธุรกรรม (flat list เรียงตามวันที่ล่าสุดก่อน — ไว้ตรวจสอบย้อนหลัง) ----------
  const dispenseDetailFlatRows = useMemo(() => {
    if (reportType !== "dispense_detail") return [];
    const rows = dispenseFiltered
      .filter((r) => filterDept === "all" || r.departments?.name === filterDept)
      .map((r) => {
        const qty = Math.abs(r.change_qty || 0);
        const lineValue = r.unit_price != null ? qty * r.unit_price : null;
        const patient = [r.patient_prefix, r.patient_name].filter(Boolean).join("") || "-";
        return {
          date: thaiDateShort(r.created_at),
          deptName: r.departments?.name || "-",
          drugName: r.drugs?.name || "-",
          strength: r.drugs?.strength || "-",
          lot: r.lot || "-",
          qty,
          patient: r.patient_hn ? `${patient} (${r.patient_hn})` : patient,
          staffName: r.staff_name || "-",
          unitPrice: r.unit_price != null ? r.unit_price.toLocaleString("th-TH", { minimumFractionDigits: 2 }) : "-",
          lineValue: lineValue != null ? lineValue.toLocaleString("th-TH", { minimumFractionDigits: 2 }) : "-",
          _sortDate: r.created_at,
        };
      });
    return rows.sort((a, b) => new Date(b._sortDate) - new Date(a._sortDate));
  }, [dispenseFiltered, reportType, filterDept]);

  // ---------- สรุปผลการค้นหา (เฉพาะรายงานจ่ายยา เมื่อมีการค้นด้วยชื่อยาหรือชื่อคนไข้/HN) ----------
  // ตอบคำถามแบบ "Alteplase จ่ายไปกี่หน่วย และจ่ายให้คนไข้ชื่ออะไรบ้าง" — แยกตามยา แต่ละยามียอดรวมและรายชื่อผู้ป่วยพร้อมจำนวนที่ได้รับ
  const searchSummary = useMemo(() => {
    if (!isDispenseReport || (!drugTerm && patientSearch.trim() === "")) return null;
    const UNKNOWN_PATIENT = "ไม่ระบุผู้ป่วย";
    const byDrug = {};
    let totalQty = 0;
    let txCount = 0;
    const allPatients = new Set();
    dispenseFiltered.forEach((r) => {
      const deptName = r.departments?.name || "ไม่ระบุหน่วยงาน";
      if (filterDept !== "all" && deptName !== filterDept) return;
      const drugName = r.drugs?.name || "-";
      if (!byDrug[drugName]) {
        byDrug[drugName] = {
          drugName,
          strength: r.drugs?.strength || "",
          form: r.drugs?.form || "",
          totalQty: 0,
          txCount: 0,
          patients: {},
        };
      }
      const qty = Math.abs(r.change_qty || 0);
      const label = patientLabel(r) === "-" ? UNKNOWN_PATIENT : patientLabel(r);
      const d = byDrug[drugName];
      d.totalQty += qty;
      d.txCount += 1;
      if (!d.patients[label]) d.patients[label] = { label, qty: 0, count: 0 };
      d.patients[label].qty += qty;
      d.patients[label].count += 1;
      totalQty += qty;
      txCount += 1;
      if (label !== UNKNOWN_PATIENT) allPatients.add(label);
    });
    const drugs = Object.values(byDrug)
      .map((d) => {
        const patientList = Object.values(d.patients).sort((a, b) => b.qty - a.qty || a.label.localeCompare(b.label, "th"));
        return { ...d, patientList, patientCount: patientList.filter((p) => p.label !== UNKNOWN_PATIENT).length };
      })
      .sort((a, b) => b.totalQty - a.totalQty);
    return { drugs, totalQty, txCount, patientCount: allPatients.size };
  }, [isDispenseReport, dispenseFiltered, filterDept, drugTerm, patientSearch]);

  // ---------- รายงาน 1: คงคลังตามหน่วยงาน ----------
  const stockRows = useMemo(() => {
    const rows = [];
    drugRows.forEach((d) => {
      if (drugTerm && !(d.name || "").toLowerCase().includes(drugTerm)) return;
      Object.entries(d.byDept).forEach(([deptName, cell]) => {
        if (filterDept !== "all" && deptName !== filterDept) return;
        if (!cell || !cell.quantity) return;
        // ดึงรายการ Lot ของยาตัวนี้ในหน่วยงานนี้ (เรียงตามวันหมดอายุใกล้สุดก่อน)
        const lots = lotsByDrugDept[`${d.name}||${deptName}`] || [];
        const lotText = lots.length ? lots.map((l) => l.lot || "-").join(", ") : "-";
        const expText = lots.length
          ? thaiDateShort(lots[0].expDate) + (lots.length > 1 ? ` (+${lots.length - 1} ล็อต)` : "")
          : "-";
        rows.push({
          drugName: d.name,
          strength: d.strength || "-",
          form: d.form || "-",
          lot: lotText,
          expDate: expText,
          deptName,
          quantity: cell.quantity,
          min: cell.min ?? "-",
          max: cell.max ?? "-",
          status: STATUS_LABEL[statusOf(cell)],
        });
      });
    });
    return rows.sort((a, b) => a.drugName.localeCompare(b.drugName, "th") || a.deptName.localeCompare(b.deptName, "th"));
  }, [drugRows, filterDept, lotsByDrugDept, drugTerm]);

  // ---------- รายงาน 2: ยาที่ต้องติดตาม (Min/Max) ----------
  const watchRows = useMemo(() => {
    const rows = [];
    drugRows.forEach((d) => {
      if (drugTerm && !(d.name || "").toLowerCase().includes(drugTerm)) return;
      Object.entries(d.byDept).forEach(([deptName, cell]) => {
        if (filterDept !== "all" && deptName !== filterDept) return;
        const status = statusOf(cell);
        if (status === "ok" || status === "none") return;
        // ดึงรายการ Lot ของยาตัวนี้ในหน่วยงานนี้ (เรียงตามวันหมดอายุใกล้สุดก่อน)
        const lots = lotsByDrugDept[`${d.name}||${deptName}`] || [];
        const lotText = lots.length ? lots.map((l) => l.lot || "-").join(", ") : "-";
        const expText = lots.length
          ? thaiDateShort(lots[0].expDate) + (lots.length > 1 ? ` (+${lots.length - 1} ล็อต)` : "")
          : "-";
        rows.push({
          drugName: d.name,
          strength: d.strength || "-",
          form: d.form || "-",
          lot: lotText,
          expDate: expText,
          deptName,
          quantity: cell?.quantity ?? 0,
          min: cell?.min ?? "-",
          max: cell?.max ?? "-",
          status: STATUS_LABEL[status],
          statusKey: status,
        });
      });
    });
    const order = { low: 0, near: 1, over: 2 };
    return rows.sort((a, b) => order[a.statusKey] - order[b.statusKey] || a.drugName.localeCompare(b.drugName, "th"));
  }, [drugRows, filterDept, lotsByDrugDept, drugTerm]);

  // ---------- รายงาน 3: ยาใกล้หมดอายุ ----------
  const expiringRows = useMemo(() => {
    const rows = (filterDept === "all" ? expiringLots : expiringLots.filter((l) => l.departmentName === filterDept)).filter(
      (l) => !drugTerm || (l.drugName || "").toLowerCase().includes(drugTerm)
    );
    return rows.map((l) => ({
      drugName: l.drugName,
      strength: l.strength || "-",
      form: l.form || "-",
      deptName: l.departmentName,
      lot: l.lot || "-",
      quantity: l.quantity,
      expDate: thaiDateShort(l.expDate),
      daysLeft: l.daysLeft,
    }));
  }, [expiringLots, filterDept, drugTerm]);

  const activeConfig = REPORT_TYPES.find((r) => r.key === reportType);
  const activeRows =
    reportType === "stock" ? stockRows :
    reportType === "watch" ? watchRows :
    reportType === "dispense_by_dept" ? dispenseByDeptRows :
    reportType === "dispense_by_dept_detail" ? dispenseDetailGroups.flatMap((g) => g.items.map((it) => ({ deptName: g.deptName, ...it }))) :
    reportType === "dispense_by_drug" ? dispenseByDrugRows :
    reportType === "dispense_detail" ? dispenseDetailFlatRows :
    reportType === "replenish_report" ? replenishByDeptGroups.flatMap((g) => g.items.map((it) => ({ deptName: g.deptName, ...it }))) :
    expiringRows;

  // รายงานที่แสดงผลแบบ "กลุ่มตามหน่วยงาน" (มีบล็อกแยกต่อหน่วยงาน + แถวรวมท้ายบล็อก) ใช้โครง JSX ร่วมกัน
  const isGroupedReport = reportType === "dispense_by_dept_detail" || reportType === "replenish_report";
  const groupedData = reportType === "dispense_by_dept_detail" ? dispenseDetailGroups : reportType === "replenish_report" ? replenishByDeptGroups : [];
  const groupedItemColumns = reportType === "replenish_report" ? replenishItemColumns : detailItemColumns;
  // จำนวนคอลัมน์ที่ต้องรวมเป็นช่องเดียวสำหรับ label "รวมหน่วยงานนี้" (คอลัมน์ทั้งหมด ลบคอลัมน์ จำนวน/ราคา/มูลค่า ท้ายสุด 3 คอลัมน์)
  const groupSummaryColSpan = groupedItemColumns.length - 3;

  const columns =
    reportType === "stock"
      ? [
          { key: "drugName", label: "ชื่อยา", width: "18%" },
          { key: "strength", label: "ความแรง", width: "8%" },
          { key: "form", label: "รูปแบบยา", width: "9%" },
          { key: "lot", label: "Lot", width: "11%" },
          { key: "expDate", label: "วันหมดอายุ", width: "11%" },
          { key: "deptName", label: "หน่วยงาน", width: "11%" },
          { key: "quantity", label: "คงเหลือ", align: "right", width: "7%" },
          { key: "min", label: "Min", align: "right", width: "6%" },
          { key: "max", label: "Max", align: "right", width: "6%" },
          { key: "status", label: "สถานะ", width: "13%" },
        ]
      : reportType === "watch"
      ? [
          { key: "drugName", label: "ชื่อยา", width: "18%" },
          { key: "strength", label: "ความแรง", width: "8%" },
          { key: "form", label: "รูปแบบยา", width: "9%" },
          { key: "lot", label: "Lot", width: "11%" },
          { key: "expDate", label: "วันหมดอายุ", width: "11%" },
          { key: "deptName", label: "หน่วยงาน", width: "11%" },
          { key: "quantity", label: "คงเหลือ", align: "right", width: "7%" },
          { key: "min", label: "Min", align: "right", width: "6%" },
          { key: "max", label: "Max", align: "right", width: "6%" },
          { key: "status", label: "สถานะ", width: "13%" },
        ]
      : reportType === "dispense_by_dept"
      ? [
          { key: "deptName", label: "หน่วยงาน", width: "22%" },
          { key: "txCount", label: "จำนวนรายการ", align: "right", width: "14%" },
          { key: "totalQty", label: "จำนวนหน่วยรวม", align: "right", width: "16%" },
          { key: "totalValue", label: "มูลค่ารวม (บาท)", align: "right", width: "20%" },
          { key: "percentOfTotal", label: "% ของยอดรวม", align: "right", width: "14%" },
          { key: "missingPriceCount", label: "รายการไม่มีราคา", align: "right", width: "14%" },
        ]
      : reportType === "dispense_by_drug"
      ? [
          { key: "drugName", label: "ชื่อยา", width: "20%" },
          { key: "strength", label: "ความแรง", width: "8%" },
          { key: "form", label: "รูปแบบยา", width: "9%" },
          { key: "txCount", label: "จำนวนรายการ", align: "right", width: "10%" },
          { key: "deptCount", label: "จ่ายกี่หน่วยงาน", align: "right", width: "10%" },
          { key: "totalQty", label: "จำนวนหน่วยรวม", align: "right", width: "13%" },
          { key: "totalValue", label: "มูลค่ารวม (บาท)", align: "right", width: "16%" },
          { key: "percentOfTotal", label: "% ของยอดรวม", align: "right", width: "14%" },
        ]
      : reportType === "dispense_detail"
      ? [
          { key: "date", label: "วันที่จ่าย", width: "10%" },
          { key: "deptName", label: "หน่วยงาน", width: "12%" },
          { key: "drugName", label: "ชื่อยา", width: "16%" },
          { key: "strength", label: "ความแรง", width: "7%" },
          { key: "lot", label: "Lot", width: "9%" },
          { key: "qty", label: "จำนวน", align: "right", width: "6%" },
          { key: "patient", label: "ผู้ป่วย (HN)", width: "13%" },
          { key: "staffName", label: "ผู้จ่าย", width: "9%" },
          { key: "unitPrice", label: "ราคา/หน่วย", align: "right", width: "9%" },
          { key: "lineValue", label: "มูลค่า (บาท)", align: "right", width: "9%" },
        ]
      : [
          { key: "drugName", label: "ชื่อยา", width: "24%" },
          { key: "strength", label: "ความแรง", width: "10%" },
          { key: "form", label: "รูปแบบยา", width: "11%" },
          { key: "lot", label: "Lot", width: "14%" },
          { key: "expDate", label: "วันหมดอายุ", width: "13%" },
          { key: "deptName", label: "หน่วยงาน", width: "13%" },
          { key: "quantity", label: "คงเหลือ", align: "right", width: "7%" },
          { key: "daysLeft", label: "เหลืออีก (วัน)", align: "right", width: "8%" },
        ];

  function exportExcel() {
    if (isGroupedReport) {
      const wsData = [["หน่วยงาน", ...groupedItemColumns.map((c) => c.label)]];
      groupedData.forEach((g) => {
        wsData.push([`${g.deptName} (${g.items.length} รายการ)`]);
        g.items.forEach((it) => {
          wsData.push(["", ...groupedItemColumns.map((c) => it[c.key])]);
        });
        const summaryRow = Array(groupedItemColumns.length + 1).fill("");
        summaryRow[groupSummaryColSpan] = "รวมหน่วยงานนี้";
        summaryRow[groupSummaryColSpan + 1] = g.subtotalQty;
        summaryRow[groupSummaryColSpan + 3] = g.subtotalValueText;
        wsData.push(summaryRow);
        wsData.push([]);
      });
      const ws = XLSX.utils.aoa_to_sheet(wsData);
      ws["!cols"] = [{ wch: 18 }, ...groupedItemColumns.map(() => ({ wch: 18 }))];
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, activeConfig.label.slice(0, 31));
      const filename = `AVDC-${reportType}-${new Date().toISOString().slice(0, 10)}.xlsx`;
      XLSX.writeFile(wb, filename);
      return;
    }
    const wsData = [columns.map((c) => c.label)];
    activeRows.forEach((r) => {
      wsData.push(columns.map((c) => r[c.key]));
      if (reportType === "dispense_by_drug" && showByDrugDetail && r.details?.length) {
        wsData.push(["", "วันที่จ่าย", "ผู้ป่วย (HN)", "หน่วยงาน", "จำนวน", "มูลค่า (บาท)"]);
        r.details.forEach((dt) => wsData.push(["", dt.date, dt.patient, dt.deptName, dt.qty, dt.lineValue]));
      }
    });
    if (reportType === "dispense_by_drug" && dispenseByDrugTotals && activeRows.length > 0) {
      wsData.push([
        `รวมทั้งหมด (${dispenseByDrugTotals.drugCount} ชนิดยา)`,
        "",
        "",
        dispenseByDrugTotals.txCount,
        "",
        dispenseByDrugTotals.totalQty,
        dispenseByDrugTotals.totalValueText,
        "100.0%",
      ]);
    }
    const ws = XLSX.utils.aoa_to_sheet(wsData);
    ws["!cols"] = columns.map(() => ({ wch: 20 }));
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, activeConfig.label.slice(0, 31));
    const filename = `AVDC-${reportType}-${new Date().toISOString().slice(0, 10)}.xlsx`;
    XLSX.writeFile(wb, filename);
  }

  const isBusy = loading || (isDispenseReport && dispenseLoading) || (isReplenishReport && replenishLoading);

  function handlePrint() {
    window.print();
  }

  return (
    <div className="min-h-screen w-full max-w-[100vw] overflow-x-hidden bg-[#eef1f6] font-['Kanit'] text-slate-800">
      <div className="mx-auto max-w-[1100px] p-4 md:p-6">
        {/* ================= ส่วนควบคุม (ไม่พิมพ์ออกมา) ================= */}
        <div className="print:hidden space-y-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0d2a63]/10">
              <FileText className="h-6 w-6" style={{ color: NAVY }} />
            </div>
            <div>
              <h1 className="text-xl md:text-2xl font-black" style={{ color: NAVY }}>รายงาน</h1>
              <p className="text-xs md:text-sm text-slate-400">สร้างรายงานสรุปสำหรับพิมพ์หรือส่งออกเป็นไฟล์ Excel</p>
            </div>
          </div>

          {/* เลือกประเภทรายงาน */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {REPORT_TYPES.map((rt) => {
              const Icon = rt.icon;
              const active = reportType === rt.key;
              return (
                <button
                  key={rt.key}
                  onClick={() => setReportType(rt.key)}
                  className={`flex items-start gap-3 rounded-2xl border p-3.5 text-left transition ${
                    active ? "border-[#007bff] bg-[#eaf1fd] shadow-sm" : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${active ? "bg-[#007bff] text-white" : "bg-slate-100 text-slate-400"}`}>
                    <Icon className="h-4.5 w-4.5" />
                  </span>
                  <span className="min-w-0">
                    <span className={`block text-sm font-bold ${active ? "text-[#007bff]" : "text-slate-700"}`}>{rt.label}</span>
                    <span className="block text-xs text-slate-400">{rt.desc}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* สลับมุมมองรายงาน "เติมยาให้หน่วยงาน" — จัดกลุ่มตามปลายทาง (ใครได้รับ) หรือต้นทาง (ต้นทางไหนส่งไปให้ใคร) */}
          {reportType === "replenish_report" && (
            <div className="flex items-center gap-2 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <span className="text-xs font-bold text-slate-500">จัดกลุ่มตาม:</span>
              {[
                { key: "dest", label: "หน่วยงานปลายทาง (ใครได้รับ)" },
                { key: "source", label: "ต้นทาง (คลังยา/AVDC/IPD ส่งให้ใคร)" },
              ].map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setReplenishGroupBy(opt.key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    replenishGroupBy === opt.key
                      ? "bg-[#007bff] text-white"
                      : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {/* ตัวกรองช่วงวันที่ (เฉพาะรายงานที่อิงจากประวัติการจ่ายยา) */}
          {isDateFilteredReport && (
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:flex-wrap sm:items-end">
              <div className="flex-1 min-w-[220px]">
                <label className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-500">
                  <CalendarRange className="h-3.5 w-3.5" /> ช่วงวันที่
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[
                    { key: "month", label: "เดือนนี้" },
                    { key: "quarter", label: "ไตรมาสนี้" },
                    { key: "year", label: "ปีนี้" },
                    { key: "custom", label: "กำหนดเอง" },
                  ].map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setDatePreset(opt.key)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                        datePreset === opt.key
                          ? "bg-[#007bff] text-white"
                          : "bg-slate-100 text-slate-500 hover:bg-slate-200"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              {datePreset === "custom" && (
                <>
                  <div className="min-w-[150px]">
                    <label className="mb-1 block text-xs font-bold text-slate-500">ตั้งแต่วันที่</label>
                    <input
                      type="date"
                      value={customFrom}
                      onChange={(e) => setCustomFrom(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:bg-white"
                    />
                  </div>
                  <div className="min-w-[150px]">
                    <label className="mb-1 block text-xs font-bold text-slate-500">ถึงวันที่</label>
                    <input
                      type="date"
                      value={customTo}
                      onChange={(e) => setCustomTo(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:bg-white"
                    />
                  </div>
                </>
              )}
              {dateFrom && dateTo && (
                <p className="text-xs text-slate-400">
                  แสดงข้อมูล {thaiDateShort(dateFrom)} – {thaiDateShort(dateTo)}
                </p>
              )}
              {datePreset === "custom" && (!customFrom || !customTo) && (
                <p className="text-xs font-bold text-amber-500">กรุณาเลือกวันที่เริ่มต้นและสิ้นสุดให้ครบ</p>
              )}
            </div>
          )}

          {/* ตัวกรอง + ผู้จัดทำ + ปุ่ม export */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:flex-row sm:flex-wrap sm:items-end">
            <div className="flex-1 min-w-[160px]">
              <label className="mb-1 flex items-center gap-1 text-xs font-bold text-slate-500">
                <SlidersHorizontal className="h-3.5 w-3.5" />
                {reportType === "replenish_report"
                  ? replenishGroupBy === "source"
                    ? "กรองเฉพาะต้นทาง"
                    : "กรองเฉพาะปลายทาง"
                  : "หน่วยงาน"}
              </label>
              <select
                value={filterDept}
                onChange={(e) => setFilterDept(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:bg-white"
              >
                <option value="all">ทุกหน่วยงาน</option>
                {departments.map((dep) => (
                  <option key={dep.id} value={dep.name}>{dep.name}</option>
                ))}
              </select>
            </div>
            <div className="flex-1 min-w-[160px]">
              <label className="mb-1 block text-xs font-bold text-slate-500">ค้นหาชื่อยา</label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={drugSearch}
                  onChange={(e) => setDrugSearch(e.target.value)}
                  placeholder="พิมพ์ชื่อยา..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-8 text-sm outline-none focus:border-blue-500 focus:bg-white"
                />
                {drugSearch && (
                  <button
                    type="button"
                    onClick={() => setDrugSearch("")}
                    title="ล้างคำค้นหา"
                    className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-600"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
            {isDispenseReport && (
              <>
                <div className="flex-1 min-w-[160px]">
                  <label className="mb-1 block text-xs font-bold text-slate-500">ค้นหาชื่อคนไข้ / HN</label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      value={patientSearch}
                      onChange={(e) => setPatientSearch(e.target.value)}
                      placeholder="พิมพ์ชื่อคนไข้ หรือ HN..."
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/50 py-2 pl-9 pr-8 text-sm outline-none focus:border-blue-500 focus:bg-white"
                    />
                    {patientSearch && (
                      <button
                        type="button"
                        onClick={() => setPatientSearch("")}
                        title="ล้างคำค้นหา"
                        className="absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-600"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </>
            )}
            {reportType === "dispense_by_drug" && (
              <label className="flex cursor-pointer items-center gap-2 text-xs font-bold text-slate-600 sm:pb-2.5">
                <input
                  type="checkbox"
                  checked={showByDrugDetail}
                  onChange={(e) => setShowByDrugDetail(e.target.checked)}
                  className="h-4 w-4 accent-[#007bff]"
                />
                แสดงรายชื่อผู้ป่วยและวันที่จ่าย
              </label>
            )}
            <div className="flex-1 min-w-[160px]">
              <label className="mb-1 block text-xs font-bold text-slate-500">ผู้จัดทำรายงาน (ไม่บังคับ)</label>
              <input
                value={preparedBy}
                onChange={(e) => setPreparedBy(e.target.value)}
                placeholder="พิมพ์ชื่อผู้จัดทำ"
                className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm outline-none focus:border-blue-500 focus:bg-white"
              />
            </div>
            <div className="flex gap-2">
              <button
                onClick={exportExcel}
                disabled={isBusy || activeRows.length === 0}
                className="flex items-center gap-1.5 rounded-xl bg-[#16a34a] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#128a3e] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Download className="h-4 w-4" /> ดาวน์โหลด Excel
              </button>
              <button
                onClick={handlePrint}
                disabled={isBusy || activeRows.length === 0}
                className="flex items-center gap-1.5 rounded-xl bg-[#007bff] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#0062cc] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Printer className="h-4 w-4" /> พิมพ์ / บันทึกเป็น PDF
              </button>
            </div>
          </div>

          {isBusy && (
            <p className="flex items-center gap-2 text-sm text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin" /> กำลังโหลดข้อมูล...
            </p>
          )}
          {(dispenseError || replenishError) && (
            <p className="text-sm font-bold text-red-500">
              เกิดข้อผิดพลาดในการดึงข้อมูล: {(dispenseError || replenishError).message}
            </p>
          )}
        </div>

        {/* ================= พื้นที่รายงาน (ส่วนนี้จะถูกพิมพ์ / อยู่ในไฟล์ Excel) ================= */}
        <div id="report-print-area" className="mt-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm print:mt-0 print:rounded-none print:border-none print:shadow-none print:p-0">
          {/* หัวรายงานแบบหัวจดหมาย */}
          <div className="mb-4 flex items-center gap-3 border-b-2 pb-3" style={{ borderColor: NAVY }}>
            <img src={avdcLogo} alt="AVDC Logo" className="h-14 w-14 object-contain" />
            <div className="min-w-0">
              <p className="text-base font-black" style={{ color: NAVY }}>
                ศูนย์ Antidote และ Vital Drug โรงพยาบาลกุมภวาปี
              </p>
              <p className="text-sm font-bold text-slate-600">{activeConfig.label}</p>
              {filterDept !== "all" && <p className="text-xs text-slate-400">เฉพาะหน่วยงาน: {filterDept}</p>}
              {drugSearch.trim() && <p className="text-xs text-slate-400">ค้นหาชื่อยา: {drugSearch.trim()}</p>}
              {isDispenseReport && patientSearch.trim() && <p className="text-xs text-slate-400">ค้นหาคนไข้/HN: {patientSearch.trim()}</p>}
              {isDateFilteredReport && dateFrom && dateTo && (
                <p className="text-xs text-slate-400">ช่วงวันที่: {thaiDateShort(dateFrom)} – {thaiDateShort(dateTo)}</p>
              )}
            </div>
            <div className="ml-auto text-right text-xs text-slate-400">
              <p>พิมพ์เมื่อ {nowThaiDateTime()}</p>
              {preparedBy && <p>ผู้จัดทำ: {preparedBy}</p>}
              <p>ทั้งหมด {activeRows.length} รายการ</p>
            </div>
          </div>

          {/* สรุปผลการค้นหา: ยอดจ่ายรวมและรายชื่อคนไข้ที่ได้รับ (เมื่อค้นด้วยชื่อยา/ชื่อคนไข้ในรายงานจ่ายยา) */}
          {searchSummary && (
            <div className="mb-4 space-y-3">
              <p className="text-xs font-bold text-slate-500">
                สรุปผลการค้นหา: จ่ายรวม{" "}
                <span className="text-sm font-black" style={{ color: NAVY }}>{searchSummary.totalQty.toLocaleString("th-TH")}</span>{" "}
                หน่วย · {searchSummary.txCount} ครั้ง · {searchSummary.patientCount} ราย
              </p>
              {searchSummary.drugs.length === 0 ? (
                <p className="rounded-xl border border-slate-200 px-3 py-4 text-center text-xs text-slate-400">
                  ไม่พบรายการจ่ายที่ตรงกับคำค้นหาในช่วงวันที่นี้
                </p>
              ) : (
                searchSummary.drugs.map((d) => (
                  <div key={d.drugName} className="break-inside-avoid rounded-xl border border-slate-200 p-3">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <p className="text-sm font-black" style={{ color: NAVY }}>
                        {d.drugName}
                        {d.strength ? ` ${d.strength}` : ""}
                        {d.form ? <span className="ml-2 text-xs font-bold text-slate-400">{d.form}</span> : null}
                      </p>
                      <p className="text-xs font-bold text-slate-600">
                        จ่ายรวม <span className="text-sm font-black" style={{ color: NAVY }}>{d.totalQty.toLocaleString("th-TH")}</span> หน่วย
                        {" "}· {d.txCount} ครั้ง · {d.patientCount} ราย
                      </p>
                    </div>
                    <ul className="mt-2 grid grid-cols-1 gap-x-6 text-xs text-slate-600 sm:grid-cols-2">
                      {d.patientList.slice(0, 30).map((p) => (
                        <li key={p.label} className="flex items-baseline justify-between gap-2 border-b border-dashed border-slate-100 py-0.5">
                          <span className="min-w-0 truncate">{p.label}</span>
                          <span className="shrink-0 font-bold">
                            {p.qty.toLocaleString("th-TH")} หน่วย{p.count > 1 ? ` (${p.count} ครั้ง)` : ""}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {d.patientList.length > 30 && (
                      <p className="mt-1 text-[11px] text-slate-400">และอีก {d.patientList.length - 30} ราย (ดูครบในตารางด้านล่าง)</p>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* ตารางรายงาน */}
          {isGroupedReport ? (
            groupedData.length === 0 ? (
              <p className="border border-slate-200 px-2.5 py-6 text-center text-slate-400 rounded-xl">
                ไม่มีข้อมูลสำหรับรายงานนี้
              </p>
            ) : (
              <div className="space-y-6">
                {groupedData.map((g) => (
                  <div key={g.deptName} className="break-inside-avoid print:break-inside-avoid">
                    {/* หัวข้อหน่วยงาน */}
                    <div className="mb-1.5 flex items-center justify-between rounded-lg px-3 py-1.5" style={{ backgroundColor: `${NAVY}14` }}>
                      <p className="text-sm font-black" style={{ color: NAVY }}>{g.deptName}</p>
                      <p className="text-xs font-bold text-slate-500">
                        {g.items.length} รายการ · {g.subtotalQty.toLocaleString("th-TH")} หน่วย
                        {g.missingPriceCount > 0 && (
                          <span className="ml-2 text-amber-500">({g.missingPriceCount} รายการไม่มีราคา)</span>
                        )}
                      </p>
                    </div>
                    <table className="w-full border-collapse text-sm print:text-[9.5px]" style={{ tableLayout: "fixed" }}>
                      <colgroup>
                        {groupedItemColumns.map((c) => (
                          <col key={c.key} style={{ width: c.width }} />
                        ))}
                      </colgroup>
                      <thead className="print:table-header-group">
                        <tr>
                          {groupedItemColumns.map((c) => (
                            <th
                              key={c.key}
                              className={`border border-slate-200 bg-slate-50 px-2.5 py-2 font-bold text-slate-600 print:bg-slate-100 print:px-1.5 print:py-1 break-words ${c.align === "right" ? "text-right" : "text-left"}`}
                            >
                              {c.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {g.items.map((it, idx) => (
                          <tr key={idx} className="break-inside-avoid print:break-inside-avoid">
                            {groupedItemColumns.map((c) => (
                              <td
                                key={c.key}
                                className={`border border-slate-200 px-2.5 py-1.5 print:px-1.5 print:py-1 break-words leading-snug ${c.align === "right" ? "text-right font-semibold" : ""}`}
                              >
                                {it[c.key]}
                              </td>
                            ))}
                          </tr>
                        ))}
                        <tr className="bg-slate-50 font-bold">
                          <td colSpan={groupSummaryColSpan} className="border border-slate-200 px-2.5 py-1.5 text-right">รวมหน่วยงานนี้</td>
                          <td className="border border-slate-200 px-2.5 py-1.5 text-right">{g.subtotalQty.toLocaleString("th-TH")}</td>
                          <td className="border border-slate-200 px-2.5 py-1.5"></td>
                          <td className="border border-slate-200 px-2.5 py-1.5 text-right">{g.subtotalValueText}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                ))}
              </div>
            )
          ) : (
            <table className="w-full border-collapse text-sm print:text-[9.5px]" style={{ tableLayout: "fixed" }}>
              <colgroup>
                {columns.map((c) => (
                  <col key={c.key} style={{ width: c.width }} />
                ))}
              </colgroup>
              <thead className="print:table-header-group">
                <tr>
                  {columns.map((c) => (
                    <th
                      key={c.key}
                      className={`border border-slate-200 bg-slate-50 px-2.5 py-2 font-bold text-slate-600 print:bg-slate-100 print:px-1.5 print:py-1 break-words ${c.align === "right" ? "text-right" : "text-left"}`}
                    >
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {activeRows.length === 0 ? (
                  <tr>
                    <td colSpan={columns.length} className="border border-slate-200 px-2.5 py-6 text-center text-slate-400">
                      ไม่มีข้อมูลสำหรับรายงานนี้
                    </td>
                  </tr>
                ) : (
                  activeRows.map((r, idx) => (
                    <React.Fragment key={idx}>
                      <tr className="break-inside-avoid print:break-inside-avoid">
                        {columns.map((c) => (
                          <td
                            key={c.key}
                            className={`border border-slate-200 px-2.5 py-1.5 print:px-1.5 print:py-1 break-words leading-snug ${c.align === "right" ? "text-right font-semibold" : ""}`}
                          >
                            {r[c.key]}
                          </td>
                        ))}
                      </tr>
                      {/* รายชื่อผู้ป่วยและวันที่จ่ายของยาตัวนี้ (รายงานจ่ายยาตามรายชื่อยา) */}
                      {reportType === "dispense_by_drug" && showByDrugDetail && r.details?.length > 0 && (
                        <tr>
                          <td colSpan={columns.length} className="border border-slate-200 bg-slate-50/60 px-2.5 py-1.5 print:px-1.5 print:py-1">
                            <table className="w-full text-xs print:text-[8.5px]" style={{ tableLayout: "fixed" }}>
                              <thead>
                                <tr className="text-slate-400">
                                  <th className="py-0.5 text-left font-bold" style={{ width: "16%" }}>วันที่จ่าย</th>
                                  <th className="py-0.5 text-left font-bold" style={{ width: "36%" }}>ผู้ป่วย (HN)</th>
                                  <th className="py-0.5 text-left font-bold" style={{ width: "24%" }}>หน่วยงาน</th>
                                  <th className="py-0.5 text-right font-bold" style={{ width: "10%" }}>จำนวน</th>
                                  <th className="py-0.5 text-right font-bold" style={{ width: "14%" }}>มูลค่า (บาท)</th>
                                </tr>
                              </thead>
                              <tbody>
                                {r.details.map((dt, i) => (
                                  <tr key={i} className="border-t border-dashed border-slate-200 text-slate-600">
                                    <td className="py-0.5 align-top">{dt.date}</td>
                                    <td className="py-0.5 align-top break-words">{dt.patient}</td>
                                    <td className="py-0.5 align-top break-words">{dt.deptName}</td>
                                    <td className="py-0.5 text-right align-top font-semibold">{dt.qty}</td>
                                    <td className="py-0.5 text-right align-top">{dt.lineValue}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))
                )}
                {reportType === "dispense_by_drug" && dispenseByDrugTotals && activeRows.length > 0 && (
                  <tr className="bg-slate-50 font-bold break-inside-avoid print:break-inside-avoid">
                    <td colSpan={3} className="border border-slate-200 px-2.5 py-1.5">
                      รวมทั้งหมด ({dispenseByDrugTotals.drugCount} ชนิดยา)
                    </td>
                    <td className="border border-slate-200 px-2.5 py-1.5 text-right">{dispenseByDrugTotals.txCount.toLocaleString("th-TH")}</td>
                    <td className="border border-slate-200 px-2.5 py-1.5"></td>
                    <td className="border border-slate-200 px-2.5 py-1.5 text-right">{dispenseByDrugTotals.totalQty.toLocaleString("th-TH")}</td>
                    <td className="border border-slate-200 px-2.5 py-1.5 text-right">{dispenseByDrugTotals.totalValueText}</td>
                    <td className="border border-slate-200 px-2.5 py-1.5 text-right">100.0%</td>
                  </tr>
                )}
              </tbody>
            </table>
          )}

          <p className="mt-4 text-center text-[11px] text-slate-300 print:block">
            ออกโดยระบบ AVDC Dashboard — ศูนย์ Antidote และ Vital Drug โรงพยาบาลกุมภวาปี
          </p>
        </div>
      </div>

      {/* กำหนดขนาดกระดาษ/ระยะขอบตอนพิมพ์ */}
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 10mm; }
          body { background: white !important; }
          * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }

          /* กันเมนูซ้าย/เมนูล่างของแอปหลุดมาในหน้าพิมพ์ เผื่อ class print:hidden ของ Sidebar ไม่ทำงาน */
          aside, nav {
            display: none !important;
          }

          #report-print-area {
            width: 100% !important;
            max-width: 100% !important;
          }

          #report-print-area table {
            table-layout: fixed !important;
            width: 100% !important;
          }

          #report-print-area th,
          #report-print-area td {
            word-break: break-word;
            overflow-wrap: break-word;
            white-space: normal;
          }

          /* ทำให้หัวตารางแสดงซ้ำทุกหน้า และหัวรายงานไม่ถูกตัดคร่อมหน้า */
          #report-print-area thead {
            display: table-header-group;
          }
          #report-print-area tfoot {
            display: table-footer-group;
          }
          #report-print-area tr {
            page-break-inside: avoid;
            break-inside: avoid;
          }
          #report-print-area > div:first-child {
            page-break-after: avoid;
          }
        }
      `}</style>
    </div>
  );
}
