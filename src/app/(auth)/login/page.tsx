import { LoginForm } from "./login-form";

const MESSAGES: Record<string, string> = {
  nonaktif: "Akun Anda belum aktif atau telah dinonaktifkan. Hubungi Super Admin.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next = "/dashboard", error } = await searchParams;
  return (
    <main className="mx-auto flex min-h-screen max-w-sm flex-col justify-center px-6 py-16">
      <h1 className="font-display border-b-[3px] border-double border-ink pb-3 text-3xl font-semibold tracking-tight">Masuk</h1>
      <p className="mt-3 mb-6 text-sm text-muted">Untuk Super Admin, Bendahara, dan Ketua.</p>
      {error && MESSAGES[error] && <p role="alert" className="mb-4 text-sm text-danger">{MESSAGES[error]}</p>}
      <LoginForm next={next} />
    </main>
  );
}
