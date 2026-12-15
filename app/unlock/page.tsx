import { redirect } from "next/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { PinPad } from "@/components/pin-pad";

export const dynamic = "force-dynamic";

function greeting() {
  const h = Number(new Date().toLocaleString("en-US", { hour: "numeric", hour12: false, timeZone: "Asia/Jakarta" })) % 24;
  return h < 11 ? "Selamat pagi" : h < 15 ? "Selamat siang" : h < 18 ? "Selamat sore" : "Selamat malam";
}

export default async function UnlockPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect("/login");
  const { data } = await supabase.rpc("pin_status");
  const status = (data ?? {}) as { has_pin?: boolean; display_name?: string | null; pin_length?: number };
  if (!status.has_pin) redirect("/dashboard");
  const name = status.display_name || user.email?.split("@")[0] || "";

  return (
    <main className="unlock-wrap">
      <div className="unlock-card">
        <div className="brand-mark logo unlock-mark"><img src="/keihai-mark.png" alt="Kei Hai"/></div>
        <div className="eyebrow">{greeting()}</div>
        <h1 className="unlock-hello">Hai {name}!</h1>
        <p className="unlock-ask">Mau buat laporan apa hari ini?</p>
        <PinPad length={status.pin_length ?? 4} next={next ?? "/dashboard"} />
      </div>
    </main>
  );
}
