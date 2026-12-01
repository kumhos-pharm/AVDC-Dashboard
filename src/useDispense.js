import { useState, useEffect, useCallback } from "react";
import { supabase } from "./supabaseClient";

// รายชื่อยา + หน่วยงาน สำหรับ dropdown ในฟอร์ม
export function useDrugsAndDepartments() {
  const [drugs, setDrugs] = useState([]);
  const [allDepartments, setAllDepartments] = useState([]);

  const reloadDepartments = useCallback(async () => {
    const { data } = await supabase.from("departments").select("*").order("sort_order");
    setAllDepartments(data ?? []);
  }, []);

  useEffect(() => {
    supabase.from("drugs").select("*").order("name").then(({ data }) => setDrugs(data ?? []));
    reloadDepartments();
  }, [reloadDepartments]);

  // departments = เฉพาะหน่วยงานที่ไม่ถูกซ่อน (ใช้ใน dropdown ของฟอร์มต่าง ๆ)
  // allDepartments = รวมหน่วยงานที่ถูกซ่อน (ใช้ในหน้าจัดการหน่วยงาน)
  // ถ้ายังไม่มีคอลัมน์ is_active ค่าจะเป็น undefined ซึ่งถือว่าแสดงตามปกติ
  const departments = allDepartments.filter((d) => d.is_active !== false);

  return { drugs, departments, allDepartments, reloadDepartments };
}

// เพิ่มหน่วยงานใหม่ (ต่อท้ายลำดับสุดท้าย) คืนค่า { data, error }
export async function addDepartment(name) {
  const trimmed = (name || "").trim();
  if (!trimmed) return { data: null, error: new Error("กรุณากรอกชื่อหน่วยงาน") };

  const { data: existing, error: fetchErr } = await supabase
    .from("departments")
    .select("name, sort_order");
  if (fetchErr) return { data: null, error: fetchErr };

  if ((existing ?? []).some((d) => (d.name || "").trim().toLowerCase() === trimmed.toLowerCase())) {
    return { data: null, error: new Error(`มีหน่วยงานชื่อ "${trimmed}" อยู่แล้ว`) };
  }

  const nextOrder = (existing ?? []).reduce((m, d) => Math.max(m, d.sort_order ?? 0), 0) + 1;
  const { data, error } = await supabase
    .from("departments")
    .insert({ name: trimmed, sort_order: nextOrder })
    .select()
    .single();
  return { data, error };
}

