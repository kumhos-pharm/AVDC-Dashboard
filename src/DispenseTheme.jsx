import React, { useEffect, useState } from "react";
import { Sun, Moon, Monitor } from "lucide-react";

// เก็บค่าธีมที่ผู้ใช้เลือกไว้ในเครื่อง (localStorage) — เปิดหน้าใหม่ก็ยังจำค่าเดิม
// ค่าที่เป็นไปได้: "light" | "dark" | "system" (ตามการตั้งค่าของเครื่อง)
const STORAGE_KEY = "avdc-dispense-theme";

function readStoredMode() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return v === "light" || v === "dark" || v === "system" ? v : "system";
  } catch {
    return "system";
  }
}

function systemPrefersDark() {
  try {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  } catch {
    return false;
  }
}

export function useDispenseTheme() {
  const [mode, setMode] = useState(readStoredMode);
  const [systemDark, setSystemDark] = useState(systemPrefersDark);

  // ติดตามการเปลี่ยนธีมของระบบปฏิบัติการ (ใช้ตอนเลือก "อัตโนมัติ")
  useEffect(() => {
    let mq;
    try {
      mq = window.matchMedia("(prefers-color-scheme: dark)");
    } catch {
      return undefined;
    }
    const onChange = (e) => setSystemDark(e.matches);
    if (mq.addEventListener) mq.addEventListener("change", onChange);
    else if (mq.addListener) mq.addListener(onChange);
    return () => {
      if (mq.removeEventListener) mq.removeEventListener("change", onChange);
      else if (mq.removeListener) mq.removeListener(onChange);
    };
  }, []);

  const resolved = mode === "system" ? (systemDark ? "dark" : "light") : mode;

  // ใส่ attribute ไว้ที่ <html> เพื่อให้ popup ของ SweetAlert (ที่อยู่นอกหน้า) เปลี่ยนธีมตามด้วย
  // และลบออกเมื่อออกจากหน้านี้ ไม่ให้กระทบหน้าอื่น (เช่นแดชบอร์ด/หน้า Admin)
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-avdc-theme", resolved);
    return () => root.removeAttribute("data-avdc-theme");
  }, [resolved]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, mode);
    } catch {
      /* ถูกบล็อก — ข้าม */
    }
  }, [mode]);

  return { mode, setMode, resolved };
}

const OPTIONS = [
  { value: "light", label: "สว่าง", Icon: Sun },
  { value: "dark", label: "มืด", Icon: Moon },
  { value: "system", label: "อัตโนมัติ", Icon: Monitor },
];

export function ThemeToggle({ mode, onChange }) {
  return (
    <div
      role="radiogroup"
      aria-label="ปรับโหมดสว่าง/มืด"
      className="av-theme-toggle inline-flex items-center gap-0.5 rounded-xl p-1"
    >
      {OPTIONS.map(({ value, label, Icon }) => {
        const active = mode === value;
        return (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(value)}
            title={`โหมด${label}`}
            className={`av-theme-btn flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold ${active ? "is-active" : ""}`}
          >
            <Icon className="h-4 w-4" />
            <span className="hidden sm:inline">{label}</span>
          </button>
        );
      })}
    </div>
  );
}
