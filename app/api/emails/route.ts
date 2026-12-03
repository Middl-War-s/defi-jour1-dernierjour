import nodemailer from "nodemailer";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

type PendingNotification = {
  id: string;
  recipient_id: string;
  type: string | null;
  title: string | null;
  message: string | null;
  email_status: string | null;
};

export async function POST() {
  try {
    const supabase = createAdminClient();

    const { data: notifications, error } = await supabase
      .from("notifications")
      .select("id, recipient_id, type, title, message, email_status")
      .eq("email_status", "a_envoyer")
      .order("created_at", { ascending: true });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const pending = (notifications ?? []) as PendingNotification[];
    if (pending.length === 0) {
      return NextResponse.json({ sent: 0, results: [] });
    }

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT ?? 587),
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });

    const results: Array<{ id: string; status: string; previewUrl?: string | false }> = [];

    for (const notification of pending) {
      try {
        const info = await transporter.sendMail({
          from: process.env.MAIL_FROM ?? "DefiRH <no-reply@defirh.demo>",
          to: process.env.SMTP_USER ?? "demo@ethereal.email",
          subject: notification.title ?? `Notification ${notification.type ?? ""}`.trim(),
          text: notification.message ?? "",
          html: `<p>${(notification.message ?? "").replace(/\n/g, "<br/>")}</p>`,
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
