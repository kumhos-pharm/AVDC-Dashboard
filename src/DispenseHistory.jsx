import React, { useState } from "react";
import { History, Search, Pencil, Trash2, User, ChevronLeft, ChevronRight, ArrowRightLeft, RotateCcw, Clock, Pill } from "lucide-react";
import Swal from "sweetalert2";
import "sweetalert2/dist/sweetalert2.min.css";
import { useDispenseHistory, deleteDispense, deleteDispenseBatch, cancelReplenish } from "./useDispense";

// แปลงวันที่เป็น พ.ศ. และรูปแบบย่อตามภาพ (เช่น 9 ก.ค. 2569)
function formatThaiDate(iso) {
  if (!iso) return { date: "-", time: "-" };
  const d = new Date(iso);
  const buddhistYear = d.getFullYear() + 543;
  const months = ["ม.ค.", "ก.พ.", "มี.ค.", "เม.ย.", "พ.ค.", "มิ.ย.", "ก.ค.", "ส.ค.", "ก.ย.", "ต.ค.", "พ.ย.", "ธ.ค."];
  
  const minutes = String(d.getMinutes()).padStart(2, '0');
  const time = `${d.getHours()}:${minutes}`;
  
  return { 
    date: `${d.getDate()} ${months[d.getMonth()]} ${buddhistYear}`, 
    time: `${time} น.` 
  };
}

// แปลง Exp Date เป็น DD-MM-YYYY ในระบบปี พ.ศ.
function formatExpDate(dateString) {
  if (!dateString) return "-";
  const d = new Date(dateString);
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const buddhistYear = d.getFullYear() + 543;
  return `${day}-${month}-${buddhistYear}`;
}

// อ่านยอดคงเหลือของล็อตนี้ (มาจาก useDispenseHistory ที่ผูก remaining_qty ให้แต่ละแถวแล้ว)
function remainingQty(r) {
  return r.remaining_qty === null || r.remaining_qty === undefined ? null : r.remaining_qty;
}

// ดึงหน่วยนับที่ถูกต้องจาก "รูปแบบยา" แทนคอลัมน์ unit ของ drugs เพราะ unit ไม่เคยถูกตั้งค่าจากหน้า UI ไหนเลย
// (ไม่มีช่องกรอก unit ในฟอร์มรับยา/แก้ไขยา) ทำให้ค่าเดิมในฐานข้อมูลเป็นค่า default ทั่วไปที่ไม่ตรงกับรูปแบบยาจริง
// หมายเหตุ: ใช้ตาราง mapping ตรง ๆ แทนการตัดคำหน้าวงเล็บ เพราะบางรูปแบบคำหน้าวงเล็บเป็น "ประเภทยา" ไม่ใช่หน่วยนับ
// เช่น "ยาฉีด (Vial)" คำว่า "ยาฉีด" แปลว่ายาฉีดโดยรวม ไม่ใช่หน่วยนับ หน่วยนับจริงคือ "ขวด" (มาจาก Vial)
const FORM_UNIT_MAP = {
  "ยาฉีด (Ampoule)": "แอมพูล",
  "ยาฉีด (Vial)": "ขวด",
  "ซอง (Powder)": "ซอง",
  "ขวด": "ขวด",
};
// เผื่อรูปแบบยาที่ยังไม่อยู่ใน FORM_UNIT_MAP (เช่นเพิ่มตัวเลือกใหม่ในอนาคต) ให้เดาจากคำในวงเล็บแทน
const ENGLISH_FORM_GUESS = { powder: "ซอง", vial: "ขวด", ampoule: "แอมพูล", tablet: "เม็ด", capsule: "แคปซูล" };
function unitFromForm(form) {
  if (!form) return null;
  if (FORM_UNIT_MAP[form]) return FORM_UNIT_MAP[form];
  const match = form.match(/\(([^)]+)\)/);
  if (match) {
    const guess = ENGLISH_FORM_GUESS[match[1].trim().toLowerCase()];
    return guess || null; // ไม่มีวงเล็บที่รู้จัก อย่าเดามั่ว ปล่อยให้ fallback ไป r.unit แทน
  }
  return form.trim() || null; // ไม่มีวงเล็บเลย (เช่น "ขวด" ตรง ๆ) ใช้ค่านั้นได้เลย
}

