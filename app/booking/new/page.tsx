
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import BookingForm from "./booking-form";

export default async function NewBookingPage() {
  const supabase = await createClient();

  const { data: customers, error: customersError } = await supabase
    .from("customers")
    .select("id, full_name, email")
    .order("full_name");

  const { data: packages, error: packagesError } = await supabase
    .from("packages")
    .select("id, package_name, price, currency")
    .eq("is_active", true)
    .order("package_name");

  return (
    <main className="min-h-screen bg-slate-50 p-8">
      <div className="mx-auto max-w-3xl">
        <Link
          href="/booking"
          className="text-indigo-600 hover:underline"
        >
          ← Back to Bookings
        </Link>

        <h1 className="mt-8 text-3xl font-bold">
          Add New Booking
        </h1>

        <p className="mt-2 text-slate-500">
          Select a customer and travel package.
        </p>

        {customersError ? (
          <p className="mt-8 text-red-600">
            Unable to load customers: {customersError.message}
          </p>
        ) : packagesError ? (
          <p className="mt-8 text-red-600">
            Unable to load packages: {packagesError.message}
          </p>
        ) : (
          <BookingForm
            customers={customers ?? []}
            packages={packages ?? []}
          />
        )}
      </div>
    </main>
  );
}
