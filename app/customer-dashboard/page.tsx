
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import LogoutButton from "../dashboard/logout-button";
import CustomerPortal from "./customer-portal";

export default async function CustomerDashboardPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", user.id)
    .single();

  if (!profile || profile.role !== "customer") {
    redirect("/login");
  }

  const { data: customer, error } = await supabase
    .from("customers")
    .select("id, full_name, email")
    .eq("auth_user_id", user.id)
    .maybeSingle();

  if (error || !customer) {
    return (
      <main className="min-h-screen bg-slate-50 p-8">
        <h1 className="text-3xl font-bold text-indigo-700">
          PayTrack
        </h1>
        <section className="mt-8 rounded-xl border bg-white p-6">
          <h2 className="text-xl font-semibold">
            Customer account not linked
          </h2>
          <p className="mt-2 text-slate-500">
            Please contact the administrator to link your customer account.
          </p>
          <div className="mt-5">
            <LogoutButton />
          </div>
        </section>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-8">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-indigo-700">
              PayTrack
            </h1>
            <p className="mt-2 text-slate-500">
              Your Travel Bookings and Payments
            </p>
          </div>
          <LogoutButton />
        </header>

        <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="text-2xl font-semibold">
            Welcome, {customer.full_name}!
          </h2>
          <p className="mt-2 text-slate-500">
            Browse travel packages, manage bookings and track payments.
          </p>
          <p className="mt-2 text-sm text-slate-500">
            {customer.email}
          </p>
          <span className="mt-4 inline-block rounded-full bg-green-100 px-4 py-2 text-green-700">
            Customer Account
          </span>
        </section>

        <CustomerPortal
          customerId={customer.id}
          customerName={customer.full_name}
          email={customer.email}
        />
      </div>
    </main>
  );
}