function displayUnit(r) {
  return unitFromForm(r.drug_form) || r.unit || "หน่วย";
}

// สรุปทุก Lot ที่ยังมีของของยาตัวนี้ในหน่วยงานเดียวกัน — แสดงเฉพาะเมื่อมีมากกว่า 1 Lot
// - always: แสดงแม้มี Lot เดียวหรือหมดแล้ว (ใช้กับการ์ดเติมยา ให้เห็นยอดคงเหลือที่ต้นทางเสมอ)
// - label: หัวข้อแทนคำว่า "คงเหลือทุก Lot"
function LotStockSummary({ r, label, always }) {
  const lots = r.all_lots || [];
  if (!always && lots.length <= 1) return null;
  const unit = displayUnit(r);
  const head = label
    ? `${label}${lots.length > 1 ? ` (${lots.length} Lot)` : ""} รวม`
    : `คงเหลือทุก Lot (${lots.length} Lot) รวม`;
  return (
    <div className="av-soft-green av-text-2 mt-1.5 rounded-lg px-2.5 py-1.5 text-[12px]">
      <div className="av-c-success font-bold">
        {head} {r.total_remaining} {unit}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-0.5">
        {lots.map((l) => (
          <span key={l.id}>
            Lot: <span className="av-text font-semibold">{l.lot || "-"}</span>{" "}
            <span className="av-c-success font-bold">{l.quantity}</span> {unit}{" "}
            <span className="av-faint">(Exp {formatExpDate(l.exp_date)})</span>
          </span>
        ))}
      </div>
    </div>
  );
}

const ITEMS_PER_PAGE = 5;

// ตั้งค่าธีมสีของ SweetAlert ให้เข้ากับฟอนต์/โทนสีของระบบ
const swalBase = {
  confirmButtonColor: "#007bff",
  cancelButtonColor: "#94a3b8",
  customClass: { popup: "font-['Kanit']" },
};

