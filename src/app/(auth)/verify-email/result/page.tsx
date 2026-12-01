import Link from "next/link";
import { redirect } from "next/navigation";

export default async function VerifyEmailResultPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const { error } = await searchParams;
  if (error === undefined) redirect("/app");
  return (
    <main className="mx-auto flex w-full max-w-sm flex-col gap-4 p-6">
      <h1 className="text-xl font-semibold">This link has expired</h1>
      <Link href="/login" className="underline">
        Log in
      </Link>
    </main>
  );
}
