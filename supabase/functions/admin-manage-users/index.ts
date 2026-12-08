// Supabase Edge Function: admin-manage-users
// 用途：僅限「總管理者 (admin)」安全地開設、停用/啟用、重設密碼或永久刪除任何教師/學生帳號。
// 部署指令：supabase functions deploy admin-manage-users

import { serve } from "https://deno.land/std@0.177.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

    const authHeader = req.headers.get("Authorization") ?? "";
    const callerClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: userData, error: userErr } = await callerClient.auth.getUser();
    if (userErr || !userData.user) {
      return new Response(JSON.stringify({ error: "未登入" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: callerProfile } = await adminClient
      .from("profiles")
      .select("role, is_active")
      .eq("id", userData.user.id)
      .single();

    if (!callerProfile || callerProfile.role !== "admin" || !callerProfile.is_active) {
      return new Response(JSON.stringify({ error: "權限不足：僅總管理者可執行此操作" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { action } = body;

    if (action === "create_user") {
      const { email, password, display_name, role, class_id, class_name, seat_number } = body;
      if (!email || !password || !display_name || !["teacher", "student", "admin"].includes(role)) {
        return new Response(JSON.stringify({ error: "參數不完整或角色無效" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
        email: String(email).trim().toLowerCase(),
        password: String(password),
        email_confirm: true,
        user_metadata: { display_name, role },
      });

      if (createErr || !created.user) {
        return new Response(JSON.stringify({ error: createErr?.message || "建立失敗" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }

      let targetClassId = class_id || null;
      if (role === "teacher" && class_name) {
        const joinCode = Math.random().toString(36).slice(2, 8).toUpperCase();
        const { data: cls } = await adminClient
          .from("classes")
          .insert({ name: class_name, join_code: joinCode, teacher_id: created.user.id })
          .select()
          .single();
        if (cls) targetClassId = cls.id;
      }

      await adminClient.from("profiles").upsert({
        id: created.user.id,
        role,
        display_name,
        email: String(email).trim().toLowerCase(),
        class_id: targetClassId,
        seat_number: seat_number || null,
        is_active: true,
      });

      return new Response(JSON.stringify({ ok: true, user_id: created.user.id }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "toggle_active") {
      const { target_user_id, is_active } = body;
      if (target_user_id === userData.user.id) {
        return new Response(JSON.stringify({ error: "無法停用自己目前登入的總管理者帳號" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      await adminClient.from("profiles").update({ is_active: Boolean(is_active) }).eq("id", target_user_id);
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    if (action === "delete_user") {
      const { target_user_id } = body;
      if (target_user_id === userData.user.id) {
        return new Response(JSON.stringify({ error: "無法刪除自己目前登入的總管理者帳號" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      const { error: delErr } = await adminClient.auth.admin.deleteUser(target_user_id);
      if (delErr) {
        return new Response(JSON.stringify({ error: delErr.message }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      return new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ error: "未知的 action" }), {
      status: 400,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
