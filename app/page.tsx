import { redirect } from "next/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";

export default async function Home() {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  redirect(user ? "/dashboard" : "/login");
}
