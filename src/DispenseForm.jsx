import React, { useState, useEffect } from "react";
import { Save, Info, X, Plus, Trash2, ShoppingCart, Pencil } from "lucide-react";
import Swal from "sweetalert2";
import { supabase } from "./supabaseClient"; // ปรับ path ตามโครงสร้างจริงของคุณ
import { updateDispense } from "./useDispense";


// คืนค่าวันที่และเวลาปัจจุบัน (ตามเวลาเครื่องผู้ใช้) ในรูปแบบที่ input type="date"/"time" ต้องการ
// ใช้เป็นค่าตั้งต้นของฟอร์ม แทนการฝังวันที่/เวลาตายตัวไว้ในโค้ด
const getCurrentDateStr = () => {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

const getCurrentTimeStr = () => {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mi = String(now.getMinutes()).padStart(2, "0");
  return `${hh}:${mi}`;
};

// ดึงหน่วยนับที่ถูกต้องจาก "รูปแบบยา" แทนคอลัมน์ unit ของ drugs เพราะ unit ไม่เคยถูกตั้งค่าจากหน้า UI ไหนเลย
// (ไม่มีช่องกรอก unit ในฟอร์มรับยา/แก้ไขยา) ทำให้ค่าเดิมในฐานข้อมูลเป็นค่า default ทั่วไปที่ไม่ตรงกับรูปแบบยาจริง
// (logic เดียวกับ DispenseHistory.jsx — ต้อง sync กันไว้ ถ้าแก้ที่นี่ให้ไปแก้อีกไฟล์ด้วย)
const FORM_UNIT_MAP = {
  "ยาฉีด (Ampoule)": "แอมพูล",
  "ยาฉีด (Vial)": "ขวด",
  "ซอง (Powder)": "ซอง",
  "ขวด": "ขวด",
};
const ENGLISH_FORM_GUESS = { powder: "ซอง", vial: "ขวด", ampoule: "แอมพูล", tablet: "เม็ด", capsule: "แคปซูล" };
function unitFromForm(form) {
  if (!form) return null;
  if (FORM_UNIT_MAP[form]) return FORM_UNIT_MAP[form];
  const match = form.match(/\(([^)]+)\)/);
  if (match) {
    const guess = ENGLISH_FORM_GUESS[match[1].trim().toLowerCase()];
    return guess || null;
  }
  return form.trim() || null;
}

// ตั้งค่าธีมสีของ SweetAlert ให้เข้ากับฟอนต์/โทนสีของระบบ
const swalBase = {
  confirmButtonColor: "#007bff",
  cancelButtonColor: "#94a3b8",
  customClass: { popup: "font-['Kanit']" },
};

// ---------- ฉบับร่างของฟอร์ม (กันข้อมูลหายเวลาสลับแท็บแล้วหน้าถูก remount) ----------
// เก็บใน sessionStorage: อยู่รอดตอน component ถูก unmount/mount ใหม่ และ refresh หน้า แต่หายเมื่อปิดแท็บ
const DRAFT_KEY = "dispense-form-draft-v1";
const loadDraft = () => {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};
const saveDraft = (draft) => {
  try {
    sessionStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
  } catch {
    /* เต็ม/ถูกบล็อก — ข้ามไปเงียบ ๆ */
  }
};

