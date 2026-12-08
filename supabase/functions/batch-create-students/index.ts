// Supabase Edge Function: batch-create-students
// 用途：讓已驗證的「教師」透過試算表名單安全地批次建立學生帳號，不暴露 service_role_key 至前端。
// 部署指令：supabase functions deploy batch-create-students

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface StudentRow {
  seat_number: string;
  display_name: string;
  email: string;
  password: string;
}

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    // 1. 驗證呼叫者身分是否為教師
    const authHeader = req.headers.get("Authorization") ?? "";
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userErr } = await callerClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "未授權的請求，請先登入教師帳號" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: profile } = await adminClient
      .from("profiles")
      .select("role, class_id")
      .eq("id", userData.user.id)
      .single();

    if (!profile || !["teacher", "admin"].includes(profile.role)) {
      return new Response(JSON.stringify({ error: "權限不足：僅教師可批次建立學生帳號" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { class_id, students } = (await req.json()) as {
      class_id?: string;
      students: StudentRow[];
    };

    const targetClassId = class_id || profile.class_id;
    if (!targetClassId || !Array.isArray(students) || students.length === 0) {
      return new Response(JSON.stringify({ error: "缺少班級 ID 或學生名單" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const results: Array<{ email: string; ok: boolean; message: string }> = [];

    for (const row of students) {
      const email = String(row.email || "").trim().toLowerCase();
      const password = String(row.password || "").trim();
      const displayName = String(row.display_name || "").trim();
      const seatNumber = String(row.seat_number || "").trim();

      if (!email || password.length < 6 || !displayName) {
        results.push({ email: email || "(空白)", ok: false, message: "欄位不完整或密碼少於 6 碼" });
        continue;
      }

      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email,
        password,
        email_confirm: true,
        user_metadata: { display_name: displayName, role: "student" },
      });

      if (createErr || !created.user) {
        results.push({ email, ok: false, message: createErr?.message || "建立失敗" });
        continue;
      }

      const { error: profErr } = await adminClient.from("profiles").upsert({
        id: created.user.id,
        role: "student",
        display_name: displayName,
        class_id: targetClassId,
        seat_number: seatNumber,
        student_code: email.split("@")[0],
      });

      if (profErr) {
        results.push({ email, ok: false, message: profErr.message });
      } else {
        results.push({ email, ok: true, message: "建立成功" });
      }
    }

    return new Response(JSON.stringify({ results }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
