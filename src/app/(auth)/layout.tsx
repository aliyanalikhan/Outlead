import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-svh flex-col items-center gap-6 bg-[#FAFAFA] px-4 pt-8 pb-8 sm:pt-16">
      <Logo />
      {children}
    </main>
  );
}
