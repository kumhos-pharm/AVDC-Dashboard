import { useState } from "react";
import { useNavigate, useLocation, Navigate } from "react-router-dom";
import { LogIn, Loader2, Eye, EyeOff, AlertCircle, CheckCircle2 } from "lucide-react";
import Swal from "sweetalert2";
import avdcLogo from "./assets/avdc-logo-dark.png";
import { useAuth } from "./AuthContext";

const BLUE = "#1d6fe8";
const BLUE_DARK = "#155bc4";
const BRAND_GRADIENT = "linear-gradient(90deg, #1d6fe8, #4a9bd1, #15935a)";
const USERNAME_DOMAIN = "avdc.local";

export default function LoginPage({
  title = "ระบบบันทึกจ่ายยา AVDC",
  subtitle = "สำหรับเจ้าหน้าที่บันทึกจ่ายยา Antidote & Vital Drug",
  subtitle2 = "กลุ่มงานเภสัชกรรม รพ.กุมภวาปี",
  tagline = "",
  defaultRedirect = "/admin/dashboard",
  usernameMode = false,
}) {
  const { session, loading: authLoading, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  if (!authLoading && session) {
    const redirectTo = location.state?.from?.pathname || defaultRedirect;
    return <Navigate to={redirectTo} replace />;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setErrorMsg("");
    if (!email.trim() || !password) {
      const msg = "กรุณากรอกชื่อผู้ใช้และรหัสผ่านให้ครบ";
      if (usernameMode) {
        Swal.fire({ icon: "warning", title: "กรอกข้อมูลไม่ครบ", text: msg, confirmButtonColor: BLUE });
      } else {
        setErrorMsg(msg);
      }
      return;
    }
    const typed = email.trim();
    const loginEmail = typed.includes("@") ? typed : `${typed}@${USERNAME_DOMAIN}`;
    setSubmitting(true);
    const { error } = await signIn(loginEmail, password);
    setSubmitting(false);
    if (error) {
      const friendlyMsg =
        error.message === "Invalid login credentials"
          ? "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง"
          : "เข้าสู่ระบบไม่สำเร็จ: " + error.message;
      if (usernameMode) {
        Swal.fire({ icon: "error", title: "เข้าสู่ระบบไม่สำเร็จ", text: friendlyMsg, confirmButtonText: "ลองอีกครั้ง", confirmButtonColor: BLUE });
      } else {
        setErrorMsg(friendlyMsg);
      }
      return;
    }
    const redirectTo = location.state?.from?.pathname || defaultRedirect;
    if (usernameMode) {
      Swal.fire({ icon: "success", title: "เข้าสู่ระบบสำเร็จ", timer: 1200, showConfirmButton: false })
        .then(() => navigate(redirectTo, { replace: true }));
    } else {
      navigate(redirectTo, { replace: true });
    }
  }

  const features = [
    "บันทึกการจ่ายยาได้รวดเร็ว ตัดสต็อกอัตโนมัติ",
    "ติดตามสต็อกยาทุกหน่วยงาน แบบ Real-time",
    "ออกจากระบบอัตโนมัติเมื่อไม่มีการใช้งาน",
  ];

  return (
    <div
      className="min-h-screen w-full flex items-center justify-center p-3 sm:p-4 md:p-6 font-['Kanit']"
      style={{
        backgroundColor: "#071a42",
        backgroundImage:
          "radial-gradient(circle at 18% 20%, rgba(29,111,232,.28), transparent 45%), radial-gradient(circle at 85% 85%, rgba(21,147,90,.18), transparent 40%)",
      }}
    >
      <div className="relative w-full max-w-4xl overflow-hidden rounded-2xl sm:rounded-3xl shadow-2xl ring-1 ring-white/10 flex flex-col md:flex-row">
        {/* แถบไล่สีฟ้า→เขียว (ชุดเดียวกับหน้าบันทึกจ่ายยาและแดชบอร์ด) */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 h-1" style={{ background: BRAND_GRADIENT }} />

        {/* ===== ฝั่งซ้าย / บน (mobile): แบนเนอร์ ===== */}
        <div
          className="relative overflow-hidden flex flex-col items-center justify-center gap-4 md:gap-5
                     px-6 py-8 sm:px-10 sm:py-10 md:py-14 md:w-[46%]"
          style={{
            backgroundColor: "#12306e",
            backgroundImage:
              "radial-gradient(circle at 20% 15%, rgba(29,111,232,.35), transparent 50%), radial-gradient(circle at 80% 85%, rgba(61,220,154,.14), transparent 45%), linear-gradient(160deg, #163a80 0%, #0b1f4d 100%)",
          }}
        >
          {/* วงกลมประดับ */}
          <div className="pointer-events-none absolute" style={{ width: 280, height: 280, borderRadius: "50%", border: "36px solid rgba(91,151,255,0.08)", bottom: -80, right: -80 }} />
          <div className="pointer-events-none absolute" style={{ width: 160, height: 160, borderRadius: "50%", border: "24px solid rgba(61,220,154,0.08)", top: -45, left: 35 }} />

          {/* โลโก้ — เล็กลงบน mobile */}
          <img
            src={avdcLogo}
            alt="AVDC Logo"
            className="relative z-10 w-24 h-24 sm:w-32 sm:h-32 md:w-40 md:h-40 object-contain"
            style={{ filter: "drop-shadow(0 4px 20px rgba(0,0,0,0.45))" }}
          />

          {/* ชื่อระบบ */}
          <div className="relative z-10 text-center">
            <h1 className="text-lg sm:text-xl md:text-2xl font-bold text-white leading-snug">{title}</h1>
            {subtitle && (
              <p className="mt-1 text-xs sm:text-sm font-medium" style={{ color: "#c3d3f0" }}>{subtitle}</p>
            )}
            {subtitle2 && (
              <p className="text-xs sm:text-sm font-medium" style={{ color: "#c3d3f0" }}>{subtitle2}</p>
            )}
          </div>

          {/* เส้นแบ่ง — ซ่อนบน mobile เล็กมาก */}
          <div className="relative z-10 w-full hidden sm:block" style={{ height: 1, background: "rgba(255,255,255,0.14)" }} />

          {/* Feature list — ซ่อนบน mobile เพื่อประหยัดพื้นที่ แสดงตั้งแต่ sm ขึ้นไป */}
          <ul className="relative z-10 hidden sm:flex flex-col gap-2.5 w-full">
            {features.map((f, i) => (
              <li key={i} className="flex items-center gap-3">
                <span
                  className="flex-shrink-0 flex items-center justify-center rounded-full"
                  style={{ width: 22, height: 22, background: "rgba(61,220,154,0.14)", border: "1px solid rgba(61,220,154,0.35)" }}
                >
                  <CheckCircle2 style={{ width: 12, height: 12, color: "#3ddc9a" }} />
                </span>
                <span className="text-xs sm:text-sm" style={{ color: "#dbe6f7" }}>{f}</span>
              </li>
            ))}
          </ul>

          {/* เครดิต */}
          <p className="relative z-10 text-[10px] sm:text-xs" style={{ color: "rgba(255,255,255,0.6)" }}>
            พัฒนาโดย สายัญ ธุนันทา · © 2026
          </p>
        </div>

        {/* ===== ฝั่งขวา / ล่าง (mobile): ฟอร์ม ===== */}
        <div className="flex flex-col justify-center bg-white px-6 py-8 sm:px-8 sm:py-10 md:px-10 md:py-12 md:flex-1">

          <h2 className="text-xl sm:text-2xl font-bold mb-1" style={{ color: "#0d2a63" }}>เข้าสู่ระบบ</h2>
          <p className="text-xs sm:text-sm mb-6 sm:mb-8" style={{ color: "#64748b" }}>กรุณากรอกชื่อผู้ใช้และรหัสผ่าน</p>

          {/* error inline (admin mode) */}
          {!usernameMode && errorMsg && (
            <div className="mb-4 flex items-start gap-2 rounded-xl px-4 py-3 text-xs sm:text-sm"
              style={{ background: "#fef2f2", border: "1px solid #fecaca", color: "#991b1b" }}>
              <AlertCircle style={{ width: 16, height: 16, flexShrink: 0, marginTop: 1 }} />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="flex flex-col gap-0">
            {/* ชื่อผู้ใช้ */}
            <label className="text-xs font-semibold mb-1.5" style={{ color: "#374151" }}>ชื่อผู้ใช้</label>
            <input
              type="text"
              autoComplete="username"
              autoCapitalize="none"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="ชื่อผู้ใช้"
              className="mb-4 w-full rounded-xl px-4 py-3 text-sm outline-none transition"
              style={{ border: "1.5px solid #e2e8f0", background: "#f8fafc", color: "#1e293b" }}
              onFocus={(e) => { e.target.style.borderColor = BLUE; e.target.style.background = "#fff"; e.target.style.boxShadow = "0 0 0 4px rgba(29,111,232,0.15)"; }}
              onBlur={(e) => { e.target.style.borderColor = "#e2e8f0"; e.target.style.background = "#f8fafc"; e.target.style.boxShadow = "none"; }}
            />

            {/* รหัสผ่าน */}
            <label className="text-xs font-semibold mb-1.5" style={{ color: "#374151" }}>รหัสผ่าน</label>
            <div className="relative mb-2">
              <input
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl px-4 py-3 pr-11 text-sm outline-none transition"
                style={{ border: "1.5px solid #e2e8f0", background: "#f8fafc", color: "#1e293b" }}
                onFocus={(e) => { e.target.style.borderColor = BLUE; e.target.style.background = "#fff"; e.target.style.boxShadow = "0 0 0 4px rgba(29,111,232,0.15)"; }}
                onBlur={(e) => { e.target.style.borderColor = "#e2e8f0"; e.target.style.background = "#f8fafc"; e.target.style.boxShadow = "none"; }}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "ซ่อนรหัสผ่าน" : "แสดงรหัสผ่าน"}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 transition-colors"
                style={{ color: "#94a3b8" }}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff style={{ width: 18, height: 18 }} /> : <Eye style={{ width: 18, height: 18 }} />}
              </button>
            </div>

            {/* ปุ่ม login */}
            <button
              type="submit"
              disabled={submitting}
              className="mt-5 sm:mt-6 flex w-full items-center justify-center gap-2 rounded-xl py-3 sm:py-3.5 text-sm sm:text-base font-semibold text-white transition-all active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed"
              style={{ background: `linear-gradient(135deg, ${BLUE}, ${BLUE_DARK})`, boxShadow: `0 10px 24px -12px ${BLUE}` }}
              onMouseEnter={(e) => !submitting && (e.currentTarget.style.filter = "brightness(1.1)")}
              onMouseLeave={(e) => (e.currentTarget.style.filter = "")}
            >
              {submitting ? <Loader2 className="animate-spin" style={{ width: 18, height: 18 }} /> : <LogIn style={{ width: 18, height: 18 }} />}
              {submitting ? "กำลังเข้าสู่ระบบ..." : "เข้าสู่ระบบ"}
            </button>
          </form>

          <p className="mt-4 text-center text-xs" style={{ color: "#64748b" }}>
            ออกจากระบบอัตโนมัติเมื่อไม่มีการใช้งาน 10 นาที
          </p>
        
        </div>
      </div>
    </div>
  );
}