// props:
// - onSaved: เรียกหลังบันทึกสำเร็จ (ทั้งกรณีจ่ายยาใหม่ และแก้ไขรายการเดิม)
// - editingRow: แถวจาก "ประวัติบันทึกล่าสุด" ที่กำลังแก้ไขอยู่ (null = โหมดจ่ายยาใหม่ตามปกติ)
// - onCancelEdit: เรียกเมื่อผู้ใช้กดยกเลิกการแก้ไข หรือบันทึกการแก้ไขสำเร็จแล้ว
export default function DispenseForm({ onSaved, editingRow, onCancelEdit }) {
  const isEditMode = !!editingRow;
  // อ่านฉบับร่างครั้งเดียวตอน mount ใช้เป็นค่าเริ่มต้นของ state ด้านล่าง
  const [initialDraft] = useState(loadDraft);
  const defaultFormData = {
    prefix: "",
    patientName: "",
    hn: "",
    dispenseDate: getCurrentDateStr(),
    dispenseTime: getCurrentTimeStr(),
    staff: "",
    searchDrug: "",
    drugId: "",
    lotRowId: "",       // = drug_lots.id (มาจาก v_dispensable_lots.lot_row_id) ใช้ตัดสต็อกล็อตนี้เท่านั้น
    strength: "",
    drugType: "",        // = form (รูปแบบยา)
    unit: "",
    lotNumber: "",
    quantity: "",
    mfgDate: "",          // แสดงผล (พ.ศ.)
    expDate: "",          // แสดงผล (พ.ศ.)
    mfgDateRaw: "",        // ค่าจริงไว้บันทึกลง DB
    expDateRaw: "",
    maxQuantity: undefined,
    unitPrice: null,        // ราคาต่อหน่วยของล็อตที่เลือก (มาจาก v_dispensable_lots.unit_price)
  };
  const [formData, setFormData] = useState(
    initialDraft?.formData ? { ...defaultFormData, ...initialDraft.formData } : defaultFormData
  );

  // หน่วยงานที่จ่าย (ต้องเลือกก่อน เพราะสต็อก/ล็อตที่ค้นหาได้ผูกกับหน่วยงานนี้)
  const [departmentId, setDepartmentId] = useState(initialDraft?.departmentId ?? "");
  const [departments, setDepartments] = useState([]);

  // โหมดของฟอร์ม: "dispense" = จ่ายยาให้ผู้ป่วย, "replenish" = เติมยาหน่วยงาน, "return" = รับคืนยาจากตึก
  const [mode, setMode] = useState(initialDraft?.mode ?? "dispense");
  // state โหมดรับคืนยา
  const [returnForm, setReturnForm] = useState(
    initialDraft?.returnForm ?? { drugName: "", ward: "", dest: "", staffName: "" }
  );
  // รายการ Lot ที่คืน — คืนได้หลาย Lot ในการบันทึกครั้งเดียว (ยาตัวเดียวกัน แต่ละ Lot มีเลข Lot/จำนวน/วันหมดอายุของตัวเอง)
  const EMPTY_RETURN_LOT = { lot: "", qty: "", expDate: "" };
  const [returnLots, setReturnLots] = useState(initialDraft?.returnLots ?? [EMPTY_RETURN_LOT]);
  const [returnLoading, setReturnLoading] = useState(false);
  const [allDrugs, setAllDrugs] = useState([]);
  const [drugSuggestions, setDrugSuggestions] = useState([]);
  const [showDrugSug, setShowDrugSug] = useState(false);
  const [returnStaffSuggestions, setReturnStaffSuggestions] = useState([]);
  const [showReturnStaffSug, setShowReturnStaffSug] = useState(false);
  const [destDepartmentId, setDestDepartmentId] = useState(initialDraft?.destDepartmentId ?? "");

  // หน่วยงานหลัก (ศูนย์ AVDC / Phar-OPD) คือต้นทางเดียวที่เติมยาให้หน่วยงานอื่นได้
const sourceDepartments = departments.filter((d) => d.is_home);

  // เภสัชกร/เจ้าหน้าที่ผู้จ่าย (ค้นหาแบบ autocomplete จากตาราง staff)
  const [staffList, setStaffList] = useState([]);
  const [filteredStaff, setFilteredStaff] = useState([]);
  const [showStaffDropdown, setShowStaffDropdown] = useState(false);
  const [staffHighlightIndex, setStaffHighlightIndex] = useState(-1);

  // รายการยาที่จ่ายได้ (จาก view v_dispensable_lots)
  const [drugList, setDrugList] = useState([]);
  const [filteredDrugs, setFilteredDrugs] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [drugHighlightIndex, setDrugHighlightIndex] = useState(-1);
  const [drugFetchError, setDrugFetchError] = useState("");

  const [loading, setLoading] = useState(false);

  // ตะกร้ายาที่จะจ่ายให้ผู้ป่วยคนนี้ — จ่ายได้หลายรายการยาในการบันทึกครั้งเดียว
  // แต่ละแถวเก็บยา+ล็อต+จำนวนที่เลือกไว้ ก่อนกด "บันทึกทั้งหมด" ทีเดียว (เฉพาะโหมดจ่ายยาปกติ ไม่ใช้ตอนเติมยา/แก้ไข)
  const [cart, setCart] = useState(initialDraft?.cart ?? []);

  // บันทึกฉบับร่างทุกครั้งที่ข้อมูลในฟอร์มเปลี่ยน (ข้ามตอนอยู่ในโหมดแก้ไขรายการเดิม)
  // หลังบันทึกสำเร็จ/รีเซ็ตฟอร์ม ค่าว่างจะถูกเขียนทับเอง ฉบับร่างเก่าจึงไม่ค้าง
  useEffect(() => {
    if (isEditMode) return;
    saveDraft({ formData, departmentId, destDepartmentId, mode, cart, returnForm, returnLots });
  }, [isEditMode, formData, departmentId, destDepartmentId, mode, cart, returnForm, returnLots]);

  useEffect(() => {
    fetchDepartments();
    fetchStaff();
    supabase.from("drugs").select("id,name").order("name").then(({ data }) => setAllDrugs(data ?? []));
  }, []);

  // autocomplete เจ้าหน้าที่สำหรับโหมด return
  const handleReturnStaffSearch = (v) => {
    setReturnForm((f) => ({ ...f, staffName: v }));
    if (!v.trim()) { setReturnStaffSuggestions([]); setShowReturnStaffSug(false); return; }
    const t = v.trim().toLowerCase();
    const m = staffList.filter((s) => s.name.toLowerCase().includes(t)).slice(0, 8);
    setReturnStaffSuggestions(m); setShowReturnStaffSug(m.length > 0);
  };
  const handleReturnStaffSelect = (s) => {
    setReturnForm((f) => ({ ...f, staffName: s.name }));
    setShowReturnStaffSug(false);
  };

  // autocomplete ชื่อยาสำหรับโหมด return
  const handleReturnDrugSearch = (v) => {
    setReturnForm((f) => ({ ...f, drugName: v }));
    if (!v.trim()) { setDrugSuggestions([]); setShowDrugSug(false); return; }
    const t = v.trim().toLowerCase();
    const m = allDrugs.filter((d) => d.name.toLowerCase().includes(t)).slice(0, 8);
    setDrugSuggestions(m); setShowDrugSug(m.length > 0);
  };
  const handleReturnDrugSelect = (d) => {
    setReturnForm((f) => ({ ...f, drugName: d.name }));
    setShowDrugSug(false);
  };

  // จัดการรายการ Lot ในโหมดรับคืนยา
  const updateReturnLot = (index, key, value) =>
    setReturnLots((prev) => prev.map((r, i) => (i === index ? { ...r, [key]: value } : r)));
  const addReturnLot = () => setReturnLots((prev) => [...prev, { ...EMPTY_RETURN_LOT }]);
  const removeReturnLot = (index) =>
    setReturnLots((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  const returnTotalQty = returnLots.reduce((sum, r) => sum + (Number(r.qty) || 0), 0);

  // บันทึกคืนยา — บันทึกทุก Lot ในคำสั่ง insert เดียว (สำเร็จทั้งหมดหรือไม่สำเร็จเลย ไม่มี Lot ตกหล่นครึ่งๆ กลางๆ)
  const handleReturnSubmit = async () => {
    const { drugName, ward, dest, staffName } = returnForm;
    const warn = (title, text) =>
      Swal.fire({ icon: "warning", title, text, timer: 2200, showConfirmButton: false });

    if (!drugName.trim() || !ward || !dest) {
      warn("กรุณากรอกข้อมูลให้ครบ"); return;
    }
    for (let i = 0; i < returnLots.length; i++) {
      const r = returnLots[i];
      const label = returnLots.length > 1 ? ` (Lot ที่ ${i + 1})` : "";
      if (!r.lot.trim()) { warn(`กรุณากรอก Lot Number${label}`); return; }
      const q = Number(r.qty);
      if (!q) { warn(`กรุณากรอกจำนวนที่คืน${label}`); return; }
      if (q <= 0) { warn(`จำนวนต้องมากกว่า 0${label}`); return; }
    }
    const lotKeys = returnLots.map((r) => r.lot.trim().toLowerCase());
    if (new Set(lotKeys).size !== lotKeys.length) {
      warn("มี Lot Number ซ้ำกัน", "ถ้าเป็น Lot เดียวกันให้รวมจำนวนไว้ในแถวเดียว"); return;
    }

    setReturnLoading(true);
    const { data: drugData } = await supabase.from("drugs").select("id").ilike("name", drugName.trim()).maybeSingle();
    if (!drugData) {
      setReturnLoading(false);
      Swal.fire({ icon: "error", title: "ไม่พบยาในระบบ", text: `ไม่พบ "${drugName}"` }); return;
    }
    const wardName = departments.find((d) => d.id === Number(ward))?.name ?? ward;
    const rows = returnLots.map((r) => ({
      drug_id: drugData.id, department_id: Number(dest), lot: r.lot.trim(),
      change_qty: Number(r.qty), reason: "return_from_ward",
      exp_date: r.expDate || null,
      note: `คืนจาก: ${wardName}`, staff_name: staffName.trim() || null,
    }));
    const { error } = await supabase.from("stock_movements").insert(rows);
    setReturnLoading(false);
    if (error) { Swal.fire({ icon: "error", title: "บันทึกไม่สำเร็จ", text: error.message }); return; }
    Swal.fire({
      icon: "success",
      title: "บันทึกคืนยาสำเร็จ",
      text: rows.length > 1 ? `รับคืน ${rows.length} Lot รวม ${returnTotalQty} หน่วย` : undefined,
      timer: 1500,
      showConfirmButton: false,
    });
    setReturnForm({ drugName: "", ward: "", dest: "", staffName: "" });
    setReturnLots([{ ...EMPTY_RETURN_LOT }]);
    if (onSaved) onSaved();
  };

  // เมื่อผู้ใช้กด "แก้ไข" จากประวัติ ให้ดึงข้อมูลรายการนั้นมาแสดงในฟอร์มนี้แทนการเปิด popup
  // เติมค่าตั้งต้นจากรายการเดิม แต่ผู้ใช้แก้ไขได้ทุกช่อง รวมถึงหน่วยงาน/รายการยา/ล็อตด้วย
  useEffect(() => {
    if (!editingRow) return;
    setDepartmentId(editingRow.department_id || "");

    // ดึงวันที่และเวลาจากรายการเดิม (created_at หรือ dispensed_at) เพื่อคงวันที่เดิมเมื่อบันทึกแก้ไข
    // ถ้าไม่มีให้ fallback เป็นวันปัจจุบัน
    const originalTs = editingRow.created_at || editingRow.dispensed_at || null;
    let originalDate = getCurrentDateStr();
    let originalTime = getCurrentTimeStr();
    if (originalTs) {
      const d = new Date(originalTs);
      originalDate = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
      originalTime = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
    }

    setFormData((prev) => ({
      ...prev,
      prefix: editingRow.patient_prefix || "",
      patientName: editingRow.patient_name || "",
      hn: editingRow.patient_hn || "",
      dispenseDate: originalDate,
      dispenseTime: originalTime,
      staff: editingRow.staff_name || "",
      searchDrug: editingRow.drug_name || "",
      drugId: editingRow.drug_id || "",
      lotRowId: "",
      strength: editingRow.strength || "",
      drugType: editingRow.drug_form || editingRow.form || "",
      // ใช้หน่วยนับที่แปลงจาก "รูปแบบยา" ก่อนเสมอ (แม่นยำกว่า editingRow.unit ดิบที่มาจาก DB โดยตรง)
      unit: unitFromForm(editingRow.drug_form || editingRow.form) || editingRow.unit || "",
      lotNumber: editingRow.lot || "",
      quantity: String(Math.abs(editingRow.change_qty ?? 0)),
      mfgDate: formatDate(editingRow.mfg_date),
      expDate: formatDate(editingRow.exp_date),
      mfgDateRaw: editingRow.mfg_date || "",
      expDateRaw: editingRow.exp_date || "",
      maxQuantity: undefined,
    }));
    setShowDropdown(false);
    setShowStaffDropdown(false);
  }, [editingRow]);

  // เมื่อเลือกหน่วยงานแล้ว ค่อยดึงรายการยาที่จ่ายได้ของหน่วยงานนั้น (เรียงหมดอายุก่อน - FIFO)
  useEffect(() => {
    if (departmentId) {
      fetchDrugs(departmentId);
    } else {
      setDrugList([]);
      setFilteredDrugs([]);
    }
  }, [departmentId]);

  const fetchDepartments = async () => {
    try {
      const { data, error } = await supabase
        .from("departments")
        .select("*")
        .order("sort_order", { ascending: true });

      if (error) throw error;
      setDepartments(data || []);
    } catch (error) {
      console.error("Error fetching departments:", error.message);
    }
  };

  const fetchStaff = async () => {
    try {
      const { data, error } = await supabase
        .from("staff")
        .select("*")
        .eq("active", true)
        .order("name", { ascending: true });

      if (error) throw error;
      setStaffList(data || []);
    } catch (error) {
      console.error("Error fetching staff:", error.message);
    }
  };

  // ดึงรายการยาที่จ่ายได้ของหน่วยงานนี้ จาก view v_dispensable_lots
  // (view รวมชื่อยา + ล็อต + สต็อกให้แล้ว) เรียงหมดอายุก่อน (FIFO)
  const fetchDrugs = async (deptId) => {
    setDrugFetchError("");
    try {
      const { data, error } = await supabase
        .from("v_dispensable_lots")
        .select("*")
        .eq("department_id", deptId)
        .gt("quantity", 0)
        .order("exp_date", { ascending: true });

      if (error) throw error;
      setDrugList(data || []);
    } catch (error) {
      console.error("Error fetching drugs:", error.message);
      setDrugList([]);
      setDrugFetchError("ไม่สามารถดึงรายการยาได้: " + error.message);
    }
  };

  // สลับโหมด "จ่ายยาให้ผู้ป่วย" <-> "เติมยาหน่วยงาน"
  // โหมดเติมยา: ล็อกหน่วยงานที่จ่ายเป็น AVDC (ต้นทางเดียว) และล้างข้อมูลผู้ป่วย/หน่วยงานปลายทางเดิมทิ้ง
  const handleModeChange = (nextMode) => {
    if (nextMode === mode) return;
    setMode(nextMode);
    setDestDepartmentId("");
    setCart([]); // ตะกร้าใช้เฉพาะโหมดจ่ายยาปกติ สลับโหมดแล้วต้องล้างทิ้ง
    setFormData((prev) => ({
      ...prev,
      prefix: "",
      patientName: "",
      hn: "",
      searchDrug: "",
      drugId: "",
      lotRowId: "",
      strength: "",
      drugType: "",
      unit: "",
      lotNumber: "",
      mfgDate: "",
      expDate: "",
      mfgDateRaw: "",
      expDateRaw: "",
      maxQuantity: undefined,
    }));
    setFilteredDrugs([]);
    setShowDropdown(false);

    if (nextMode === "replenish" && homeDepartment) {
      setDepartmentId(homeDepartment.id);
    } else {
      setDepartmentId("");
    }
  };

  const handleDepartmentChange = (e) => {
    const nextDepartmentId = e.target.value;
    setDepartmentId(nextDepartmentId);
    // ถ้าปลายทางที่เลือกไว้ดันตรงกับต้นทางใหม่พอดี (เช่นสลับ Phar-OPD <-> Phar-IPD ไปมา) ให้ล้างปลายทางทิ้ง
    // กันไม่ให้เลือกหน่วยงานเดียวกันทั้งต้นทางและปลายทาง
    setDestDepartmentId((prevDest) => (String(prevDest) === String(nextDepartmentId) ? "" : prevDest));
    // เปลี่ยนหน่วยงานแล้ว ต้องล้างยาที่เคยเลือกไว้ เพราะสต็อก/ล็อตผูกกับหน่วยงานเดิม
    setFormData((prev) => ({
      ...prev,
      searchDrug: "",
      drugId: "",
      lotRowId: "",
      strength: "",
      drugType: "",
      unit: "",
      lotNumber: "",
      mfgDate: "",
      expDate: "",
      mfgDateRaw: "",
      expDateRaw: "",
      maxQuantity: undefined,
    }));
    setFilteredDrugs([]);
    setShowDropdown(false);
  };

  const handleSearchStaffChange = (e) => {
    const value = e.target.value;
    setFormData((prev) => ({ ...prev, staff: value }));
    setStaffHighlightIndex(-1);

    if (value.trim() === "") {
      setFilteredStaff([]);
      setShowStaffDropdown(false);
      return;
    }

    const filtered = staffList.filter((s) =>
      s.name.toLowerCase().includes(value.toLowerCase())
    );
    setFilteredStaff(filtered);
    setShowStaffDropdown(true);
  };

  const handleSelectStaff = (staffMember) => {
    setFormData((prev) => ({ ...prev, staff: staffMember.name }));
    setShowStaffDropdown(false);
    setStaffHighlightIndex(-1);
  };

  // เลื่อนเลือกรายชื่อผู้จ่ายด้วยลูกศร ขึ้น/ลง และยืนยันด้วย Enter
  const handleStaffKeyDown = (e) => {
    if (!showStaffDropdown || filteredStaff.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setStaffHighlightIndex((prev) => (prev + 1) % filteredStaff.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setStaffHighlightIndex((prev) => (prev - 1 + filteredStaff.length) % filteredStaff.length);
    } else if (e.key === "Enter") {
      if (staffHighlightIndex >= 0 && staffHighlightIndex < filteredStaff.length) {
        e.preventDefault();
        handleSelectStaff(filteredStaff[staffHighlightIndex]);
      }
    } else if (e.key === "Escape") {
      setShowStaffDropdown(false);
    }
  };

  const handleSearchDrugChange = (e) => {
    const value = e.target.value;
    setFormData((prev) => ({ ...prev, searchDrug: value }));
    setDrugHighlightIndex(-1);

    if (value.trim() === "") {
      setFilteredDrugs([]);
      setShowDropdown(false);
      return;
    }

    const filtered = drugList.filter((drug) =>
      drug.drug_name.toLowerCase().includes(value.toLowerCase())
    );
    setFilteredDrugs(filtered);
    setShowDropdown(true);
  };

  const handleSelectDrug = (drug) => {
    setFormData((prev) => ({
      ...prev,
      searchDrug: drug.drug_name,
      drugId: drug.drug_id,
      lotRowId: drug.lot_row_id,
      strength: drug.strength || "",
      drugType: drug.form || "",
      // ใช้หน่วยนับที่แปลงจาก "รูปแบบยา" ก่อนเสมอ (แม่นยำกว่า) แล้วค่อย fallback ไปที่ drug.unit ดิบจาก DB
      unit: unitFromForm(drug.form) || drug.unit || "",
      lotNumber: drug.lot || "",
      mfgDate: formatDate(drug.mfg_date),
      expDate: formatDate(drug.exp_date),
      mfgDateRaw: drug.mfg_date || "",
      expDateRaw: drug.exp_date || "",
      maxQuantity: drug.quantity,
      // ราคาต่อหน่วยของ "ล็อตนี้" ณ ตอนรับเข้า (แช่แข็งราคาไว้ตอนจ่ายจริง ไม่ใช้ราคาปัจจุบันย้อนหลัง
      // เพราะแต่ละล็อตอาจซื้อมาคนละราคา) — รอ view v_dispensable_lots เพิ่มคอลัมน์นี้ก่อนถึงจะมีค่าจริง
      unitPrice: drug.unit_price ?? null,
    }));
    setShowDropdown(false);
    setDrugHighlightIndex(-1);
  };

  // เลื่อนเลือกรายการยาด้วยลูกศร ขึ้น/ลง และยืนยันด้วย Enter
  const handleDrugKeyDown = (e) => {
    if (!showDropdown || filteredDrugs.length === 0) return;

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setDrugHighlightIndex((prev) => (prev + 1) % filteredDrugs.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setDrugHighlightIndex((prev) => (prev - 1 + filteredDrugs.length) % filteredDrugs.length);
    } else if (e.key === "Enter") {
      if (drugHighlightIndex >= 0 && drugHighlightIndex < filteredDrugs.length) {
        e.preventDefault();
        handleSelectDrug(filteredDrugs[drugHighlightIndex]);
      }
    } else if (e.key === "Escape") {
      setShowDropdown(false);
    }
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "";
    const [year, month, day] = dateStr.split("-");
    return `${day}/${month}/${parseInt(year) + 543}`; // แสดงเป็น พ.ศ. ตามดีไซน์
  };

  // ล็อตที่ยังไม่มีเลข Lot จริง หรือไม่มีวันหมดอายุ (เช่นค่าเริ่มต้น "INITIAL" ตอนตั้งระบบ)
  // ถือว่าข้อมูลยังไม่สมบูรณ์ ควรเตือนก่อนจ่ายยา
  const isLotDataIncomplete =
    !!formData.drugId &&
    (!formData.lotNumber ||
      formData.lotNumber.trim().toUpperCase() === "INITIAL" ||
      !formData.expDateRaw);

  const resetForm = () => {
    setFormData({
      prefix: "",
      patientName: "",
      hn: "",
      dispenseDate: getCurrentDateStr(),
      dispenseTime: getCurrentTimeStr(),
      staff: "",
      searchDrug: "",
      drugId: "",
      lotRowId: "",
      strength: "",
      drugType: "",
      unit: "",
      lotNumber: "",
      quantity: "",
      mfgDate: "",
      expDate: "",
      mfgDateRaw: "",
      expDateRaw: "",
      maxQuantity: undefined,
    });
    setCart([]);
  };

  const handleCancelEdit = () => {
    resetForm();
    if (onCancelEdit) onCancelEdit();
  };

  // เพิ่มยาที่เลือกอยู่ในฟอร์มลงตะกร้า แล้วล้างช่องเลือกยาให้พร้อมเลือกตัวถัดไปทันที
  const addToCart = () => {
    if (!formData.drugId || !formData.lotRowId) {
      alert("กรุณาเลือกรายการยาก่อนเพิ่มลงตะกร้า");
      return;
    }
    const qty = parseInt(formData.quantity);
    if (!qty || qty <= 0) {
      alert("กรุณาระบุจำนวนที่จ่ายให้ถูกต้อง");
      return;
    }
    // ไม่บล็อกเมื่อ qty > maxQuantity อีกต่อไป
    // เพราะระบบจะ Auto-Split ข้าม Lot (FEFO) ให้อัตโนมัติตอนกดบันทึก

    setCart((prev) => {
      // กันการเพิ่มล็อตเดียวกันซ้ำ — ถ้ามีอยู่แล้วในตะกร้าให้รวมจำนวนแทนที่จะเพิ่มแถวใหม่
      const existingIdx = prev.findIndex((it) => it.lotRowId === formData.lotRowId);
      if (existingIdx >= 0) {
        const newQty = prev[existingIdx].quantity + qty;
        const merged = [...prev];
        merged[existingIdx] = { ...merged[existingIdx], quantity: newQty };
        return merged;
      }
      return [
        ...prev,
        {
          drugId: formData.drugId,
          lotRowId: formData.lotRowId,
          drugName: formData.searchDrug,
          strength: formData.strength,
          drugType: formData.drugType,
          unit: formData.unit,
          lotNumber: formData.lotNumber,
          mfgDateRaw: formData.mfgDateRaw,
          expDateRaw: formData.expDateRaw,
          mfgDate: formData.mfgDate,
          expDate: formData.expDate,
          quantity: qty,
          maxQuantity: formData.maxQuantity,
          unitPrice: formData.unitPrice,
        },
      ];
    });

    // ล้างเฉพาะช่องเลือกยา เตรียมพร้อมให้เลือกยาตัวถัดไปทันที
    setFormData((prev) => ({
      ...prev,
      searchDrug: "",
      drugId: "",
      lotRowId: "",
      strength: "",
      drugType: "",
      unit: "",
      lotNumber: "",
      quantity: "",
      mfgDate: "",
      expDate: "",
      mfgDateRaw: "",
      expDateRaw: "",
      maxQuantity: undefined,
      unitPrice: null,
    }));
  };

  const removeFromCart = (lotRowId) => {
    setCart((prev) => prev.filter((it) => it.lotRowId !== lotRowId));
  };

  // ดึงรายการยาที่อยู่ในตะกร้ากลับมาแสดงในฟอร์มด้านบน เพื่อแก้ไขจำนวน (หรือค่าอื่น) แล้วกด
  // "เพิ่มลงตะกร้า" ใหม่อีกครั้ง — ระหว่างที่แก้ไข รายการนี้จะถูกดึงออกจากตะกร้าไปก่อนชั่วคราว
  // กันไม่ให้ค้างซ้ำ 2 รายการถ้าผู้ใช้ยังไม่กดเพิ่มกลับ (เผื่อสลับยาอื่นแทน ก็แค่หายไปจากตะกร้าเฉยๆ ไม่ได้เสียข้อมูลจริง เพราะยังไม่บันทึกลง DB)
  const editCartItem = (item) => {
    setFormData((prev) => ({
      ...prev,
      searchDrug: item.drugName,
      drugId: item.drugId,
      lotRowId: item.lotRowId,
      strength: item.strength,
      drugType: item.drugType,
      unit: item.unit,
      lotNumber: item.lotNumber,
      mfgDate: item.mfgDate,
      expDate: item.expDate,
      mfgDateRaw: item.mfgDateRaw,
      expDateRaw: item.expDateRaw,
      quantity: String(item.quantity),
      maxQuantity: item.maxQuantity,
      unitPrice: item.unitPrice,
    }));
    removeFromCart(item.lotRowId);
  };

  // Supabase Edge Function สำหรับส่งแจ้งเตือน LINE + Telegram
  // (เปลี่ยนจาก Google Apps Script แล้ว — รองรับ CORS + ดูผลลัพธ์ได้จริง)
  const NOTIFY_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/notify`;

  const notifyLine = async (text) => {
    try {
      const res = await fetch(NOTIFY_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        },
        body: JSON.stringify({ message: text }),
      });
      const result = await res.json();
      if (!result.success) {
        console.warn("แจ้งเตือนบางช่องทางไม่สำเร็จ:", result);
      }
    } catch (err) {
      console.error("แจ้งเตือนไม่สำเร็จ:", err.message);
    }
  };

  // สร้างข้อความสรุปรายการจ่ายยา สำหรับส่งเข้ากลุ่มไลน์ (รูปแบบเดียวกับระบบเดิม)
  const buildDispenseMessage = (qty, remainingStock) => {
    const deptName = departments.find((d) => String(d.id) === String(departmentId))?.name || "-";
    const lines = [
      "📢 บันทึกจ่ายยาใหม่! 💊",
      "------------------------------",
      `🏥 หน่วยงาน: ${deptName}`,
      `👤 ผู้ป่วย: ${formData.prefix}${formData.patientName || "-"}`,
      `🆔 HN: ${formData.hn || "-"}`,
      "------------------------------",
      "รายการยา:",
      `🔹 ${formData.searchDrug || "-"}${formData.strength ? ` (${formData.strength})` : ""}`,
      `📦 รูปแบบ: ${formData.drugType || "-"}`,
      `🔢 จำนวนจ่าย: ${qty} ${formData.unit || ""}`,
    ];
    if (remainingStock !== undefined && remainingStock !== null) {
      lines.push(`📦 คงเหลือในคลัง: ${remainingStock} ${formData.unit || ""}`);
    }
    lines.push(
      `🏷️ Lot: ${formData.lotNumber || "-"}`,
      `📅 EXP: ${formData.expDate || "-"}`,
      "------------------------------",
      `👤 ผู้บันทึก: ${formData.staff || "-"}`
    );
    return lines.join("\n");
  };

  // สร้างข้อความสรุปรายการจ่ายยา "หลายรายการ" สำหรับส่งเข้ากลุ่มไลน์ (ใช้แทน buildDispenseMessage เดิม
  // ซึ่งรองรับแค่ 1 รายการ) — วนลูปแสดงทุกยาที่จ่ายในครั้งนี้ต่อจากข้อมูลผู้ป่วย
  const buildMultiDispenseMessage = (items) => {
    const deptName = departments.find((d) => String(d.id) === String(departmentId))?.name || "-";
    const lines = [
      "📢 บันทึกจ่ายยาใหม่! 💊",
      "------------------------------",
      `🏥 หน่วยงาน: ${deptName}`,
      `👤 ผู้ป่วย: ${formData.prefix}${formData.patientName || "-"}`,
      `🆔 HN: ${formData.hn || "-"}`,
      "------------------------------",
      `รายการยา (${items.length} รายการ):`,
    ];
    items.forEach((item, index) => {
      if (items.length > 1) lines.push(`--- รายการที่ ${index + 1} ---`);
      lines.push(
        `🔹 ${item.drugName || "-"}${item.strength ? ` (${item.strength})` : ""}`,
        `📦 รูปแบบ: ${item.drugType || "-"}`,
        `🔢 จำนวนจ่าย: ${item.quantity} ${item.unit || ""}`,
        `📦 คงเหลือในคลัง: ${item.remainingStock ?? "-"} ${item.unit || ""}`,
        `🏷️ Lot: ${item.lotNumber || "-"}`,
        `📅 EXP: ${item.expDate || "-"}`
      );
      // ยาตัวนี้ยังมีหลาย Lot ในคลัง → แจ้งทุก Lot ที่เหลือ พร้อมยอดรวม
      if (item.allLots && item.allLots.length > 1) {
        const total = item.allLots.reduce((sum, l) => sum + (l.quantity || 0), 0);
        lines.push(`📚 คงเหลือทุก Lot (${item.allLots.length} Lot) รวม ${total} ${item.unit || ""}:`);
        item.allLots.forEach((l) => {
          lines.push(`   • Lot ${l.lot || "-"} | EXP ${l.expDate || "-"} | ${l.quantity} ${item.unit || ""}`);
        });
      }
    });
    lines.push(
      "------------------------------",
      `👤 ผู้บันทึก: ${formData.staff || "-"}`
    );
    return lines.join("\n");
  };

  // สร้างข้อความสรุปการเติมยาหน่วยงาน สำหรับส่งเข้ากลุ่มไลน์
  const buildReplenishMessage = (qty, destDeptName, remainingAtAvdc, lotLines = []) => {
    const sourceDeptName = departments.find((d) => String(d.id) === String(departmentId))?.name || "ศูนย์ AVDC (Phar-OPD)";
    const lines = [
      "📦 เติมยาหน่วยงาน! 🔄",
      "------------------------------",
      `🏥 จาก: ${sourceDeptName}`,
      `🏥 ถึง: ${destDeptName}`,
      "------------------------------",
      "รายการยา:",
      `🔹 ${formData.searchDrug || "-"}${formData.strength ? ` (${formData.strength})` : ""}`,
      `📦 รูปแบบ: ${formData.drugType || "-"}`,
      `🔢 จำนวนที่เติม: ${qty} ${formData.unit || ""}`,
    ];
    if (remainingAtAvdc !== undefined && remainingAtAvdc !== null) {
      lines.push(`📦 คงเหลือที่ AVDC: ${remainingAtAvdc} ${formData.unit || ""}`);
    }
    if (lotLines.length > 1) {
      // เติมข้ามหลาย Lot: แสดงทุก Lot ที่ถูกใช้ พร้อมจำนวนและวันหมดอายุ
      lotLines.forEach((l) => {
        lines.push(`🏷️ Lot ${l.lot || "-"} (EXP ${l.expDate || "-"}): ${l.qty} ${formData.unit || ""}`);
      });
      lines.push(
        "------------------------------",
        `👤 ผู้บันทึก: ${formData.staff || "-"}`
      );
    } else {
      lines.push(
        `🏷️ Lot: ${lotLines[0]?.lot || formData.lotNumber || "-"}`,
        `📅 EXP: ${lotLines[0]?.expDate || formData.expDate || "-"}`,
        "------------------------------",
        `👤 ผู้บันทึก: ${formData.staff || "-"}`
      );
    }
    return lines.join("\n");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    // โหมดแก้ไขรายการเดิม (มาจากการกดปุ่มแก้ไขในประวัติ) — แก้ไขได้ทั้งยา/ล็อต/หน่วยงาน/ผู้ป่วย/จำนวน/ผู้จ่าย
    // บันทึกผ่าน updateDispense (insert รายการใหม่ตามข้อมูลล่าสุดในฟอร์ม + ลบรายการเดิม)
    if (isEditMode) {
      if (
        !departmentId ||
        !formData.patientName ||
        !formData.hn ||
        !formData.staff ||
        !formData.drugId ||
        !formData.quantity
      ) {
        alert("กรุณากรอกข้อมูลสำคัญให้ครบถ้วน (หน่วยงาน, ผู้ป่วย, HN, ผู้จ่าย, รายการยา, จำนวน)");
        return;
      }

      const editQty = parseInt(formData.quantity);
      if (editQty <= 0) {
        alert("จำนวนที่จ่ายต้องมากกว่า 0");
        return;
      }

      // เช็คสต็อกคงเหลือเฉพาะกรณีที่เลือกล็อตใหม่ (มี maxQuantity จากล็อตที่เพิ่งเลือก)
      // ถ้าไม่ได้เปลี่ยนยา/ล็อตเลย (ยังเป็นค่าจากรายการเดิม) จะไม่มี maxQuantity ให้เช็ค เหมือนพฤติกรรมเดิม
      if (formData.maxQuantity !== undefined && editQty > formData.maxQuantity) {
        alert(`ยอดสต็อกไม่พอจ่าย (คงเหลือ: ${formData.maxQuantity})`);
        return;
      }

      const confirmResult = await Swal.fire({
        ...swalBase,
        icon: "question",
        title: "ยืนยันการแก้ไขรายการนี้?",
        text: "ระบบจะบันทึกรายการใหม่แทนรายการเดิม และปรับยอดสต็อกให้อัตโนมัติ",
        showCancelButton: true,
        confirmButtonText: "บันทึกการแก้ไข",
        cancelButtonText: "ยกเลิก",
        reverseButtons: true,
      });
      if (!confirmResult.isConfirmed) return;

      setLoading(true);

      // สร้าง ISO timestamp จากวันที่/เวลาในฟอร์ม เพื่อให้ผู้ใช้แก้ไขวันที่-เวลาจ่ายยาได้
      // ใช้ค่าจาก formData.dispenseDate + dispenseTime (ซึ่งโหลดมาจากรายการเดิมตอนเปิดฟอร์ม
      // และผู้ใช้สามารถแก้ไขได้) ไม่ใช้ editingRow.created_at ตรง ๆ เพื่อให้รองรับการแก้วันที่ด้วย
      let createdAtFromForm = null;
      if (formData.dispenseDate && formData.dispenseTime) {
        // รวม date + time เป็น ISO string โดยใช้ timezone ของเครื่องผู้ใช้
        createdAtFromForm = new Date(`${formData.dispenseDate}T${formData.dispenseTime}:00`).toISOString();
      } else {
        // fallback: ใช้ created_at เดิมจาก DB ถ้าฟอร์มไม่มีค่า
        createdAtFromForm = editingRow.created_at || editingRow.dispensed_at || null;
      }
      // DEBUG: ลบบรรทัดนี้ทิ้งได้หลังแก้ปัญหาเสร็จ
      console.log("[DEBUG] formData.dispenseDate:", formData.dispenseDate, "formData.dispenseTime:", formData.dispenseTime, "=> createdAtFromForm:", createdAtFromForm);

      const payload = {
        drug_id: formData.drugId,
        department_id: departmentId,
        lot: formData.lotNumber,
        lot_row_id: formData.lotRowId || editingRow.lot_row_id || null,
        mfg_date: formData.mfgDateRaw || null,
        exp_date: formData.expDateRaw || null,
        note: editingRow.note,
        change_qty: -editQty,
        patient_prefix: formData.prefix,
        patient_name: formData.patientName,
        patient_hn: formData.hn,
        staff_name: formData.staff,
        // ส่งวันที่-เวลาจากฟอร์ม (ที่ผู้ใช้อาจแก้ไขแล้ว) ให้ updateDispense นำไป patch ผ่าน RPC
        ...(createdAtFromForm ? { created_at: createdAtFromForm } : {}),
        // ถ้าไม่ได้เปลี่ยนล็อต (ไม่มี unitPrice ใหม่จากการเลือกยาใหม่) ให้คงราคาเดิมของรายการนี้ไว้ ไม่ล้างเป็น null
        unit_price: formData.unitPrice ?? editingRow.unit_price ?? null,
      };

      const { error } = await updateDispense(editingRow.id, payload);
      setLoading(false);

      if (error) {
        Swal.fire({ ...swalBase, icon: "error", title: "แก้ไขไม่สำเร็จ", text: error.message });
        return;
      }

      Swal.fire({ ...swalBase, icon: "success", title: "แก้ไขรายการแล้ว", timer: 1500, showConfirmButton: false });
      notifyLine(`✏️ แก้ไขรายการ\n${buildDispenseMessage(editQty)}`);
      resetForm();
      if (onCancelEdit) onCancelEdit();
      if (onSaved) onSaved();
      return;
    }

    // โหมดเติมยาหน่วยงาน: ตัดสต็อกจาก AVDC (ต้นทาง) แล้วบวกเข้าล็อตของหน่วยงานปลายทาง
    if (mode === "replenish") {
      if (
        !departmentId ||
        !destDepartmentId ||
        !formData.staff ||
        !formData.lotRowId ||
        !formData.quantity
      ) {
        alert("กรุณากรอกข้อมูลสำคัญให้ครบถ้วน (หน่วยงานปลายทาง, ผู้บันทึก, รายการยา, จำนวน)");
        return;
      }

      const replenishQty = parseInt(formData.quantity);
      if (replenishQty <= 0) {
        alert("จำนวนที่เติมต้องมากกว่า 0");
        return;
      }

      const destDeptName = departments.find((d) => String(d.id) === String(destDepartmentId))?.name || "-";

      // รหัสจับคู่ระหว่างแถว replenish_out (AVDC) กับ replenish_in (หน่วยงานปลายทาง) ของการเติมยาครั้งนี้
      // ใช้ตอนกด "ยกเลิกการเติมยา" ในหน้าประวัติ เพื่อลบทั้งคู่พร้อมกันแบบแม่นยำ 100%
      // เติมข้ามหลาย Lot ก็ใช้รหัสเดียวกันทุก Lot → กดยกเลิกครั้งเดียวคืนสต็อกครบทุก Lot
      const transferGroupId = crypto.randomUUID();

      setLoading(true);
      try {
        // 0. วางแผนว่าจะเติมจาก Lot ไหนบ้าง (Auto Multi-Lot, FEFO)
        // - สต็อกใน Lot ที่เลือกพอ → เติมจาก Lot นั้น Lot เดียวเหมือนเดิม
        // - ไม่พอ → ใช้ Lot ที่เลือกก่อน แล้วดึง Lot อื่นของยาเดียวกันที่ AVDC เรียงหมดอายุก่อน มาเติมจนครบ
        let plan = [
          {
            lotRowId: formData.lotRowId,
            lot: formData.lotNumber,
            mfgDateRaw: formData.mfgDateRaw || null,
            expDateRaw: formData.expDateRaw || null,
            unitPrice: formData.unitPrice,
            qty: replenishQty,
          },
        ];
        let totalAvailable = formData.maxQuantity;

        if (replenishQty > formData.maxQuantity) {
          const { data: otherLots, error: lotErr } = await supabase
            .from("v_dispensable_lots")
            .select("lot_row_id, lot, quantity, mfg_date, exp_date, unit_price")
            .eq("department_id", departmentId)
            .eq("drug_id", formData.drugId)
            .gt("quantity", 0)
            .neq("lot_row_id", formData.lotRowId)
            .order("exp_date", { ascending: true, nullsFirst: false });
          if (lotErr) throw lotErr;

          totalAvailable =
            (formData.maxQuantity > 0 ? formData.maxQuantity : 0) +
            (otherLots || []).reduce((sum, l) => sum + (l.quantity || 0), 0);
          if (totalAvailable < replenishQty) {
            throw new Error(
              `ยอดสต็อกรวมทุก Lot ที่ AVDC ไม่เพียงพอ (ต้องการ ${replenishQty} แต่มีทั้งหมด ${totalAvailable})`
            );
          }

          plan = [];
          let remaining = replenishQty;
          if (formData.maxQuantity > 0) {
            plan.push({
              lotRowId: formData.lotRowId,
              lot: formData.lotNumber,
              mfgDateRaw: formData.mfgDateRaw || null,
              expDateRaw: formData.expDateRaw || null,
              unitPrice: formData.unitPrice,
              qty: formData.maxQuantity,
            });
            remaining -= formData.maxQuantity;
          }
          for (const l of otherLots || []) {
            if (remaining <= 0) break;
            const take = Math.min(l.quantity, remaining);
            plan.push({
              lotRowId: l.lot_row_id,
              lot: l.lot,
              mfgDateRaw: l.mfg_date || null,
              expDateRaw: l.exp_date || null,
              unitPrice: l.unit_price ?? null,
              qty: take,
            });
            remaining -= take;
          }
        }

        // ใช้แค่โชว์ในข้อความแจ้งเตือน: คงเหลือที่ AVDC หลังเติม
        const newSourceQty = totalAvailable - replenishQty;

        // วนเติมทีละ Lot ตามแผน
        for (const line of plan) {
          // 1. บันทึกประวัติฝั่งตัดออกจาก AVDC ลง stock_movements
          // หักสต็อกล็อตต้นทางที่ AVDC ทำโดย trigger `trg_apply_stock_movement` อัตโนมัติ (ไม่ต้อง .update() drug_lots เอง)
          const { error: outError } = await supabase.from("stock_movements").insert([
            {
              drug_id: formData.drugId,
              department_id: departmentId,
              change_qty: -line.qty,
              reason: "replenish_out",
              note: `เติมให้ ${destDeptName}`,
              staff_name: formData.staff,
              lot: line.lot,
              lot_row_id: line.lotRowId,
              mfg_date: line.mfgDateRaw,
              exp_date: line.expDateRaw,
              transfer_group_id: transferGroupId,
              // ราคาต่อหน่วยของล็อตนี้ (จากคลังยา) พาไปด้วย เพื่อไม่ให้ราคาหายตอนโอนย้ายหน่วยงาน
              unit_price: line.unitPrice,
            },
          ]);
          if (outError) throw outError;

          // 2. หาล็อตเดิมที่หน่วยงานปลายทาง (ยา+เลขล็อตเดียวกัน)
          // ถ้ามีอยู่แล้ว trigger จะบวกให้จากขั้นตอนที่ 3 / ถ้ายังไม่มีต้องสร้างล็อตใหม่ quantity = 0 ไว้ก่อน
          // (ห้ามตั้งเป็นจำนวนที่เติมตรงนี้ เพราะ trigger จะบวกทับให้อีกที กลายเป็นบวกซ้ำ 2 เท่า)
          const { data: existingLot, error: findError } = await supabase
            .from("drug_lots")
            .select("id, quantity")
            .eq("drug_id", formData.drugId)
            .eq("department_id", destDepartmentId)
            .eq("lot", line.lot)
            .maybeSingle();
          if (findError) throw findError;

          let destLotRowId = null;
          if (existingLot) {
            destLotRowId = existingLot.id;
          } else {
            const { data: newLot, error: destInsertError } = await supabase
              .from("drug_lots")
              .insert([
                {
                  drug_id: formData.drugId,
                  department_id: destDepartmentId,
                  lot: line.lot,
                  mfg_date: line.mfgDateRaw,
                  exp_date: line.expDateRaw,
                  quantity: 0,
                },
              ])
              .select()
              .single();
            if (destInsertError) throw destInsertError;
            destLotRowId = newLot?.id || null;
          }

          // 3. บันทึกประวัติฝั่งรับเข้าที่หน่วยงานปลายทาง
          const { error: inError } = await supabase.from("stock_movements").insert([
            {
              drug_id: formData.drugId,
              department_id: destDepartmentId,
              change_qty: line.qty,
              reason: "replenish_in",
              note: "รับเติมจากศูนย์ AVDC",
              staff_name: formData.staff,
              lot: line.lot,
              lot_row_id: destLotRowId,
              mfg_date: line.mfgDateRaw,
              exp_date: line.expDateRaw,
              transfer_group_id: transferGroupId,
              unit_price: line.unitPrice,
            },
          ]);
          if (inError) throw inError;
        }

        // 5. แดชบอร์ด (v_dashboard_grid) จะแสดงยาของหน่วยงานหนึ่ง ๆ ได้ก็ต่อเมื่อมีแถว drug_targets
        // (department_id, drug_id) อยู่แล้วเท่านั้น — ถ้าหน่วยงานปลายทางไม่เคยมียานี้ในรายการเป้าหมายมาก่อน
        // การเติมยาจะบันทึกสำเร็จ แต่ตัวเลขจะไม่ขึ้นในตาราง "ยาที่มีในหน่วยงาน" ของแดชบอร์ดเลย
        // จึงต้องสร้างแถวเปล่าให้อัตโนมัติเหมือนที่ทำไว้แล้วในโหมดจ่ายยา (useDispense.js) และรับยาเข้าคลัง (useWarehouse.js)
        const { data: existingTarget } = await supabase
          .from("drug_targets")
          .select("id")
          .eq("department_id", destDepartmentId)
          .eq("drug_id", formData.drugId)
          .maybeSingle();

        if (!existingTarget) {
          await supabase.from("drug_targets").insert({
            department_id: destDepartmentId,
            drug_id: formData.drugId,
            min_qty: null,
            max_qty: null,
          });
        }

        Swal.fire({
          ...swalBase,
          icon: "success",
          title: "เติมยาสำเร็จ",
          text: `เติมยาให้ ${destDeptName} เรียบร้อยแล้ว${plan.length > 1 ? ` (ดึงจาก ${plan.length} Lot ตามลำดับวันหมดอายุ)` : ""}`,
          timer: 1500,
          showConfirmButton: false,
        });
        notifyLine(
          buildReplenishMessage(
            replenishQty,
            destDeptName,
            newSourceQty,
            plan.map((l) => ({ lot: l.lot, expDate: formatDate(l.expDateRaw), qty: l.qty }))
          )
        );

        resetForm();
        fetchDrugs(departmentId);
        if (onSaved) onSaved();
      } catch (error) {
        console.error("Error replenishing drug:", error.message);
        alert("ล้มเหลว: " + error.message);
      } finally {
        setLoading(false);
      }
      return;
    }

    // โหมดจ่ายยาให้ผู้ป่วย (ปกติ) — รองรับจ่ายได้หลายรายการยาในการบันทึกครั้งเดียวผ่าน "ตะกร้า"
    // ถ้ายังไม่ได้กด "เพิ่มลงตะกร้า" แต่กรอกยาไว้ในฟอร์มครบแล้ว ให้ถือว่าเป็นรายการเดียวและจ่ายไปเลย
    // (ไม่บังคับต้องกดเพิ่มตะกร้าเสมอไป เผื่อกรณีจ่ายแค่ยาตัวเดียว)
    let itemsToSubmit = cart;
    if (itemsToSubmit.length === 0 && formData.drugId && formData.lotRowId && formData.quantity) {
      itemsToSubmit = [
        {
          drugId: formData.drugId,
          lotRowId: formData.lotRowId,
          drugName: formData.searchDrug,
          strength: formData.strength,
          drugType: formData.drugType,
          unit: formData.unit,
          lotNumber: formData.lotNumber,
          mfgDateRaw: formData.mfgDateRaw,
          expDateRaw: formData.expDateRaw,
          mfgDate: formData.mfgDate,
          expDate: formData.expDate,
          quantity: parseInt(formData.quantity),
          maxQuantity: formData.maxQuantity,
          unitPrice: formData.unitPrice,
        },
      ];
    }

    if (
      !departmentId ||
      !formData.patientName ||
      !formData.hn ||
      !formData.staff ||
      itemsToSubmit.length === 0
    ) {
      alert("กรุณากรอกข้อมูลสำคัญให้ครบถ้วน (หน่วยงาน, ผู้ป่วย, HN, ผู้จ่าย, รายการยาอย่างน้อย 1 รายการ)");
      return;
    }

    // ตรวจสอบจำนวนของทุกรายการในตะกร้าอีกครั้งก่อนบันทึกจริง
    for (const item of itemsToSubmit) {
      if (!item.quantity || item.quantity <= 0) {
        alert(`จำนวนที่จ่ายของ "${item.drugName}" ต้องมากกว่า 0`);
        return;
      }
    }

    setLoading(true);

    try {
      // ---------------------------------------------------------------
      // Multi-Lot Auto-Split (FEFO)
      // ถ้าจำนวนที่จ่ายของรายการใดเกินสต็อกใน Lot ที่เลือก
      // ระบบจะดึง Lot ถัดไป (เรียงหมดอายุก่อน) มาเติมให้ครบอัตโนมัติ
      // ---------------------------------------------------------------
      const resolvedRows = []; // แถวสำหรับ insert จริง (อาจมากกว่า itemsToSubmit)

      for (const item of itemsToSubmit) {
        const needed = item.quantity;
        const lotStock = item.maxQuantity; // สต็อกของ Lot ที่ผู้ใช้เลือก

        if (lotStock === undefined || needed <= lotStock) {
          // สต็อกพอใน Lot เดียว → ใช้ตามปกติ
          resolvedRows.push({
            drugId: item.drugId,
            lotRowId: item.lotRowId,
            lotNumber: item.lotNumber,
            mfgDateRaw: item.mfgDateRaw,
            expDateRaw: item.expDateRaw,
            expDate: item.expDate,
            drugName: item.drugName,
            strength: item.strength,
            drugType: item.drugType,
            unit: item.unit,
            unitPrice: item.unitPrice,
            quantity: needed,
          });
        } else {
          // สต็อกไม่พอใน Lot ที่เลือก → ดึง Lot อื่นของยาเดียวกันมาเสริม (FEFO)
          const { data: allLots, error: lotErr } = await supabase
            .from("v_dispensable_lots")
            .select("lot_row_id, lot, quantity, mfg_date, exp_date, unit_price")
            .eq("department_id", departmentId)
            .eq("drug_id", item.drugId)
            .gt("quantity", 0)
            .order("exp_date", { ascending: true, nullsFirst: false });

          if (lotErr) throw lotErr;

          const totalAvail = (allLots || []).reduce((s, l) => s + l.quantity, 0);
          if (totalAvail < needed) {
            throw new Error(
              `ยอดสต็อกรวมทุก Lot ของ "${item.drugName}" ไม่เพียงพอ\n` +
              `ต้องการ: ${needed}  |  มีทั้งหมด: ${totalAvail}`
            );
          }

          let remaining = needed;
          for (const lotRow of allLots || []) {
            if (remaining <= 0) break;
            const take = Math.min(lotRow.quantity, remaining);
            resolvedRows.push({
              drugId: item.drugId,
              lotRowId: lotRow.lot_row_id,
              lotNumber: lotRow.lot,
              mfgDateRaw: lotRow.mfg_date || "",
              expDateRaw: lotRow.exp_date || "",
              expDate: formatDate(lotRow.exp_date),
              drugName: item.drugName,
              strength: item.strength,
              drugType: item.drugType,
              unit: item.unit,
              unitPrice: lotRow.unit_price ?? item.unitPrice,
              quantity: take,
            });
            remaining -= take;
          }
        }
      }

      // ใช้ batch_group_id ร่วมกันทุกแถว เพื่อให้ประวัติรวมเป็นการ์ดเดียว
      const batchGroupId = resolvedRows.length > 1 ? crypto.randomUUID() : null;

      // 1. บันทึก stock_movements ทุกแถวพร้อมกัน (batch insert)
      const rows = resolvedRows.map((item) => ({
        drug_id: item.drugId,
        department_id: departmentId,
        change_qty: -item.quantity,
        reason: "dispense",
        note: null,
        staff_name: formData.staff,
        lot: item.lotNumber,
        lot_row_id: item.lotRowId,
        mfg_date: item.mfgDateRaw || null,
        exp_date: item.expDateRaw || null,
        patient_prefix: formData.prefix,
        patient_name: formData.patientName,
        patient_hn: formData.hn,
        unit_price: item.unitPrice,
        batch_group_id: batchGroupId,
      }));

      const { error: insertError } = await supabase.from("stock_movements").insert(rows);
      if (insertError) throw insertError;

      // 2. trigger `trg_apply_stock_movement` หักสต็อกอัตโนมัติ — ไม่ต้อง update drug_lots เอง

      // 3. ดึงยอดคงเหลือหลังหักแล้ว
      const lotIds = [...new Set(resolvedRows.map((r) => r.lotRowId).filter(Boolean))];
      const { data: updatedLots } = await supabase
        .from("drug_lots")
        .select("id, quantity")
        .in("id", lotIds);
      const remainingMap = {};
      (updatedLots || []).forEach((lot) => { remainingMap[lot.id] = lot.quantity; });

      // ดึงทุก Lot ที่ยังเหลือของยาแต่ละตัวในหน่วยงานนี้ (หลังหักสต็อกแล้ว) เรียงหมดอายุก่อน ไว้แจ้งเตือน
      const drugIdsForNotify = [...new Set(resolvedRows.map((r) => r.drugId).filter(Boolean))];
      const { data: allLotRows } = await supabase
        .from("drug_lots")
        .select("id, drug_id, lot, quantity, exp_date")
        .eq("department_id", departmentId)
        .in("drug_id", drugIdsForNotify)
        .gt("quantity", 0)
        .order("exp_date", { ascending: true, nullsFirst: false });
      const lotsByDrug = {};
      (allLotRows || []).forEach((l) => {
        if (!lotsByDrug[l.drug_id]) lotsByDrug[l.drug_id] = [];
        lotsByDrug[l.drug_id].push({ lot: l.lot, quantity: l.quantity, expDate: formatDate(l.exp_date) });
      });
      // ยาเดียวกันที่ถูกแบ่งจ่ายหลาย Lot มีหลายแถว — แนบรายการทุก Lot แค่แถวแรกของยานั้น กันข้อความซ้ำ
      const notifiedDrugs = new Set();
      const itemsWithRemaining = resolvedRows.map((item) => {
        const isFirstOfDrug = !notifiedDrugs.has(item.drugId);
        notifiedDrugs.add(item.drugId);
        return {
          ...item,
          remainingStock: remainingMap[item.lotRowId] ?? "-",
          allLots: isFirstOfDrug ? lotsByDrug[item.drugId] || [] : [],
        };
      });

      Swal.fire({
        ...swalBase,
        icon: "success",
        title: "บันทึกสำเร็จ",
        text: `บันทึกข้อมูลและตัดสต็อกเรียบร้อยแล้ว (${resolvedRows.length} Lot)`,
        timer: 1500,
        showConfirmButton: false,
      });
      notifyLine(buildMultiDispenseMessage(itemsWithRemaining));

      resetForm();
      fetchDrugs(departmentId);
      if (onSaved) onSaved();

    } catch (error) {
      console.error("Error dispensing drug:", error.message);
      Swal.fire({ ...swalBase, icon: "error", title: "บันทึกไม่สำเร็จ", text: error.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-2xl border-2 border-[#007bff]/40 bg-white p-4 sm:p-6 md:p-7 shadow-[0_2px_16px_-4px_rgba(15,23,42,0.08)] font-['Kanit'] w-full max-w-xl mx-auto relative h-full flex flex-col justify-between">
      
      <form onSubmit={handleSubmit} className="space-y-4 flex-grow">
        
        {/* หัวข้อฟอร์ม */}
        <div className="flex items-center gap-2 mb-4">
          <div className="p-1 text-[#007bff]">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
            </svg>
          </div>
          <h2 className="text-xl font-bold text-[#0056b3]">บันทึกการจ่ายยา</h2>
        </div>

        {/* แท็บสลับโหมด: จ่ายยาให้ผู้ป่วย / เติมยาหน่วยงาน (ซ่อนระหว่างแก้ไขรายการเดิม) */}
        {!isEditMode && (
          <div className="flex gap-1.5 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => handleModeChange("dispense")}
              className={`flex-1 rounded-lg py-2 text-sm font-bold transition-all ${
                mode === "dispense"
                  ? "bg-white text-[#007bff] shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              จ่ายยาให้ผู้ป่วย
            </button>
            <button
              type="button"
              onClick={() => handleModeChange("replenish")}
              className={`flex-1 rounded-lg py-2 text-sm font-bold transition-all ${
                mode === "replenish"
                  ? "bg-white text-[#007bff] shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              เติมยาหน่วยงาน
            </button>
            <button
              type="button"
              onClick={() => { setMode("return"); setCart([]); }}
              className={`flex-1 rounded-lg py-2 text-sm font-bold transition-all ${
                mode === "return"
                  ? "bg-white text-orange-500 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              รับคืนยาจากตึก
            </button>
          </div>
        )}

        {/* แถบแจ้งว่ากำลังแก้ไขรายการเดิม (แทนที่ popup) */}
        {isEditMode && (
          <div className="flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            <span>
              ✏️ กำลังแก้ไขรายการ: <strong>{formData.searchDrug || "-"}</strong>
              {formData.strength ? ` (${formData.strength})` : ""}
            </span>
            <button
              type="button"
              onClick={handleCancelEdit}
              className="flex items-center gap-1 font-bold text-amber-700 hover:text-amber-900"
            >
              <X className="h-3.5 w-3.5" /> ยกเลิก
            </button>
          </div>
        )}

        {/* ซ่อน field จ่ายยาทั้งหมดเมื่ออยู่ใน mode รับคืนยา */}
        {mode !== "return" && (<>

        {/* หน่วยงานที่จ่าย ต้องเลือกก่อน เพราะสต็อก/ล็อตที่ค้นหาได้ผูกกับหน่วยงานนี้ */}
        <div>
          <label className="mb-1 block text-sm font-bold text-[#2f8fdc]">
            {mode === "replenish" ? "หน่วยงานที่เติม (ต้นทาง)" : "หน่วยงานที่จ่าย"} *
          </label>
          <select
            value={departmentId}
            onChange={handleDepartmentChange}
            required
            
            className="w-full rounded-lg border border-[#2f8fdc] px-3 py-2 text-sm h-11 focus:outline-none focus:ring-2 focus:ring-[#2f8fdc] disabled:bg-slate-50 disabled:text-slate-500 disabled:cursor-not-allowed"
          >
            <option value="">เลือกหน่วยงาน</option>
            {(mode === "replenish" ? sourceDepartments : departments).map((d) => (
              <option key={d.id} value={d.id}>
                {d.name}{d.is_home ? " (หน่วยงานหลัก)" : ""}
              </option>
            ))}
          </select>
          {mode === "dispense" && !departmentId && (
            <p className="mt-1 text-[12px] text-red-500">กรุณาเลือกหน่วยงานก่อนค้นหารายการยา</p>
          )}
        </div>

        {/* โหมดเติมยาหน่วยงาน: เลือกหน่วยงานปลายทางที่จะรับยา (ทุกหน่วยงาน ยกเว้น AVDC เอง) */}
        {mode === "replenish" && (
          <div>
            <label className="mb-1 block text-sm font-bold text-[#2f8fdc]">หน่วยงานปลายทาง *</label>
            <select
              value={destDepartmentId}
              onChange={(e) => setDestDepartmentId(e.target.value)}
              required
              className="w-full rounded-lg border border-[#2f8fdc] px-3 py-2 text-sm h-11 focus:outline-none focus:ring-2 focus:ring-[#2f8fdc]"
            >
              <option value="">เลือกหน่วยงาน</option>
              {departments
                .filter((d) => String(d.id) !== String(departmentId))
                .map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
            </select>
            {!destDepartmentId && (
              <p className="mt-1 text-[12px] text-red-500">กรุณาเลือกหน่วยงานปลายทางก่อนค้นหารายการยา</p>
            )}
          </div>
        )}

        {/* แถวที่ 1: คำนำหน้า, ชื่อ-นามสกุล, HN (เฉพาะโหมดจ่ายยาให้ผู้ป่วยเท่านั้น) */}
        {mode === "dispense" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-3">
            <label className="block text-sm font-bold text-slate-800 mb-1">คำนำหน้า</label>
            <select 
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 focus:border-[#007bff] focus:outline-none focus:ring-2 focus:ring-[#007bff] h-11"
              value={formData.prefix}
              onChange={(e) => setFormData({...formData, prefix: e.target.value})}
            >
              <option value="">เลือก</option>
              <option value="นาย">นาย</option>
              <option value="นาง">นาง</option>
              <option value="น.ส.">น.ส.</option>
              <option value="ด.ช.">ด.ช.</option>
              <option value="ด.ญ.">ด.ญ.</option>
              <option value="พระ">พระ</option>
              <option value="Mr.">Mr.</option>
              <option value="Mrs.">Mrs.</option>
            </select>
          </div>
          <div className="sm:col-span-5">
            <label className="block text-sm font-bold text-slate-800 mb-1">ชื่อ-นามสกุล ผู้ป่วย</label>
            <input 
              type="text" 
              placeholder="ระบุชื่อผู้ป่วย"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007bff] focus:outline-none focus:ring-2 focus:ring-[#007bff] h-11"
              value={formData.patientName}
              onChange={(e) => setFormData({...formData, patientName: e.target.value})}
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-sm font-bold text-slate-800 mb-1">HN</label>
            <input 
              type="text" 
              placeholder="เลข HN"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007bff] focus:outline-none focus:ring-2 focus:ring-[#007bff] h-11"
              value={formData.hn}
              onChange={(e) => setFormData({...formData, hn: e.target.value})}
            />
          </div>
        </div>
        )}

        {/* แถวที่ 2: วันที่จ่าย, เวลา */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <div>
            <label className="block text-sm font-bold text-slate-800 mb-1">วันที่จ่าย</label>
            <input 
              type="date" 
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007bff] focus:outline-none focus:ring-2 focus:ring-[#007bff] h-11"
              value={formData.dispenseDate}
              onChange={(e) => setFormData({...formData, dispenseDate: e.target.value})}
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-800 mb-1">เวลา</label>
            <input 
              type="time" 
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007bff] focus:outline-none focus:ring-2 focus:ring-[#007bff] h-11"
              value={formData.dispenseTime}
              onChange={(e) => setFormData({...formData, dispenseTime: e.target.value})}
            />
          </div>
        </div>

        {/* แถวที่ 3: เจ้าหน้าที่ผู้จ่าย (ค้นหาแบบ autocomplete จากตาราง staff) */}
        <div className="relative">
          <label className="block text-sm font-bold text-slate-800 mb-1">เภสัชกร/เจ้าหน้าที่ผู้จ่าย</label>
          <input 
            type="text" 
            placeholder="พิมพ์หรือใช้ลูกศร ↑↓ เพื่อเลือกชื่อผู้บันทึก"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007bff] focus:outline-none focus:ring-2 focus:ring-[#007bff] h-11"
            value={formData.staff}
            onChange={handleSearchStaffChange}
            onKeyDown={handleStaffKeyDown}
            onFocus={() => { if (formData.staff) setShowStaffDropdown(true); }}
            onBlur={() => setTimeout(() => setShowStaffDropdown(false), 150)}
          />

          {showStaffDropdown && filteredStaff.length > 0 && (
            <div className="absolute z-10 w-full mt-1 max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-md">
              {filteredStaff.map((s, idx) => (
                <div
                  key={s.id}
                  onMouseDown={() => handleSelectStaff(s)}
                  onMouseEnter={() => setStaffHighlightIndex(idx)}
                  className={`px-3 py-2 cursor-pointer text-sm border-b border-slate-50 ${
                    idx === staffHighlightIndex ? "bg-blue-50" : "hover:bg-blue-50"
                  }`}
                >
                  <strong className="text-slate-800">{s.name}</strong>
                  {s.role && (
                    <span className="text-[12px] text-slate-500 ml-2">({s.role})</span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* แถวที่ 4: ค้นหายา (จาก v_dispensable_lots) */}
        <div className="relative">
          <label className="block text-sm font-bold text-slate-800 mb-1">
            ค้นหารายการยา <span className="text-red-500 font-normal">*เรียงตามหมดอายุก่อน</span>
          </label>
          <input 
            type="text" 
            placeholder={
              mode === "replenish" && !destDepartmentId
                ? "กรุณาเลือกหน่วยงานปลายทางก่อน"
                : departmentId ? "พิมพ์ชื่อยา หรือใช้ลูกศร ↑↓ เพื่อเลือก..." : "กรุณาเลือกหน่วยงานก่อน"
            }
            disabled={!departmentId || (mode === "replenish" && !destDepartmentId)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-[#007bff] focus:outline-none focus:ring-2 focus:ring-[#007bff] h-11 disabled:bg-slate-50 disabled:cursor-not-allowed"
            value={formData.searchDrug}
            onChange={handleSearchDrugChange}
            onKeyDown={handleDrugKeyDown}
            onFocus={() => { if (formData.searchDrug) setShowDropdown(true); }}
            onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
          />
          {drugFetchError && (
            <p className="mt-1 text-[12px] text-amber-600">{drugFetchError}</p>
          )}
          {isLotDataIncomplete && (
            <p className="mt-1 text-[12px] text-red-500 font-medium">
              ⚠ ล็อตนี้ยังไม่มีเลข Lot / วันหมดอายุที่สมบูรณ์ในระบบ กรุณาไปแก้ไขข้อมูลที่หน้า "คลังยา" ก่อนจ่ายยาจริง
            </p>
          )}

          {showDropdown && filteredDrugs.length > 0 && (
            <div className="absolute z-10 w-full mt-1 max-h-48 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-md">
              {filteredDrugs.map((drug, idx) => (
                <div
                  key={drug.lot_row_id}
                  onMouseDown={() => handleSelectDrug(drug)}
                  onMouseEnter={() => setDrugHighlightIndex(idx)}
                  className={`px-3 py-2 cursor-pointer text-sm border-b border-slate-50 leading-relaxed ${
                    idx === drugHighlightIndex ? "bg-blue-50" : "hover:bg-blue-50"
                  }`}
                >
                  <span className="text-emerald-600 font-bold">[คงเหลือ: {drug.quantity} {unitFromForm(drug.form) || drug.unit || "หน่วย"}]</span>
                  {" "}
                  <span className="text-slate-800">{drug.drug_name}</span>
                  {drug.strength && <span className="text-slate-500"> ({drug.strength})</span>}
                  {" | "}
                  <span className="text-slate-600">Lot: {drug.lot}</span>
                  {" | "}
                  <span className="text-red-500">Exp: {drug.exp_date}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* แถวที่ 5: ความแรง, รูปแบบยา */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <div>
            <label className="block text-sm font-bold text-slate-800 mb-1">ความแรง</label>
            <input 
              type="text" 
              readOnly
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-500 cursor-not-allowed outline-none h-11"
              value={formData.strength}
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-800 mb-1">รูปแบบยา</label>
            <input 
              type="text" 
              readOnly
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-500 cursor-not-allowed outline-none h-11"
              value={formData.drugType}
            />
          </div>
        </div>

        {/* แถวที่ 6: Lot Number และ จำนวนที่จ่าย */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <div>
            <label className="block text-sm font-bold text-slate-800 mb-1">Lot Number</label>
            <input 
              type="text" 
              readOnly
              className={`w-full rounded-lg border px-3 py-2 text-sm cursor-not-allowed outline-none h-11 ${
                isLotDataIncomplete
                  ? "border-red-300 bg-red-50 text-red-500"
                  : "border-slate-200 bg-slate-50/50 text-slate-500"
              }`}
              value={formData.lotNumber}
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-[#007bff] mb-1">
              {mode === "replenish" ? "จำนวนที่เติม" : "จำนวนที่จ่าย"}{formData.unit ? ` (${formData.unit})` : ""}
            </label>
            <input 
              type="number" 
              required
              min="1"
              className="w-full rounded-lg border-2 border-[#007bff] px-3 py-2 text-base font-bold text-[#007bff] focus:outline-none h-11"
              value={formData.quantity}
              onChange={(e) => setFormData({...formData, quantity: e.target.value})}
            />
          </div>
        </div>

        {/* แถวที่ 7: วันผลิต, วันหมดอายุ */}
        <div className="grid grid-cols-2 gap-3 sm:gap-4">
          <div>
            <label className="block text-sm font-bold text-slate-800 mb-1">วันผลิต</label>
            <input 
              type="text" 
              placeholder="วว/ดด/ปปปป"
              readOnly
              className="w-full rounded-lg border border-slate-200 bg-slate-50/50 px-3 py-2 text-sm text-slate-400 cursor-not-allowed outline-none h-11"
              value={formData.mfgDate}
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-800 mb-1">วันหมดอายุ</label>
            <input 
              type="text" 
              placeholder="วว/ดด/ปปปป"
              readOnly
              className={`w-full rounded-lg border px-3 py-2 text-sm cursor-not-allowed outline-none h-11 ${
                isLotDataIncomplete
                  ? "border-red-300 bg-red-50 text-red-500"
                  : "border-slate-200 bg-slate-50/50 text-slate-400"
              }`}
              value={formData.expDate}
            />
          </div>
        </div>

        {/* ปุ่ม "เพิ่มลงตะกร้า" — เฉพาะโหมดจ่ายยาปกติ (ไม่ใช้ตอนแก้ไขรายการเดิม หรือเติมยาหน่วยงาน) */}
        {mode === "dispense" && !isEditMode && (
          <button
            type="button"
            onClick={addToCart}
            disabled={!formData.drugId || !formData.quantity}
            className="w-full flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-[#007bff]/50 py-2.5 text-sm font-bold text-[#007bff] hover:bg-blue-50 active:scale-[0.99] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Plus className="h-4 w-4" /> เพิ่มรายการยานี้ลงตะกร้า
          </button>
        )}

        {/* ตะกร้ายาที่รอบันทึก — แสดงเฉพาะเมื่อมีรายการอยู่ในตะกร้า */}
        {mode === "dispense" && !isEditMode && cart.length > 0 && (
          <div className="rounded-xl border border-blue-200 bg-blue-50/50 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-sm font-bold text-[#0056b3]">
              <ShoppingCart className="h-4 w-4" /> ตะกร้ายา ({cart.length} รายการ)
            </div>
            {cart.map((item) => (
              <div
                key={item.lotRowId}
                className="flex items-center justify-between gap-2 rounded-lg bg-white border border-blue-100 px-3 py-2 text-sm"
              >
                <div className="min-w-0">
                  <span className="font-bold text-slate-800">{item.drugName}</span>
                  {item.strength && <span className="text-slate-500"> ({item.strength})</span>}
                  <div className="text-[12px] text-slate-500">
                    Lot: {item.lotNumber || "-"} | จ่าย: <span className="font-bold text-[#007bff]">{item.quantity}</span> {item.unit || ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => editCartItem(item)}
                  className="shrink-0 rounded-lg p-1.5 text-amber-500 hover:bg-amber-50 active:scale-95 transition-all"
                  title="แก้ไขจำนวน/รายการนี้"
                >
                  <Pencil className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => removeFromCart(item.lotRowId)}
                  className="shrink-0 rounded-lg p-1.5 text-red-500 hover:bg-red-50 active:scale-95 transition-all"
                  title="ลบออกจากตะกร้า"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        </>)}

        {/* โหมดรับคืนยาจากตึก */}
        {mode === "return" && (
          <div className="space-y-3 pt-1">
            {/* หน่วยงานปลายทาง (รับยาคืน) */}
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">หน่วยงานปลายทาง *</label>
              <select value={returnForm.dest} onChange={(e) => setReturnForm((f) => ({ ...f, dest: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-700 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100">
                <option value="">-- เลือกหน่วยงาน --</option>
                {departments.filter((d) => d.name === "ศูนย์ AVDC (Phar-OPD)" || d.name === "Phar-IPD").map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            {/* หน่วยงานต้นทาง (คืนจากที่ไหน) */}
            <div>
              <label className="block text-xs font-bold text-slate-500 mb-1">คืนยาจากหน่วยงาน *</label>
              <select value={returnForm.ward} onChange={(e) => setReturnForm((f) => ({ ...f, ward: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-700 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100">
                <option value="">-- เลือกหน่วยงาน --</option>
                {departments.filter((d) => !d.name.includes("คลังยา")).map((d) => (
                  <option key={d.id} value={d.id}>{d.name}</option>
                ))}
              </select>
            </div>
            <div className="relative">
              <label className="block text-xs font-bold text-slate-500 mb-1">ชื่อยา *</label>
              <input type="text" placeholder="พิมพ์ชื่อยา..." value={returnForm.drugName}
                onChange={(e) => handleReturnDrugSearch(e.target.value)}
                onBlur={() => setTimeout(() => setShowDrugSug(false), 150)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-700 placeholder-slate-300 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100" />
              {showDrugSug && (
                <ul className="absolute z-50 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-lg max-h-48 overflow-y-auto">
                  {drugSuggestions.map((d) => (
                    <li key={d.id} onMouseDown={() => handleReturnDrugSelect(d)}
                      className="cursor-pointer px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-orange-50 hover:text-orange-600">{d.name}</li>
                  ))}
                </ul>
              )}
            </div>
            {/* รายการ Lot ที่คืน — คืนได้หลาย Lot ในการบันทึกครั้งเดียว */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-slate-500">Lot ที่คืน *</label>
                <button
                  type="button"
                  onClick={addReturnLot}
                  className="inline-flex items-center gap-1 rounded-lg border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-xs font-bold text-orange-600 transition-all hover:bg-orange-100 active:scale-95"
                >
                  <Plus className="h-3.5 w-3.5" /> เพิ่ม Lot
                </button>
              </div>

              {returnLots.map((row, i) => (
                <div key={i} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-slate-400">Lot ที่ {i + 1}</span>
                    {returnLots.length > 1 && (
                      <button
                        type="button"
                        onClick={() => removeReturnLot(i)}
                        title="ลบ Lot นี้"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition hover:bg-red-50 hover:text-red-500"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  <input
                    type="text"
                    placeholder="Lot Number เช่น LK196049"
                    value={row.lot}
                    onChange={(e) => updateReturnLot(i, "lot", e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 placeholder-slate-300 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-400">จำนวนที่คืน</label>
                      <input
                        type="number"
                        min="1"
                        placeholder="0"
                        value={row.qty}
                        onChange={(e) => updateReturnLot(i, "qty", e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 placeholder-slate-300 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-bold text-slate-400">วันหมดอายุ</label>
                      <input
                        type="date"
                        value={row.expDate}
                        onChange={(e) => updateReturnLot(i, "expDate", e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 placeholder-slate-300 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100"
                      />
                    </div>
                  </div>
                </div>
              ))}

              {returnLots.length > 1 && (
                <p className="text-right text-xs font-bold text-slate-500">
                  รวมทั้งหมด <span className="text-orange-500">{returnTotalQty}</span> หน่วย จาก {returnLots.length} Lot
                </p>
              )}
            </div>
            <div className="relative">
              <label className="block text-xs font-bold text-slate-500 mb-1">ผู้บันทึก</label>
              <input type="text" placeholder="พิมพ์ชื่อผู้บันทึก..." value={returnForm.staffName}
                onChange={(e) => handleReturnStaffSearch(e.target.value)}
                onBlur={() => setTimeout(() => setShowReturnStaffSug(false), 150)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-semibold text-slate-700 placeholder-slate-300 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-100" />
              {showReturnStaffSug && (
                <ul className="absolute z-50 mt-1 w-full rounded-xl border border-slate-200 bg-white shadow-lg max-h-48 overflow-y-auto">
                  {returnStaffSuggestions.map((s) => (
                    <li key={s.id} onMouseDown={() => handleReturnStaffSelect(s)}
                      className="cursor-pointer px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-orange-50 hover:text-orange-600">{s.name}</li>
                  ))}
                </ul>
              )}
            </div>
            <p className="text-xs text-slate-400">* ยาจะบันทึกเข้า <span className="font-bold text-orange-500">หน่วยงานปลายทาง</span> ที่เลือก พร้อม reason: <code className="bg-slate-100 px-1 rounded">return_from_ward</code></p>
          </div>
        )}

        {/* ปุ่มบันทึก */}
        {mode === "return" ? (
          <button type="button" onClick={handleReturnSubmit} disabled={returnLoading}
            className="w-full mt-4 flex items-center justify-center gap-2 rounded-xl bg-orange-500 py-3 text-base font-bold text-white shadow-sm hover:bg-orange-600 active:scale-[0.99] transition-all disabled:opacity-50 h-12">
            <Save className="h-5 w-5" />
            {returnLoading ? "กำลังบันทึก..." : "บันทึกคืนยา"}
          </button>
        ) : (
          <button type="submit" disabled={loading}
            className="w-full mt-4 flex items-center justify-center gap-2 rounded-xl bg-[#007bff] py-3 text-base font-bold text-white shadow-sm hover:bg-[#0069d9] active:scale-[0.99] transition-all disabled:opacity-50 h-12">
            <Save className="h-5 w-5" />
            {loading ? "กำลังบันทึก..."
              : mode === "replenish" ? "บันทึกการเติมยาหน่วยงาน"
              : cart.length > 0 ? `บันทึกข้อมูลและตัดสต็อก (${cart.length}${formData.drugId && formData.quantity ? " + 1" : ""} รายการ)`
              : "บันทึกข้อมูลและตัดสต็อก"}
          </button>
        )}

      </form>

      {/* ไอคอนข้อมูล (i) ที่มุมซ้ายล่าง */}
      <div className="absolute left-2.5 bottom-2.5 text-slate-400 hover:text-slate-600 cursor-pointer">
        <Info className="h-4 w-4" />
      </div>

    </div>
  );
}
