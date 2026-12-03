import { createHash, timingSafeEqual } from "node:crypto";
import nodemailer from "nodemailer";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createEmailProvider } from "@/lib/email/provider";
import { tr, type Vars } from "@/lib/i18n/t";

type PendingNotification = {
  id: string;
  recipient_id: string;
  type: string | null;
  title: string | null;
  body: string | null;
  data: { title?: string; body?: string; vars?: Vars } | null;
  email_status: string | null;
};

function isAuthorized(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const header = request.headers.get("authorization") ?? "";
  // Hash both sides so timingSafeEqual gets equal-length buffers.
  const expected = createHash("sha256").update(`Bearer ${secret}`).digest();
  const received = createHash("sha256").update(header).digest();
  return timingSafeEqual(expected, received);
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export async function POST(request: NextRequest) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = createAdminClient();

    // Reminders and overdue alerts are created by the database job; run it first so they go out now.
    // It never closes an account.
    const automation = await supabase.rpc("run_automations");
    if (automation.error) {
      return NextResponse.json({ error: automation.error.message }, { status: 500 });
    }

    const { data: notifications, error } = await supabase
      .from("notifications")
      .select("id, recipient_id, type, title, body, data, email_status")
      .eq("email_status", "a_envoyer")
      .order("created_at", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const pending = (notifications ?? []) as PendingNotification[];
    if (pending.length === 0) {
      return NextResponse.json({ sent: 0, results: [] });
    }

    // A configuration or read error stops here, so the notifications stay pending.
    const { transporter, from, testRecipient } = createEmailProvider();

    const { data: profiles, error: profileError } = await supabase
      .from("profiles")
      .select("id, email")
      .in("id", [...new Set(pending.map((n) => n.recipient_id))]);

    if (profileError) {
      return NextResponse.json({ error: profileError.message }, { status: 500 });
    }

    const emails = new Map((profiles ?? []).map((p) => [p.id as string, p.email as string | null]));

    const results: Array<{ id: string; status: string; to?: string; previewUrl?: string }> = [];

    for (const notification of pending) {
      try {
        const recipient = emails.get(notification.recipient_id);
        if (!recipient) {
          await supabase
            .from("notifications")
            .update({ email_status: "erreur" })
            .eq("id", notification.id);
          results.push({ id: notification.id, status: "send_error:recipient_without_email" });
          continue;
        }

        const vars = notification.data?.vars;
        const message = tr(notification.data?.body ?? notification.body ?? "", vars);
        const subject = tr(notification.data?.title ?? notification.title ?? "", vars);
        // Ethereal is a test mailbox: everything goes to its own account. Brevo reaches the real recipient.
        const to = testRecipient ?? recipient;
        const info = await transporter.sendMail({
          from,
          to,
          subject: subject || `Notification ${notification.type ?? ""}`.trim(),
          text: message,
          html: `<p>${escapeHtml(message).replace(/\n/g, "<br/>")}</p>`,
        });

        const previewUrl = nodemailer.getTestMessageUrl(info) || null;

        const { error: updateError } = await supabase
          .from("notifications")
          .update({
            email_status: "envoye",
            email_preview_url: previewUrl,
          })
          .eq("id", notification.id);

        if (updateError) {
          results.push({ id: notification.id, status: `update_error:${updateError.message}` });
          continue;
        }

        results.push({
          id: notification.id,
          status: "envoye",
          to,
          previewUrl: previewUrl ?? undefined,
        });
      } catch (sendError) {
        const message = sendError instanceof Error ? sendError.message : "unknown_error";
        await supabase
          .from("notifications")
          .update({ email_status: "erreur" })
          .eq("id", notification.id);
        results.push({ id: notification.id, status: `send_error:${message}` });
      }
    }

    return NextResponse.json({ sent: results.filter((r) => r.status === "envoye").length, results });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unexpected error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// Vercel Cron calls with GET + "Authorization: Bearer <CRON_SECRET>".
export const GET = POST;