// props:
// - refreshKey: เปลี่ยนค่าเพื่อสั่งให้โหลดประวัติใหม่ (เช่น หลังจ่ายยา/แก้ไขสำเร็จ)
// - onEditRequest: เรียกพร้อมแถวที่จะแก้ไข เพื่อส่งข้อมูลไปแสดงในฟอร์ม "บันทึกการจ่ายยา" แทนการเปิด popup
// - editingId: id ของรายการที่กำลังถูกแก้ไขอยู่ (ใช้ไฮไลต์การ์ดที่กำลังแก้ไข, ไม่บังคับ)
export default function DispenseHistory({ refreshKey, onEditRequest, editingId }) {
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const { rows, loading, reload } = useDispenseHistory(search);

  React.useEffect(() => {
    reload();
  }, [refreshKey]);

  // กลับไปหน้า 1 ทุกครั้งที่ค้นหาใหม่ หรือรีเฟรชข้อมูล
  React.useEffect(() => {
    setPage(1);
  }, [search, refreshKey]);

  const totalPages = Math.max(1, Math.ceil(rows.length / ITEMS_PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const pagedRows = rows.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE
  );

  async function handleDelete(r) {
    const result = await Swal.fire({
      ...swalBase,
      icon: "warning",
      title: "ลบรายการนี้ใช่ไหม?",
      html: `รายการจ่ายยา <b>${r.drug_name || ""}</b> ของ <b>${r.patient_name || "-"}</b><br/>ยอดคงเหลือจะถูกคืนกลับอัตโนมัติ`,
      showCancelButton: true,
      confirmButtonText: "ลบเลย",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#dc2626",
      reverseButtons: true,
    });

    if (!result.isConfirmed) return;

    const { error } = await deleteDispense(r.id);

    if (error) {
      Swal.fire({ ...swalBase, icon: "error", title: "ลบไม่สำเร็จ", text: error.message });
      return;
    }

    Swal.fire({ ...swalBase, icon: "success", title: "ลบรายการแล้ว", timer: 1500, showConfirmButton: false });
    reload();
  }

  // ลบทุกยาในการ์ดที่รวมหลายรายการ (จ่ายพร้อมกันจากตะกร้า) พร้อมกันทีเดียว
  async function handleDeleteBatch(r) {
    const drugNames = (r.items || []).map((it) => it.drug_name).filter(Boolean).join(", ");
    const result = await Swal.fire({
      ...swalBase,
      icon: "warning",
      title: `ลบทั้ง ${r.items.length} รายการนี้ใช่ไหม?`,
      html: `รายการจ่ายยา <b>${drugNames}</b> ของ <b>${r.patient_name || "-"}</b><br/>ยอดคงเหลือของทุกล็อตจะถูกคืนกลับอัตโนมัติ`,
      showCancelButton: true,
      confirmButtonText: `ลบทั้ง ${r.items.length} รายการ`,
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#dc2626",
      reverseButtons: true,
    });

    if (!result.isConfirmed) return;

    const { error } = await deleteDispenseBatch(r.batch_group_id);

    if (error) {
      Swal.fire({ ...swalBase, icon: "error", title: "ลบไม่สำเร็จ", text: error.message });
      return;
    }

    Swal.fire({ ...swalBase, icon: "success", title: "ลบทั้งกลุ่มแล้ว", timer: 1500, showConfirmButton: false });
    reload();
  }

  // ยกเลิกการเติมยา 1 ครั้ง — ลบทั้งแถว "ตัดออกจาก AVDC" และ "รับเข้าที่หน่วยงานปลายทาง" พร้อมกันในคลิกเดียว
  async function handleCancelReplenish(r) {
    if (!r.transfer_group_id) {
      Swal.fire({
        ...swalBase,
        icon: "info",
        title: "ยกเลิกอัตโนมัติไม่ได้",
        text: "รายการนี้บันทึกไว้ก่อนมีระบบยกเลิกอัตโนมัติ กรุณาติดต่อผู้ดูแลระบบเพื่อแก้ไขสต็อกด้วยตนเอง",
      });
      return;
    }

    const isReplenishIn = r.reason === "replenish_in";
    const qtyText = r.isTransfer
      ? `${r.transfer_lots.length} Lot รวม ${r.transfer_total} ${displayUnit(r)}`
      : `(Lot ${r.lot || "-"}) จำนวน ${Math.abs(r.change_qty)} ${displayUnit(r)}`;
    const result = await Swal.fire({
      ...swalBase,
      icon: "warning",
      title: "ยกเลิกการเติมยานี้ใช่ไหม?",
      html: `<b>${r.drug_name || ""}</b> ${qtyText}<br/>
             ${isReplenishIn ? "จะถูกดึงคืน" : "จะถูกยกเลิก"} ทั้ง 2 ฝั่ง (ต้นทาง AVDC และปลายทาง) พร้อมกัน<br/>
             ยอดสต็อกทั้ง 2 หน่วยงานจะถูกคืนกลับอัตโนมัติ`,
      showCancelButton: true,
      confirmButtonText: "ยกเลิกการเติมยา",
      cancelButtonText: "ปิด",
      confirmButtonColor: "#dc2626",
      reverseButtons: true,
    });

    if (!result.isConfirmed) return;

    const { error } = await cancelReplenish(r.transfer_group_id);

    if (error) {
      Swal.fire({ ...swalBase, icon: "error", title: "ยกเลิกไม่สำเร็จ", text: error.message });
      return;
    }

    Swal.fire({ ...swalBase, icon: "success", title: "ยกเลิกการเติมยาแล้ว", timer: 1500, showConfirmButton: false });
    reload();
  }

  // สำหรับรายการเติมยาเก่า (ก่อนมีระบบ transfer_group_id) ที่ปุ่ม "ยกเลิกการเติมยา" อัตโนมัติใช้ไม่ได้
  // ให้ลบได้ทีละฝั่งแทน (ฝั่งนี้ฝั่งเดียว) สต็อกของฝั่งนี้จะถูกคืนกลับอัตโนมัติผ่าน trigger เหมือนกัน
  // แต่ต้องเตือนผู้ใช้ให้ไปลบอีกฝั่ง (ต้นทาง/ปลายทาง) เองด้วย ถ้าต้องการยกเลิกให้ครบทั้งคู่
  async function handleDeleteLegacyReplenish(r) {
    const isReplenishIn = r.reason === "replenish_in";
    const result = await Swal.fire({
      ...swalBase,
      icon: "warning",
      title: "ลบรายการนี้ใช่ไหม?",
      html: `<b>${r.drug_name || ""}</b> (Lot ${r.lot || "-"}) จำนวน ${Math.abs(r.change_qty)} ${displayUnit(r)}<br/>
             รายการนี้บันทึกไว้ก่อนมีระบบยกเลิกอัตโนมัติ จึงลบได้แค่ฝั่งนี้ฝั่งเดียว<br/>
             (${isReplenishIn ? "ฝั่งหน่วยงานปลายทาง" : "ฝั่ง AVDC ต้นทาง"}) สต็อกฝั่งนี้จะถูกคืนกลับอัตโนมัติ<br/>
             <span class="text-amber-600 font-semibold">ถ้าต้องการยกเลิกให้ครบทั้งคู่ ต้องไปลบอีกฝั่งด้วยตนเองแยกต่างหาก</span>`,
      showCancelButton: true,
      confirmButtonText: "ลบฝั่งนี้",
      cancelButtonText: "ปิด",
      confirmButtonColor: "#dc2626",
      reverseButtons: true,
    });

    if (!result.isConfirmed) return;

    const { error } = await deleteDispense(r.id);

    if (error) {
      Swal.fire({ ...swalBase, icon: "error", title: "ลบไม่สำเร็จ", text: error.message });
      return;
    }

    Swal.fire({ ...swalBase, icon: "success", title: "ลบรายการแล้ว", timer: 1500, showConfirmButton: false });
    reload();
  }

  return (
    <div className="av-card av-card-accent av-card-accent-green relative flex h-full flex-col rounded-3xl p-4 pt-5 font-['Kanit'] sm:p-5 sm:pt-6">
      {/* ส่วนหัวข้อประวัติ */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <span className="av-icon-badge-green flex h-11 w-11 items-center justify-center rounded-2xl">
            <History className="h-5 w-5" />
          </span>
          <div>
            <h2 className="av-title text-lg font-bold leading-tight sm:text-xl">ประวัติบันทึกล่าสุด</h2>
            <p className="av-muted text-xs sm:text-[13px]">
              {loading ? "กำลังโหลด..." : `ทั้งหมด ${rows.length} รายการ`}
            </p>
          </div>
        </div>
        <span className="av-chip-green rounded-full px-2.5 py-1 text-xs font-bold">
          เรียงล่าสุด
        </span>
      </div>

      {/* ช่องค้นหา */}
      <div className="relative mb-4">
        <Search className="av-faint pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2" />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="ค้นหาด้วย HN, ชื่อผู้ป่วย หรือ ชื่อยา..."
          className="av-input h-11 w-full rounded-xl pl-9 pr-3 text-sm"
        />
      </div>

      {/* รายการประวัติ (Card list) */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto pr-1">
        {loading && (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="av-soft-surface h-24 animate-pulse rounded-2xl" />
            ))}
          </div>
        )}
        {!loading && rows.length === 0 && (
          <div className="av-muted flex flex-col items-center justify-center gap-2 py-12 text-center text-sm">
            <span className="av-soft-surface flex h-12 w-12 items-center justify-center rounded-2xl">
              <History className="av-faint h-6 w-6" />
            </span>
            ยังไม่มีประวัติการจ่ายยา
          </div>
        )}

        {pagedRows.map((r) => {
          const { date, time } = formatThaiDate(r.created_at);
          const isReplenish = r.reason === "replenish_out" || r.reason === "replenish_in";
          const isReplenishIn = r.reason === "replenish_in";
          return (
            <div
              key={r.id}
              className={`av-history-card relative flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:gap-4 ${
                editingId === r.id ? "is-editing" : isReplenish ? "is-replenish" : ""
              }`}
            >

              {/* ด้านซ้าย: วันที่และเวลาที่บันทึก */}
              <div className="av-divider flex flex-row items-center justify-start gap-2 border-b pb-2 text-left sm:min-w-[92px] sm:flex-col sm:justify-start sm:border-b-0 sm:border-r sm:pb-0 sm:pr-4 sm:text-center">
                <span className={`flex items-center gap-1.5 text-sm font-bold ${isReplenish ? "av-c-primary" : "av-c-success"}`}>
                  <span className={`h-2 w-2 rounded-full ${isReplenish ? "av-dot-primary" : "av-dot-green"}`} />
                  {date.split(' ')[0]} {date.split(' ')[1]} {date.split(' ')[2]}
                </span>
                <span className="av-muted flex items-center justify-center gap-1 text-[12px] sm:mt-1">
                  <Clock className="h-3 w-3" /> {time}
                </span>
              </div>

              {/* ด้านขวา: ข้อมูลการจ่ายยา / เติมยาหน่วยงาน */}
              <div className="min-w-0 flex-1 space-y-1.5">

                {isReplenish ? (
                  /* แถวที่ 1 (โหมดเติมยาหน่วยงาน) — pr เผื่อพื้นที่ปุ่มมุมขวาบน */
                  <div className="flex flex-wrap items-center gap-1.5 pr-32 text-sm">
                    <ArrowRightLeft className="av-c-primary h-4 w-4" />
                    <span className="av-text font-bold">
                      {r.isTransfer
                        ? `${r.transfer_source || "AVDC"} → ${r.transfer_dest || "-"}`
                        : r.note || (isReplenishIn ? "รับเติมยา" : "เติมยาหน่วยงาน")}
                    </span>
                    <span className="av-chip-solid-primary rounded-full px-2 py-0.5 text-[11px] font-bold">
                      เติมยาหน่วยงาน
                    </span>
                    {!r.isTransfer && r.department_name && (
                      <span className="av-chip-slate rounded-full px-2 py-0.5 text-[11px] font-semibold">
                        🏥 {r.department_name}
                      </span>
                    )}
                  </div>
                ) : (
                  /* แถวที่ 1: ชื่อผู้ป่วย, HN และหน่วยงานที่จ่าย */
                  <div className="flex flex-wrap items-center gap-1.5 pr-16 text-sm">
                    <User className="av-muted h-4 w-4" />
                    <span className="av-text font-bold">
                      {r.patient_prefix}{r.patient_name || "-"}
                    </span>
                    <span className="av-chip-solid-slate rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums">
                      HN: {r.patient_hn || "-"}
                    </span>
                    {r.department_name && (
                      <span className="av-chip-primary rounded-full px-2 py-0.5 text-[11px] font-semibold">
                        🏥 {r.department_name}
                      </span>
                    )}
                    {r.isBatch && (
                      <span className="av-chip-amber rounded-full px-2 py-0.5 text-[11px] font-bold">
                        💊 {r.items.length} รายการยา
                      </span>
                    )}
                  </div>
                )}

                {r.isTransfer ? (
                  /* การ์ดเติมยาที่รวมคู่ ตัดออก/รับเข้า ทุก Lot ของการเติมครั้งเดียวกัน */
                  <div className="space-y-1.5">
                    <div className="av-c-drug flex flex-wrap items-center gap-1 text-sm font-extrabold">
                      <Pill className="h-3.5 w-3.5" /> {r.drug_name}
                      {r.strength && (
                        <span className="av-c-drug-2 text-sm font-bold">({r.strength})</span>
                      )}
                      {r.drug_form && (
                        <span className="av-chip-primary rounded-full px-2 py-0.5 text-[11px] font-semibold">
                          {r.drug_form}
                        </span>
                      )}
                    </div>
                    {r.transfer_lots.map((l) => (
                      <div
                        key={l.id}
                        className="av-text-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm"
                      >
                        <span>
                          Lot: <span className="av-text font-semibold">{l.lot || "-"}</span>
                        </span>
                        <span>
                          เติม: <span className="av-c-primary font-bold">{l.qty}</span>{" "}
                          <span className="av-muted">{displayUnit(r)}</span>
                        </span>
                        <span className="av-chip-red ml-auto rounded-md px-2 py-0.5 text-[12px] font-bold">
                          Exp: {formatExpDate(l.exp_date)}
                        </span>
                      </div>
                    ))}
                    {r.transfer_lots.length > 1 && (
                      <div className="av-text-2 text-[12px] font-bold">
                        รวมเติมทั้งหมด <span className="av-c-primary">{r.transfer_total}</span> {displayUnit(r)}
                      </div>
                    )}
                    {/* ยอดคงเหลือที่ต้นทางหลังเติม */}
                    {r.reason === "replenish_out" && (
                      <LotStockSummary
                        r={r}
                        always
                        label={`คงเหลือที่ ${r.transfer_source || "ต้นทาง"}`}
                      />
                    )}
                  </div>
                ) : r.isBatch ? (
                  /* การ์ดที่รวมหลายยา (จ่ายพร้อมกันจากตะกร้า) */
                  <div className="space-y-1.5">
                    {r.items.map((item, itemIdx) => (
                      <div
                        key={item.id}
                        className="av-soft-surface rounded-xl px-2.5 py-2"
                      >
                        <div className="av-c-drug flex flex-wrap items-center gap-1 text-sm font-extrabold">
                          <Pill className="h-3.5 w-3.5" /> {item.drug_name}
                          {item.strength && (
                            <span className="av-c-drug-2 text-sm font-bold">({item.strength})</span>
                          )}
                          {item.drug_form && (
                            <span className="av-chip-primary rounded-full px-2 py-0.5 text-[11px] font-semibold">
                              {item.drug_form}
                            </span>
                          )}
                        </div>
                        <div className="av-text-2 mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[12px]">
                          <span>Lot: <span className="av-text font-semibold">{item.lot || "-"}</span></span>
                          <span>
                            จ่าย: <span className="av-c-danger font-bold">{Math.abs(item.change_qty)}</span>{" "}
                            <span className="av-muted">{displayUnit(item)}</span>
                          </span>
                          <span>
                            คงเหลือ:{" "}
                            <span className="av-c-success font-bold">
                              {remainingQty(item) !== null ? remainingQty(item) : "-"}
                            </span>{" "}
                            <span className="av-muted">{displayUnit(item)}</span>
                          </span>
                          <span className="av-chip-red ml-auto rounded-md px-1.5 py-0.5 text-[11px] font-bold">
                            Exp: {formatExpDate(item.exp_date)}
                          </span>
                        </div>
                        {/* ยาตัวเดียวกันที่ถูกแบ่งจ่ายหลาย Lot — โชว์สรุปทุก Lot แค่แถวแรก */}
                        {r.items.findIndex((x) => x.drug_id === item.drug_id) === itemIdx && (
                          <LotStockSummary r={item} />
                        )}
                      </div>
                    ))}
                  </div>
                ) : (
                  <>
                {/* แถวที่ 2: ชื่อยา + ความแรง + รูปแบบยา */}
                <div className="av-c-drug flex flex-wrap items-center gap-1 text-sm font-extrabold">
                  <Pill className="h-3.5 w-3.5" /> {r.drug_name}
                  {r.strength && (
                    <span className="av-c-drug-2 text-sm font-bold">({r.strength})</span>
                  )}
                  {r.drug_form && (
                    <span className="av-chip-primary rounded-full px-2 py-0.5 text-[11px] font-semibold">
                      {r.drug_form}
                    </span>
                  )}
                </div>

                {/* แถวที่ 3: Lot, จำนวน และ วันหมดอายุ */}
                <div className="av-text-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                  <span>
                    Lot: <span className="av-text font-semibold">{r.lot || "-"}</span>
                  </span>
                  <span>
                    {isReplenish ? (isReplenishIn ? "รับเข้า" : "จ่ายออก") : "จ่าย"}:{" "}
                    <span className={`font-bold ${isReplenishIn ? "av-c-success" : "av-c-danger"}`}>
                      {isReplenishIn ? "+" : ""}{Math.abs(r.change_qty)}
                    </span>{" "}
                    <span className="av-muted">{displayUnit(r)}</span>
                  </span>
                  {!isReplenish && (
                    <span>
                      คงเหลือ:{" "}
                      <span className="av-c-success font-bold">
                        {remainingQty(r) !== null ? remainingQty(r) : "-"}
                      </span>{" "}
                      <span className="av-muted">{displayUnit(r)}</span>
                    </span>
                  )}
                  <span className="av-chip-red ml-auto rounded-md px-2 py-0.5 text-[12px] font-bold">
                    Exp: {formatExpDate(r.exp_date)}
                  </span>
                </div>
                {!isReplenish && <LotStockSummary r={r} />}
                  </>
                )}

                {/* แถวที่ 4: ผู้บันทึก/ผู้จ่าย */}
                <div className="av-divider-dashed av-muted flex items-center gap-1.5 pt-1.5 text-[12px]">
                  <User className="h-3 w-3" />
                  <span>{isReplenish ? "ผู้บันทึก:" : "ผู้จ่าย:"}</span>
                  <span className="av-text-2 font-medium">{r.staff_name || "ไม่ระบุ"}</span>
                </div>
              </div>

              {/* ปุ่ม Action ที่มุมขวาบน */}
              {!isReplenish ? (
                <div className="absolute right-3 top-3 flex items-center gap-1.5">
                  {/* การ์ดที่รวมหลายยา (isBatch) แก้ไขทีละยาไม่ได้ ซ่อนปุ่มแก้ไขไว้ */}
                  {!r.isBatch && (
                    <button
                      type="button"
                      onClick={() => onEditRequest && onEditRequest(r)}
                      className="av-icon-btn av-icon-btn-warning rounded-lg p-1.5"
                      title="แก้ไข (ไปแสดงในฟอร์มด้านข้าง)"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => (r.isBatch ? handleDeleteBatch(r) : handleDelete(r))}
                    className="av-icon-btn av-icon-btn-danger rounded-lg p-1.5"
                    title={r.isBatch ? `ลบทั้ง ${r.items.length} รายการ` : "ลบ"}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ) : (
                // การเติมยา 1 ครั้ง = 2 แถว จับคู่กันด้วย transfer_group_id — กดครั้งเดียวลบทั้งคู่
                <div className="absolute right-3 top-3 flex items-center gap-1.5">
                  {r.transfer_group_id ? (
                    <button
                      type="button"
                      onClick={() => handleCancelReplenish(r)}
                      className="av-icon-btn av-icon-btn-danger flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold"
                      title="ยกเลิกการเติมยา (ลบทั้ง 2 ฝั่งพร้อมกัน คืนสต็อกทั้งต้นทาง-ปลายทาง)"
                    >
                      <RotateCcw className="h-3.5 w-3.5" /> ยกเลิกการเติมยา
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleDeleteLegacyReplenish(r)}
                      className="av-icon-btn av-icon-btn-danger flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold"
                      title="รายการเก่าก่อนมีระบบยกเลิกอัตโนมัติ — ลบได้แค่ฝั่งนี้ฝั่งเดียว (ต้องไปลบอีกฝั่งเองถ้าต้องการยกเลิกให้ครบ)"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> ลบรายการนี้
                    </button>
                  )}
                </div>
              )}

            </div>
          );
        })}
      </div>

      {/* ส่วน Pagination */}
      {!loading && rows.length > 0 && (
        <div className="av-divider av-muted mt-4 flex flex-col gap-2 border-t pt-3 text-sm sm:flex-row sm:items-center sm:justify-between">
          <span className="text-center sm:text-left">
            แสดงหน้า <span className="av-text font-bold">{currentPage}</span> จากทั้งหมด{" "}
            <span className="av-text font-bold">{totalPages}</span> หน้า
          </span>

          <div className="flex items-center justify-center gap-2 sm:justify-start">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="av-btn-ghost flex items-center gap-1 rounded-xl px-3 py-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" /> ก่อนหน้า
            </button>
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="av-btn-ghost flex items-center gap-1 rounded-xl px-3 py-1.5 font-semibold disabled:cursor-not-allowed disabled:opacity-40"
            >
              ถัดไป <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
