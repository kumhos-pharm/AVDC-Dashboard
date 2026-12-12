import React, { useState, useEffect } from "react";
import DispenseForm from "./DispenseForm";
import DispenseHistory from "./DispenseHistory";
import { RefreshCw, Calendar, Pill, LogOut, UserCircle2 } from "lucide-react";
import Swal from "sweetalert2";
import avdcLogo from "./assets/avdc-logo.png";
import { useAuth } from "./AuthContext";
import { useDispenseTheme, ThemeToggle } from "./DispenseTheme";
import "./dispense-theme.css";


export default function DispensePage() {
  const { profile, signOut } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [currentDateTime, setCurrentDateTime] = useState("");

  // โหมดสว่าง / มืด / อัตโนมัติ (UI เท่านั้น ไม่เกี่ยวกับฐานข้อมูล)
  const { mode: themeMode, setMode: setThemeMode } = useDispenseTheme();

  // แถวจากประวัติที่กำลังถูกแก้ไขอยู่ (null = ไม่ได้แก้ไข, ฟอร์มอยู่ในโหมดจ่ายยาใหม่ตามปกติ)
  const [editingRow, setEditingRow] = useState(null);

  const handleLogout = async () => {
    const result = await Swal.fire({
      icon: "question",
      title: "ออกจากระบบ?",
      text: "ต้องการออกจากระบบหน้าบันทึกจ่ายยาใช่หรือไม่",
      showCancelButton: true,
      confirmButtonText: "ออกจากระบบ",
      cancelButtonText: "ยกเลิก",
      confirmButtonColor: "#dc2626",
      cancelButtonColor: "#64748b",
      reverseButtons: true,
    });

    if (result.isConfirmed) {
      // ล้างฉบับร่างฟอร์มที่ค้างไว้ (มีข้อมูลผู้ป่วย) กันคนถัดไปที่ใช้เครื่องเดียวกันเห็น
      try { sessionStorage.removeItem("dispense-form-draft-v1"); } catch { /* ignore */ }
      await signOut();
      Swal.fire({
        icon: "success",
        title: "ออกจากระบบแล้ว",
        timer: 1200,
        showConfirmButton: false,
      });
    }
  };

  // ฟังก์ชันจัดฟอร์แมตวันเวลาภาษาไทยให้สวยงามและเป็นปัจจุบันจริง
  const updateDateTime = () => {
    const now = new Date();
    const days = [
      "วันอาทิตย์", "วันจันทร์", "วันอังคาร", "วันพุธ", "วันพฤหัสบดี", "วันศุกร์", "วันเสาร์"
    ];
    const months = [
      "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
      "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม"
    ];

    const dayName = days[now.getDay()];
    const date = now.getDate();
    const monthName = months[now.getMonth()];
    const thaiYear = now.getFullYear() + 543;

    const timeStr = `${String(now.getHours()).padStart(2, "0")}:${String(
      now.getMinutes()
    ).padStart(2, "0")}:${String(now.getSeconds()).padStart(2, "0")}`;

    setCurrentDateTime(`${dayName}ที่ ${date} ${monthName} ${thaiYear} | ${timeStr} น.`);
  };

  // อัปเดตเวลาครั้งแรก และทุกๆ 1 วินาทีเพื่อให้เวลาเดินตลอด (หรืออัปเดตเมื่อกด Refresh)
  useEffect(() => {
    updateDateTime();
    const timer = setInterval(updateDateTime, 1000);
    return () => clearInterval(timer);
  }, [refreshKey]);

  const handleRefresh = () => {
    setIsRefreshing(true);
    setRefreshKey((k) => k + 1);
    setTimeout(() => setIsRefreshing(false), 600);
  };

  const [datePart, timePart] = currentDateTime.split(" | ");

  return (
    <div className="av-app flex min-h-screen w-full flex-col justify-between p-3 font-['Kanit'] sm:p-4 md:p-6">

      <div className="mx-auto w-full max-w-[1600px] flex-grow space-y-4 md:space-y-5">

        {/* ================= Header ================= */}
        <header className="av-card av-header relative overflow-hidden rounded-3xl p-4 md:p-5">
          <div className="av-gradient-line pointer-events-none absolute inset-x-0 bottom-0 h-[3px]" />

          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            {/* ฝั่งซ้าย: โลโก้ + ชื่อระบบ */}
            <div className="flex min-w-0 items-center gap-3 sm:gap-4">
              <div className="av-card h-14 w-14 flex-shrink-0 rounded-2xl p-1.5 sm:h-16 sm:w-16 md:h-20 md:w-20" style={{ background: "#ffffff" }}>
                <img src={avdcLogo} alt="AVDC Logo" className="h-full w-full object-contain" />
              </div>
              <div className="min-w-0">
                <p className="av-chip-primary mb-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-wider">
                  <Pill className="h-3 w-3" /> AVDC · Dispensing
                </p>
                <h1 className="av-brand-title text-base font-extrabold leading-tight tracking-tight sm:text-xl md:text-2xl">
                  ระบบบันทึกจ่ายยา Antidote &amp; Vital Drug
                </h1>
                <p className="av-muted mt-0.5 text-sm font-semibold md:text-base">
                  กลุ่มงานเภสัชกรรม รพ.กุมภวาปี
                </p>
              </div>
            </div>

            {/* ฝั่งขวา: เวลา / ธีม / ผู้ใช้ */}
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center xl:justify-end">
              {/* วันที่และเวลาปัจจุบัน */}
              <div className="av-glass flex items-center justify-between gap-3 rounded-2xl px-3 py-2">
                <div className="flex items-center gap-2.5">
                  <span className="av-icon-badge-primary flex h-9 w-9 items-center justify-center rounded-xl">
                    <Calendar className="h-[18px] w-[18px]" />
                  </span>
                  <div className="leading-tight">
                    <span className="av-faint block text-[10.5px] font-bold uppercase tracking-wider">
                      วันที่และเวลาอัปเดตล่าสุด
                    </span>
                    <span className="av-text block whitespace-nowrap text-[13px] font-bold">
                      {datePart}
                      {timePart && <span className="av-c-primary ml-1.5 tabular-nums">{timePart}</span>}
                    </span>
                  </div>
                </div>
                <button
                  onClick={handleRefresh}
                  disabled={isRefreshing}
                  className="av-btn-ghost rounded-xl p-2 active:scale-95"
                  title="รีเฟรชข้อมูล"
                >
                  <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin av-c-primary" : ""}`} />
                </button>
              </div>

              {/* ปรับโหมดสว่าง / มืด */}
              <div className="av-glass flex items-center justify-between gap-2 rounded-2xl px-2 py-1.5 sm:justify-start">
                <span className="av-faint pl-1 text-[11px] font-bold sm:hidden">ธีม</span>
                <ThemeToggle mode={themeMode} onChange={setThemeMode} />
              </div>

              {/* ผู้ใช้ที่ล็อกอินอยู่ + ปุ่มออกจากระบบ */}
              <div className="av-glass flex items-center justify-between gap-2 rounded-2xl px-2 py-1.5">
                <div className="flex min-w-0 items-center gap-2 pl-1">
                  <span className="av-icon-badge-green flex h-8 w-8 shrink-0 items-center justify-center rounded-xl">
                    <UserCircle2 className="h-[18px] w-[18px]" />
                  </span>
                  <span className="av-text max-w-[160px] truncate text-sm font-bold">
                    {profile?.full_name || "เจ้าหน้าที่จ่ายยา"}
                  </span>
                </div>
                <button
                  onClick={handleLogout}
                  className="av-btn-danger-soft flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-sm font-bold active:scale-95"
                  title="ออกจากระบบ"
                >
                  <LogOut className="h-4 w-4" />
                  <span className="hidden sm:inline">ออกจากระบบ</span>
                </button>
              </div>
            </div>
          </div>
        </header>

        {/* ================= ฟอร์ม + ประวัติ ================= */}
        <div className="grid grid-cols-1 items-stretch gap-4 md:gap-5 lg:grid-cols-12">
          <div className="h-full lg:col-span-5">
            <DispenseForm
              editingRow={editingRow}
              onCancelEdit={() => setEditingRow(null)}
              onSaved={() => {
                setEditingRow(null);
                setRefreshKey((k) => k + 1);
              }}
            />
          </div>

          <div className="h-full lg:col-span-7">
            <DispenseHistory
              refreshKey={refreshKey}
              editingId={editingRow?.id}
              onEditRequest={(row) => setEditingRow(row)}
            />
          </div>
        </div>

      </div>

      {/* ================= Footer ================= */}
      <footer className="relative mt-10 w-full py-6">
        <div className="av-gradient-line pointer-events-none absolute inset-x-1/4 top-0 h-[2px] rounded-full opacity-70" />
        <div className="mx-auto flex max-w-[1600px] flex-col items-center justify-center gap-2 px-4 text-center">
          <div className="flex items-center gap-2">
            <span className="av-icon-badge-primary rounded-lg p-1.5">
              <Pill className="h-4 w-4" />
            </span>
            <span className="av-text text-sm font-bold">กลุ่มงานเภสัชกรรม รพ.กุมภวาปี</span>
          </div>
          <div className="av-muted flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-sm">
            <span className="font-semibold">© 2026 ระบบบันทึกจ่ายยา Antidote</span>
            <span className="av-faint">•</span>
            <span className="font-semibold">พัฒนาโดย สายัญ ธุนันทา</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
