// Gives a new employee their own access: creates (or re-issues) their login and e-mails them a recap.
// Only an administrator, identified by their session, may call it. No password is ever sent.
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { createEmailProvider } from "@/lib/email/provider";
import { accessRecap } from "@/lib/email/recap";

const fail = (status: number, error: string) => NextResponse.json({ error }, { status });

export async function POST(request: NextRequest) {
  const session = await createClient();
  const { data: auth } = await session.auth.getUser();
  if (!auth.user) return fail(401, "Your session has expired. Sign in again to continue.");
  const { data: me } = await session.from("profiles").select("role").eq("id", auth.user.id).maybeSingle();
  if (me?.role !== "admin") return fail(403, "You are not allowed to perform this action.");
  if (!request.headers.get("content-type")?.startsWith("application/json")) return fail(415, "Unsupported request.");

  const body = (await request.json().catch(() => null)) as { employeeId?: unknown } | null;
  const employeeId = typeof body?.employeeId === "string" ? body.employeeId : "";
  if (!/^[0-9a-f-]{36}$/i.test(employeeId)) return fail(400, "Employee not found.");

  // the public address of the application, never taken from the request
  const appUrl = process.env.APP_URL?.replace(/\/+$/, "");
  if (!appUrl) return fail(500, "Missing environment variable: APP_URL");

  try {
    // fails before anything is created when e-mail is not configured
    const { transporter, from, testRecipient } = createEmailProvider();

    // reads go through the administrator's own row-level security
    const { data: employee } = await session
      .from("employees")
      .select("id, first_name, last_name, personal_email, work_email, job_title, start_date, user_id, manager_id")
      .eq("id", employeeId)
      .maybeSingle();
    if (!employee) return fail(404, "Employee not found.");
    const { data: onboarding } = await session.from("onboardings").select("id, account_status, it_requirements").eq("employee_id", employeeId).maybeSingle();
    if (onboarding?.account_status !== "created") return fail(409, "The account has not been approved yet.");

    let email: string = employee.personal_email ?? "";
    if (employee.user_id) {
      const { data: profile } = await session.from("profiles").select("email").eq("id", employee.user_id).maybeSingle();
      email = profile?.email ?? "";
    }
    if (!email) return fail(409, "This employee has no personal e-mail address.");

    const admin = createAdminClient();
    const type = employee.user_id ? "recovery" : "invite";
    const link = await admin.auth.admin.generateLink(
      type === "invite"
        ? { type, email, options: { data: { full_name: `${employee.first_name} ${employee.last_name}` } } }
        : { type, email },
    );
    if (link.error || !link.data.user) {
      if (link.error?.code === "email_exists") return fail(409, "An account already exists with this e-mail address.");
      return fail(502, "The access could not be created. Try again.");
    }

    const linked = await admin.rpc("link_employee_account", { p_employee: employeeId, p_user: link.data.user.id, p_actor: auth.user.id });
    if (linked.error) {
      // do not leave an orphan login behind
      if (type === "invite") await admin.auth.admin.deleteUser(link.data.user.id);
      return fail(409, linked.error.message);
    }

    const { data: requests } = await session.from("equipment_requests").select("item").eq("onboarding_id", onboarding.id);
    const { data: manager } = employee.manager_id
      ? await session.from("profiles").select("full_name, email").eq("id", employee.manager_id).maybeSingle()
      : { data: null };
    const it = (onboarding.it_requirements ?? {}) as { software?: string[]; permissions?: string[] };
    const mail = accessRecap({
      firstName: employee.first_name,
      identifier: email,
      workEmail: employee.work_email,
      jobTitle: employee.job_title,
      startDate: employee.start_date,
      software: it.software ?? [],
      permissions: it.permissions ?? [],
      equipment: (requests ?? []).map((r) => r.item as string),
      manager: manager ? `${manager.full_name || manager.email} (${manager.email})` : null,
      // in the fragment: the token is not sent to servers or written to access logs
      link: `${appUrl}/welcome#token_hash=${encodeURIComponent(link.data.properties.hashed_token)}&type=${type}`,
    });

    try {
      await transporter.sendMail({ from, to: testRecipient ?? email, ...mail });
    } catch {
      return fail(502, "The e-mail could not be sent. Try again.");
    }
    return NextResponse.json({ sent: true, test: testRecipient !== null });
  } catch (e) {
    console.error("employee access", e instanceof Error ? e.message : e);
    return fail(500, "The access could not be created. Try again.");
  }
}
