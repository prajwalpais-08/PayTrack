
import { createClient } from "@/lib/supabase/server";
import Link from "next/link";

export default async function BookingPage() {
  const supabase = await createClient();

  const { data: bookings, error } = await supabase
    .from("bookings")
    .select(`
      id,
      booking_reference,
      package_name,
      travel_date,
      total_amount,
      paid_amount,
      booking_status,
      customers ( full_name )
    `)
    .order("created_at", { ascending: false });

  return (
    <main className="min-h-screen bg-slate-50 p-8">
      <div className="mx-auto max-w-7xl">
        <Link
          href="/dashboard"
          className="text-indigo-600 hover:underline"
        >
          ← Back to Dashboard
        </Link>

        <div className="mt-8 flex items-center justify-between">
          <h1 className="text-3xl font-bold">Bookings</h1>

          <Link
            href="/booking/new"
            className="rounded-lg bg-indigo-600 px-6 py-3 text-white"
          >
            + Add Booking
          </Link>
        </div>

        {error ? (
          <p className="mt-8 text-red-600">
            Error: {error.message}
          </p>
        ) : (
          <div className="mt-8 overflow-x-auto rounded-xl border bg-white">
            <table className="w-full text-left">
              <thead className="bg-slate-100">
                <tr>
                  <th className="p-4">Reference</th>
                  <th className="p-4">Customer</th>
                  <th className="p-4">Package</th>
                  <th className="p-4">Travel Date</th>
                  <th className="p-4">Total</th>
                  <th className="p-4">Paid</th>
                  <th className="p-4">Status</th>
                </tr>
              </thead>

              <tbody>
                {bookings?.map((booking) => (
                  <tr key={booking.id} className="border-t">
                    <td className="p-4">
                      {booking.booking_reference}
                    </td>
                    <td className="p-4">
                      {booking.customers?.[0]?.full_name ?? "Unknown"}
                    </td>
                    <td className="p-4">{booking.package_name}</td>
                    <td className="p-4">{booking.travel_date}</td>
                    <td className="p-4">₹{booking.total_amount}</td>
                    <td className="p-4">₹{booking.paid_amount}</td>
                    <td className="p-4">{booking.booking_status}</td>
                  </tr>
                ))}

                {bookings?.length === 0 && (
                  <tr>
                    <td colSpan={7} className="p-8 text-center">
                      No bookings found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
