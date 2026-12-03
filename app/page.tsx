import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function Home() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return (
      <main style={{ padding: 24, fontFamily: "sans-serif", maxWidth: 1100, margin: "0 auto" }}>
        <h1>DefiRH Backend</h1>
        <p>Non connecté : les données sont filtrées par la RLS selon l&apos;utilisateur connecté.</p>
      </main>
    );
  }

  const [
    { data: stats, error: statsError },
    { data: board, error: boardError },
    { data: tasks, error: tasksError },
  ] = await Promise.all([
    supabase.from("dashboard_stats").select().maybeSingle(),
    supabase.from("workflow_board").select().order("jours_en_attente", { ascending: false }).limit(10),
    supabase.from("my_tasks").select().order("due_date", { ascending: true }).limit(10),
  ]);

  return (
    <main style={{ padding: 24, fontFamily: "sans-serif", maxWidth: 1100, margin: "0 auto" }}>
      <h1>DefiRH Backend</h1>
      <p>Connecté en tant que {user.email}.</p>

      <section>
        <h2>dashboard_stats</h2>
        {statsError ? <pre style={{ color: "crimson" }}>{statsError.message}</pre> : <pre>{JSON.stringify(stats, null, 2)}</pre>}
      </section>

      <section>
        <h2>workflow_board</h2>
        {boardError ? <pre style={{ color: "crimson" }}>{boardError.message}</pre> : <pre>{JSON.stringify(board, null, 2)}</pre>}
      </section>

      <section>
        <h2>my_tasks</h2>
        {tasksError ? <pre style={{ color: "crimson" }}>{tasksError.message}</pre> : <pre>{JSON.stringify(tasks, null, 2)}</pre>}
      </section>
    </main>
  );
}