// ค้นหา "ล็อตยาที่จ่ายได้จริง" ของหน่วยงานที่เลือก เรียงหมดอายุก่อน (FEFO)
// ต้องมี departmentId ก่อนถึงจะค้นหาได้ เพราะสต็อกแยกเก็บตามหน่วยงาน
export function useDrugLotSearch(departmentId, query) {
  const [lots, setLots] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    if (!departmentId || !query.trim()) {
      setLots([]);
      return;
    }
    setLoading(true);
    supabase
      .from("v_dispensable_lots")
      .select("*")
      .eq("department_id", departmentId)
      .ilike("drug_name", `%${query.trim()}%`)
      .order("exp_date", { ascending: true, nullsFirst: false })
      .limit(15)
      .then(({ data }) => {
        if (active) {
          setLots(data ?? []);
          setLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [departmentId, query]);

  return { lots, loading };
}

// ประวัติการจ่ายล่าสุด พร้อมค้นหาด้วย HN / ชื่อผู้ป่วย / ชื่อยา
export function useDispenseHistory(searchTerm) {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    // รวมทั้งรายการ "จ่ายยาผู้ป่วย" (dispense) และ "เติมยาหน่วยงาน" (replenish_out/replenish_in)
    // ให้แสดงในประวัติเดียวกัน — ฝั่ง UI (DispenseHistory.jsx) จะแยกดีไซน์การ์ดตาม r.reason เอง
    const { data } = await supabase
      .from("v_recent_dispenses")
      .select("*")
      .in("reason", ["dispense", "replenish_out", "replenish_in"])
      .order("created_at", { ascending: false })
      .limit(50);

    const dispenseRows = data ?? [];

    // ดึงยอดคงเหลือ "ปัจจุบัน" ของล็อตที่เคยจ่ายไป มาผูกกับประวัติแต่ละรายการ (แสดงเป็น "คงเหลือ")
    // จับคู่ด้วย lot_row_id (แม่นยำ 100% เพราะอ้าง drug_lots.id ตรง ๆ) เป็นหลัก
    // ส่วนรายการเก่าก่อนมีคอลัมน์ lot_row_id จะ fallback ไปจับคู่ด้วย department_id + drug_id + lot (ข้อความ) แทน
    if (dispenseRows.length > 0) {
      const lotRowIds = [...new Set(dispenseRows.map((r) => r.lot_row_id).filter(Boolean))];
      const departmentIds = [...new Set(dispenseRows.map((r) => r.department_id).filter(Boolean))];
      const drugIds = [...new Set(dispenseRows.map((r) => r.drug_id).filter(Boolean))];
      const rowIds = [...new Set(dispenseRows.map((r) => r.id).filter(Boolean))];

      const [byIdRes, byTextRes, deptRes, drugRes, movementRes] = await Promise.all([
        lotRowIds.length > 0
          ? supabase.from("drug_lots").select("id, quantity").in("id", lotRowIds)
          : Promise.resolve({ data: [] }),
        supabase
          .from("drug_lots")
          .select("id, department_id, drug_id, lot, quantity, exp_date")
          .in("department_id", departmentIds)
          .in("drug_id", drugIds),
        // ชื่อหน่วยงาน — ใช้แสดง "หน่วยงานที่เติม/หน่วยงานที่จ่าย" ในการ์ดประวัติ
        departmentIds.length > 0
          ? supabase.from("departments").select("id, name").in("id", departmentIds)
          : Promise.resolve({ data: [] }),
        // ดึง "รูปแบบยา" ตรงจากตาราง drugs ด้วย drug_id เสมอ ไม่พึ่ง view (view อาจไม่มีคอลัมน์นี้ หรือคอลัมน์ไม่ตรง
        // ทำให้ก่อนหน้านี้รูปแบบยาในประวัติดึงไม่ตรง/ไม่ขึ้นเลย)
        drugIds.length > 0
          ? supabase.from("drugs").select("id, form, strength").in("id", drugIds)
          : Promise.resolve({ data: [] }),
        // ดึง transfer_group_id, batch_group_id, created_at ตรงจาก stock_movements ด้วย id เสมอ
        // เผื่อ view ยังไม่มีคอลัมน์นี้ (สาเหตุที่ปุ่ม "ยกเลิกการเติมยา" ใช้งานไม่ได้/เป็นสีเทาค้าง
        // เพราะ r.transfer_group_id เป็น undefined ตลอด) — batch_group_id ใช้รวมยาหลายรายการที่จ่าย
        // พร้อมกันในครั้งเดียวให้แสดงเป็นการ์ดเดียวในประวัติ
        rowIds.length > 0
          ? supabase
              .from("stock_movements")
              .select("id, transfer_group_id, batch_group_id, created_at")
              .in("id", rowIds)
          : Promise.resolve({ data: [] }),
      ]);

      const idMap = new Map();
      (byIdRes.data ?? []).forEach((l) => idMap.set(l.id, l.quantity));

      const lotMap = new Map();
      (byTextRes.data ?? []).forEach((l) => {
        lotMap.set(`${l.department_id}|${l.drug_id}|${l.lot}`, l.quantity);
      });

      // รวมทุกล็อตที่ "ยังมีของ" ของยาตัวเดียวกันในหน่วยงานเดียวกัน (เรียงหมดอายุก่อน) ไว้แสดงในการ์ดประวัติ
      const lotsByDrug = new Map();
      (byTextRes.data ?? []).forEach((l) => {
        if (!(l.quantity > 0)) return;
        const k = `${l.department_id}|${l.drug_id}`;
        if (!lotsByDrug.has(k)) lotsByDrug.set(k, []);
        lotsByDrug.get(k).push({ id: l.id, lot: l.lot, quantity: l.quantity, exp_date: l.exp_date });
      });
      lotsByDrug.forEach((arr) =>
        arr.sort((a, b) => (a.exp_date || "9999-12-31").localeCompare(b.exp_date || "9999-12-31"))
      );

      const deptMap = new Map();
      (deptRes.data ?? []).forEach((d) => deptMap.set(String(d.id), d.name));

      const drugMap = new Map();
      (drugRes.data ?? []).forEach((d) => drugMap.set(String(d.id), d));

      const movementMap = new Map();
      (movementRes.data ?? []).forEach((m) =>
        movementMap.set(m.id, {
          transfer_group_id: m.transfer_group_id,
          batch_group_id: m.batch_group_id,
          created_at: m.created_at,
        })
      );

      dispenseRows.forEach((r) => {
        if (r.lot_row_id && idMap.has(r.lot_row_id)) {
          r.remaining_qty = idMap.get(r.lot_row_id);
        } else {
          const key = `${r.department_id}|${r.drug_id}|${r.lot}`;
          r.remaining_qty = lotMap.has(key) ? lotMap.get(key) : null;
        }
        r.department_name = deptMap.get(String(r.department_id)) || null;

        const allLots = lotsByDrug.get(`${r.department_id}|${r.drug_id}`) || [];
        r.all_lots = allLots;
        r.total_remaining = allLots.reduce((sum, l) => sum + (l.quantity || 0), 0);

        const drugInfo = drugMap.get(String(r.drug_id));
        r.drug_form = drugInfo?.form || r.drug_form || r.form || null;
        // เผื่อรายการเก่าที่บันทึกความแรงไว้ในประวัติเองแล้ว ให้ยึดค่าของประวัติก่อน ถ้าไม่มีค่อย fallback ไปที่ตัวยา
        r.strength = r.strength || drugInfo?.strength || null;

        if (movementMap.has(r.id)) {
          const mv = movementMap.get(r.id);
          r.transfer_group_id = mv.transfer_group_id;
          r.batch_group_id = mv.batch_group_id;
          // เขียนทับ created_at ด้วยค่าตรงจาก stock_movements เสมอ (แม่นยำกว่า view)
          if (mv.created_at) r.created_at = mv.created_at;
        }
      });
    }

    // รวมรายการ "จ่ายยา" (ไม่รวม replenish) ที่มี batch_group_id เดียวกันให้เป็นการ์ดเดียว
    // เพราะจ่ายพร้อมกันในครั้งเดียวจากตะกร้ายาหลายรายการ — เก็บยาแต่ละตัวไว้ใน r.items
    // แถวที่ไม่มี batch_group_id (จ่ายทีละ 1 ยา หรือรายการเก่าก่อนมีฟีเจอร์นี้) แสดงแบบเดิมตามปกติ ไม่ถูกรวม
    const groupedRows = [];
    const seenBatchIds = new Set();
    const seenTransferIds = new Set();

    dispenseRows.forEach((r) => {
      // การเติมยาหน่วยงาน 1 ครั้ง = แถว replenish_out (ต้นทาง) + replenish_in (ปลายทาง) ต่อ 1 Lot
      // ใช้ transfer_group_id รวมทุกแถวของการเติมครั้งนั้นให้เป็นการ์ดเดียว (รายการเก่าที่ไม่มี id นี้ยังแสดงแยกตามเดิม)
      const isReplenishRow = r.reason === "replenish_out" || r.reason === "replenish_in";
      if (isReplenishRow && r.transfer_group_id) {
        if (seenTransferIds.has(r.transfer_group_id)) return;
        seenTransferIds.add(r.transfer_group_id);

        const members = dispenseRows.filter(
          (x) =>
            x.transfer_group_id === r.transfer_group_id &&
            (x.reason === "replenish_out" || x.reason === "replenish_in")
        );
        const outs = members.filter((x) => x.reason === "replenish_out");
        const ins = members.filter((x) => x.reason === "replenish_in");
        // ใช้ฝั่งต้นทางเป็นหลัก (ได้ยอดคงเหลือที่ AVDC) ถ้าแถวต้นทางหลุดจาก limit 50 ค่อยใช้ฝั่งปลายทางแทน
        const base = outs.length > 0 ? outs : ins;
        const lead = base[0];
        const transferLots = base.map((x) => ({
          id: x.id,
          lot: x.lot,
          qty: Math.abs(x.change_qty),
          exp_date: x.exp_date,
        }));
        groupedRows.push({
          ...lead,
          isTransfer: true,
          transfer_source: outs[0]?.department_name || null,
          transfer_dest:
            ins[0]?.department_name || (outs[0]?.note || "").replace(/^เติมให้\s*/, "") || null,
          transfer_lots: transferLots,
          transfer_total: transferLots.reduce((sum, l) => sum + l.qty, 0),
        });
        return;
      }

      if (r.reason !== "dispense" || !r.batch_group_id) {
        groupedRows.push(r);
        return;
      }
      if (seenBatchIds.has(r.batch_group_id)) return; // ยาตัวถัดไปในกลุ่มเดียวกัน ถูกรวมไปแล้ว ข้ามได้เลย
      seenBatchIds.add(r.batch_group_id);

      const itemsInBatch = dispenseRows.filter((x) => x.batch_group_id === r.batch_group_id);
      // ใช้แถวแรก (เรียงตาม created_at อยู่แล้วจาก query) เป็นตัวแทนของการ์ด แนบ items ทุกยาไว้ด้วย
      groupedRows.push({
        ...r,
        isBatch: itemsInBatch.length > 1,
        items: itemsInBatch,
      });
    });

    setRows(groupedRows);
    setLoading(false);
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  const term = (searchTerm || "").trim().toLowerCase();
  const filtered = term
    ? rows.filter((r) => {
        const basicMatch = [r.patient_name, r.patient_hn, r.drug_name].some((v) =>
          (v || "").toLowerCase().includes(term)
        );
        if (basicMatch) return true;
        // การ์ดที่รวมหลายยา (isBatch) ต้องค้นหาชื่อยาทุกตัวในกลุ่มด้วย ไม่ใช่แค่ยาตัวแรกที่เป็นตัวแทนการ์ด
        if (r.isBatch && Array.isArray(r.items)) {
          return r.items.some((it) => (it.drug_name || "").toLowerCase().includes(term));
        }
        return false;
      })
    : rows;

  return { rows: filtered, loading, reload };
}

// ============================================================
// submitDispenseMultiLot — จ่ายยาข้ามหลาย Lot อัตโนมัติ (FEFO)
// ============================================================
// ใช้แทน submitDispense เมื่อจำนวนที่ต้องการจ่าย (qty) อาจมากกว่า
// ยอดคงเหลือใน Lot เดียว — ฟังก์ชันนี้จะ:
//   1. ดึง Lot ทั้งหมดของยานั้นในหน่วยงาน เรียงหมดอายุก่อน (FEFO)
//   2. แบ่งจำนวนจ่ายออกตาม Lot ไปเรื่อย ๆ จนครบ
//   3. Insert stock_movements ทีละ Lot พร้อมกัน (Promise.all)
//      โดยใช้ batch_group_id เดียวกัน เพื่อให้ประวัติรวมเป็นการ์ดเดียว
//
// payload รับค่าเดียวกับ submitDispense ยกเว้น:
//   - change_qty  : จำนวน **บวก** ที่ต้องการจ่าย (ฟังก์ชันจะแปลงเป็นลบเอง)
//   - lot         : ไม่ต้องส่ง (ฟังก์ชันดึงเองจาก DB)
//   - lot_row_id  : ไม่ต้องส่ง (ฟังก์ชันดึงเองจาก DB)
//
// คืนค่า { error, lots } โดย lots = Lot ที่ถูกใช้จ่ายจริง (เพื่อแสดงใน UI)
// คืน error "ยอดสต็อกไม่เพียงพอ" ถ้ายอดรวมทุก Lot < จำนวนที่ต้องการจ่าย
export async function submitDispenseMultiLot(payload) {
  const { change_qty, department_id, drug_id, ...rest } = payload;
  const qtyNeeded = Math.abs(change_qty); // จำนวนที่ต้องการจ่าย (บวกเสมอ)

  // 1. ดึง Lot ที่ยังมีสต็อก > 0 เรียง FEFO
  const { data: lots, error: fetchError } = await supabase
    .from("v_dispensable_lots")
    .select("id, lot, quantity, exp_date")
    .eq("department_id", department_id)
    .eq("drug_id", drug_id)
    .gt("quantity", 0)
    .order("exp_date", { ascending: true, nullsFirst: false });

  if (fetchError) return { error: fetchError, lots: [] };

  // 2. ตรวจสอบยอดรวม
  const totalAvailable = (lots ?? []).reduce((sum, l) => sum + l.quantity, 0);
  if (totalAvailable < qtyNeeded) {
    return {
      error: new Error(
        `ยอดสต็อกไม่เพียงพอ: ต้องการ ${qtyNeeded} แต่มีทั้งหมด ${totalAvailable} (รวม ${lots?.length ?? 0} Lot)`
      ),
      lots: [],
    };
  }

  // 3. แบ่งจำนวนจ่ายตาม Lot (FEFO)
  const dispenseLines = []; // [{ lotRow, qty }]
  let remaining = qtyNeeded;

  for (const lotRow of lots ?? []) {
    if (remaining <= 0) break;
    const take = Math.min(lotRow.quantity, remaining);
    dispenseLines.push({ lotRow, qty: take });
    remaining -= take;
  }

  // 4. สร้าง batch_group_id ร่วมกัน (UUID v4 ง่าย ๆ)
  const batchGroupId = crypto.randomUUID();

  // 5. Insert ทีละ Lot พร้อมกัน
  const inserts = dispenseLines.map(({ lotRow, qty }) =>
    supabase.from("stock_movements").insert({
      ...rest,
      department_id,
      drug_id,
      lot: lotRow.lot,
      lot_row_id: lotRow.id,
      change_qty: -qty, // ลบเสมอ
      reason: "dispense",
      batch_group_id: batchGroupId,
    })
  );

  const results = await Promise.all(inserts);
  const firstError = results.find((r) => r.error)?.error ?? null;
  if (firstError) return { error: firstError, lots: [] };

  // 6. สร้าง drug_targets อัตโนมัติ (เหมือน submitDispense เดิม)
  if (department_id && drug_id) {
    const { data: existing } = await supabase
      .from("drug_targets")
      .select("id")
      .eq("department_id", department_id)
      .eq("drug_id", drug_id)
      .maybeSingle();

    if (!existing) {
      await supabase.from("drug_targets").insert({
        department_id,
        drug_id,
        min_qty: null,
        max_qty: null,
      });
    }
  }

  return {
    error: null,
    lots: dispenseLines.map(({ lotRow, qty }) => ({
      lot: lotRow.lot,
      exp_date: lotRow.exp_date,
      qty_dispensed: qty,
    })),
  };
}

// บันทึกรายการจ่ายยา 1 ครั้ง — change_qty ต้องเป็นค่าลบเสมอ (จ่ายออก)
export async function submitDispense(payload) {
  const { error } = await supabase.from("stock_movements").insert({
    ...payload,
    reason: "dispense",
  });
  if (error) return { error };

  // แดชบอร์ด (v_dashboard_grid) จะแสดงยาของหน่วยงานหนึ่ง ๆ ได้ก็ต่อเมื่อมีแถว drug_targets
  // (department_id, drug_id) อยู่แล้วเท่านั้น — ถ้าหน่วยงานนี้ไม่เคยมียานี้ในรายการเป้าหมายมาก่อน
  // การจ่ายยาจะบันทึกสำเร็จ แต่จะไม่ขึ้นในแดชบอร์ดเลย จึงต้องสร้างแถวเปล่าให้อัตโนมัติ
  if (payload?.department_id && payload?.drug_id) {
    const { data: existing } = await supabase
      .from("drug_targets")
      .select("id")
      .eq("department_id", payload.department_id)
      .eq("drug_id", payload.drug_id)
      .maybeSingle();

    if (!existing) {
      await supabase.from("drug_targets").insert({
        department_id: payload.department_id,
        drug_id: payload.drug_id,
        min_qty: null,
        max_qty: null,
      });
    }
  }

  return { error: null };
}

// ลบรายการ (trigger จะคืนยอดสต็อกให้อัตโนมัติ)
export async function deleteDispense(id) {
  const { error } = await supabase.from("stock_movements").delete().eq("id", id);
  return { error };
}

// ลบทุกยาในกลุ่ม "ตะกร้าเดียวกัน" พร้อมกันทีเดียว (จ่ายหลายยาในครั้งเดียว ใช้ batch_group_id เชื่อมไว้)
// trigger คืนสต็อกให้ทุกล็อตอัตโนมัติเหมือนการลบทีละแถวปกติ
export async function deleteDispenseBatch(batchGroupId) {
  if (!batchGroupId) {
    return { error: new Error("ไม่พบรหัสกลุ่มรายการ (batch_group_id) ไม่สามารถลบทั้งกลุ่มได้") };
  }
  const { error } = await supabase.from("stock_movements").delete().eq("batch_group_id", batchGroupId);
  return { error };
}

// ยกเลิกการเติมยา 1 ครั้ง — ลบทั้งแถว replenish_out (AVDC) และ replenish_in (หน่วยงานปลายทาง) พร้อมกัน
// จับคู่ด้วย transfer_group_id เท่านั้น (แม่นยำ 100%) ไม่เดาจากยา/ล็อต/เวลา
// trigger trg_reverse_stock_movement จะยิงแยกทีละแถวที่ถูกลบ ทำให้สต็อกทั้ง 2 ฝั่งถูกคืนกลับถูกต้องในคำสั่งเดียว
// รายการเก่าก่อนมีคอลัมน์นี้ (transfer_group_id เป็น null) จะไม่สามารถยกเลิกอัตโนมัติได้ ต้องกันไว้ตั้งแต่ฝั่ง UI
export async function cancelReplenish(transferGroupId) {
  if (!transferGroupId) {
    return {
      error: new Error(
        "รายการนี้บันทึกไว้ก่อนมีระบบยกเลิกอัตโนมัติ (ไม่มี transfer_group_id) กรุณาติดต่อผู้ดูแลระบบเพื่อแก้ไขสต็อกด้วยตนเอง"
      ),
    };
  }
  const { error } = await supabase
    .from("stock_movements")
    .delete()
    .eq("transfer_group_id", transferGroupId);
  return { error };
}

// แก้ไขรายการที่จ่ายไปแล้ว
// หมายเหตุ: ไม่ใช้ .update() ตรง ๆ เพราะสต็อกถูกปรับผ่าน trigger ตอน insert/delete เท่านั้น
// (ไม่มี trigger สำหรับ update) จึงต้อง "insert รายการใหม่ก่อน แล้วค่อยลบรายการเดิม"
// ลำดับนี้เลือกเพราะถ้า insert ล้มเหลว รายการเดิมจะยังอยู่ครบ ไม่มีข้อมูลหาย
//
// การคง/แก้ created_at:
// Supabase/Postgres ตั้ง created_at เป็น DEFAULT now() ทำให้ตอน insert (ไม่ระบุ created_at)
// จะได้เวลาปัจจุบันเสมอ จึง insert ก่อน (ได้ id ของแถวใหม่) แล้วเรียก RPC update_movement_created_at
// (function ที่สร้างไว้ใน Supabase ผ่าน supabase_rpc.sql, เป็น SECURITY DEFINER) เพื่อเขียนทับ
// created_at เป็นวันที่ผู้ใช้เลือกในฟอร์ม
export async function updateDispense(id, payload) {
  // แยก created_at ออกจาก payload ก่อน insert เพราะ DEFAULT now() จะ override ค่าที่ส่งไปตรง ๆ อยู่ดี
  const { created_at: newCreatedAt, ...insertPayload } = payload;

  const { data: inserted, error: insertError } = await supabase
    .from("stock_movements")
    .insert({ ...insertPayload, reason: "dispense" })
    .select("id")
    .single();

  if (insertError) return { error: insertError };

  // patch created_at ผ่าน RPC (function ชื่อ update_movement_created_at ต้องสร้างใน Supabase ก่อน)
  if (newCreatedAt && inserted?.id) {
    const { error: patchError } = await supabase.rpc("update_movement_created_at", {
      p_id: inserted.id,
      p_created_at: newCreatedAt,
    });
    if (patchError) {
      // ถ้าเห็น warning นี้ใน console แปลว่า RPC function ยังไม่ถูกสร้างใน Supabase
      // หรือชื่อ parameter ไม่ตรง — ต้องรัน supabase_rpc.sql ก่อน
      console.warn("patch created_at ไม่สำเร็จ (เช็คว่ารัน supabase_rpc.sql แล้วหรือยัง):", patchError.message);
    }
  }

  const { error: deleteError } = await supabase.from("stock_movements").delete().eq("id", id);
  if (deleteError) {
    return {
      error: new Error(
        "บันทึกรายการที่แก้ไขสำเร็จ แต่ลบรายการเดิมไม่สำเร็จ กรุณาลบรายการเก่าด้วยตนเอง: " +
          deleteError.message
      ),
    };
  }
  return { error: null };
}

async function fetchDepartmentNames() {
  return supabase.from("departments").select("id, name");
}

// เปลี่ยนชื่อหน่วยงาน (ข้อมูลยาผูกด้วย department_id จึงตามไปอัตโนมัติ)
export async function renameDepartment(id, newName) {
  const trimmed = (newName || "").trim();
  if (!trimmed) return { error: new Error("กรุณากรอกชื่อหน่วยงาน") };

  const { data: all, error: fetchErr } = await fetchDepartmentNames();
  if (fetchErr) return { error: fetchErr };
  if ((all ?? []).some((d) => String(d.id) !== String(id) && (d.name || "").trim().toLowerCase() === trimmed.toLowerCase())) {
    return { error: new Error(`มีหน่วยงานชื่อ "${trimmed}" อยู่แล้ว`) };
  }

  const { data, error } = await supabase.from("departments").update({ name: trimmed }).eq("id", id).select();
  if (error) return { error };
  if (!data || data.length === 0) {
    return { error: new Error("แก้ไขไม่สำเร็จ (อาจยังไม่ได้ตั้งสิทธิ์ UPDATE ของตาราง departments ใน Supabase)") };
  }
  return { data: data[0], error: null };
}

// ซ่อน/แสดงหน่วยงาน (ต้องมีคอลัมน์ is_active ในตาราง departments)
export async function setDepartmentActive(id, active) {
  const { data, error } = await supabase.from("departments").update({ is_active: active }).eq("id", id).select();
  if (error) {
    const missingCol = /is_active/.test(error.message || "");
    return { error: missingCol ? new Error("ยังไม่มีคอลัมน์ is_active ในตาราง departments (ดูคำสั่ง SQL ที่แนะนำ)") : error };
  }
  if (!data || data.length === 0) {
    return { error: new Error("แก้ไขไม่สำเร็จ (อาจยังไม่ได้ตั้งสิทธิ์ UPDATE ของตาราง departments ใน Supabase)") };
  }
  return { data: data[0], error: null };
}

// ลบหน่วยงาน: อนุญาตเฉพาะหน่วยงานที่ไม่มีประวัติล็อตยาเลย (ถ้ามีให้ใช้ "ซ่อน" แทน)
export async function deleteDepartment(id) {
  const { count, error: countErr } = await supabase
    .from("drug_lots")
    .select("id", { count: "exact", head: true })
    .eq("department_id", id);
  if (countErr) return { error: countErr };
  if ((count ?? 0) > 0) {
    return { error: new Error(`หน่วยงานนี้มีประวัติล็อตยา ${count} รายการ จึงลบไม่ได้ ให้ใช้ "ซ่อน" แทน`) };
  }

  const { data, error } = await supabase.from("departments").delete().eq("id", id).select();
  if (error) {
    return { error: new Error(`ลบไม่สำเร็จ: ${error.message} (ถ้ามีประวัติอื่นผูกอยู่ ให้ใช้ "ซ่อน" แทน)`) };
  }
  if (!data || data.length === 0) {
    return { error: new Error("ลบไม่สำเร็จ (อาจยังไม่ได้ตั้งสิทธิ์ DELETE ของตาราง departments ใน Supabase)") };
  }
  return { data: data[0], error: null };
}
