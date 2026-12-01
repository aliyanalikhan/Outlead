import { requireUser } from "@/server/session";

export default async function AppPage() {
  const user = await requireUser();
  return (
    <main className="p-6">
      <p>Signed in as {user.name}</p>
    </main>
  );
}
