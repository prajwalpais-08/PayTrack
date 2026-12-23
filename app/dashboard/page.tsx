
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import LogoutButton from "./logout-button";

type Booking = {
  id: string;
  booking_reference: string;
  package_name: string;
  total_amount: number;
  paid_amount: number;
  booking_status: string;
  created_at: string;
};

type Transaction = {
  id: string;
  payment_order_id: string;
  amount_paise: number;
  status: string;
  payment_method: string | null;
  created_at: string;
};

function formatINR(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);
}

export default async function DashboardPage() {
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

  if (!profile || !["admin", "staff"].includes(profile.role)) {
    redirect("/login");
  }

  // Load all bookings.
  const { data: bookingData, error: bookingError } = await supabase
    .from("bookings")
    .select(
      "id, booking_reference, package_name, total_amount, paid_amount, booking_status, created_at"
    )
    .order("created_at", { ascending: false });

  const bookings = (bookingData ?? []) as Booking[];

  // Load payment transactions.
  const { data: transactionData, error: transactionError } =
    await supabase
      .from("payment_transactions")
      .select(
        "id, payment_order_id, amount_paise, status, payment_method, created_at"
      )
      .order("created_at", { ascending: false });

  const transactions = (transactionData ?? []) as Transaction[];

  // Calculate dashboard values.
  const totalBookings = bookings.length;

  const totalBookingValue = bookings.reduce(
    (sum, booking) => sum + Number(booking.total_amount || 0),
    0
  );

  const outstandingAmount = bookings.reduce(
    (sum, booking) =>
      sum +
      Math.max(
        0,
        Number(booking.total_amount || 0) -
          Number(booking.paid_amount || 0)
      ),
    0
  );

  const totalReceived = transactionError
    ? null
    : transactions
        .filter((item) => item.status === "captured")
        .reduce(
          (sum, item) => sum + Number(item.amount_paise || 0),
          0
        ) / 100;

  const successfulPayments = transactions.filter(
    (item) => item.status === "captured"
  );

  const failedPayments = transactions.filter(
    (item) => item.status === "failed"
  );

  const paidBookings = bookings.filter(
    (item) => item.booking_status === "paid"
  );

  const partialBookings = bookings.filter(
    (item) =>
      item.booking_status === "partial" ||
      item.booking_status === "partially_paid"
  );

  const pendingBookings = bookings.filter(
    (item) => item.booking_status === "pending"
  );

  // Resolve the latest transactions to their customers and bookings.
  const latestTransactions = transactions.slice(0, 6);
  let recentPayments: {
    id: string;
    bookingReference: string;
    customerName: string;
    amount: number;
    status: string;
    method: string;
    date: string;
  }[] = [];

  let historyWarning = "";

  const orderIds = [
    ...new Set(latestTransactions.map((item) => item.payment_order_id)),
  ];

  if (orderIds.length > 0) {
    const { data: orders, error: ordersError } = await supabase
      .from("payment_orders")
      .select("id, invoice_id")
      .in("id", orderIds);

    if (ordersError) {
      historyWarning = ordersError.message;
    } else {
      const orderRows = orders ?? [];
      const invoiceIds = [
        ...new Set(orderRows.map((item) => item.invoice_id)),
      ];

      const { data: invoices, error: invoicesError } =
        invoiceIds.length > 0
          ? await supabase
              .from("invoices")
              .select("id, booking_id")
              .in("id", invoiceIds)
          : { data: [], error: null };

      if (invoicesError) {
        historyWarning = invoicesError.message;
      } else {
        const invoiceRows = invoices ?? [];
        const bookingIds = [
          ...new Set(invoiceRows.map((item) => item.booking_id)),
        ];

        const { data: relatedBookings, error: relatedBookingsError } =
          bookingIds.length > 0
            ? await supabase
                .from("bookings")
                .select("id, booking_reference, customer_id")
                .in("id", bookingIds)
            : { data: [], error: null };

        if (relatedBookingsError) {
          historyWarning = relatedBookingsError.message;
        } else {
          const relatedBookingRows = relatedBookings ?? [];
          const customerIds = [
            ...new Set(
              relatedBookingRows.map((item) => item.customer_id)
            ),
          ];

          const { data: customers, error: customersError } =
            customerIds.length > 0
              ? await supabase
                  .from("customers")
                  .select("id, full_name")
                  .in("id", customerIds)
              : { data: [], error: null };

          if (customersError) {
            historyWarning = customersError.message;
          } else {
            const orderMap = new Map(
              orderRows.map((item) => [item.id, item])
            );
            const invoiceMap = new Map(
              invoiceRows.map((item) => [item.id, item])
            );
            const bookingMap = new Map(
              relatedBookingRows.map((item) => [item.id, item])
            );
            const customerMap = new Map(
              (customers ?? []).map((item) => [item.id, item.full_name])
            );

            recentPayments = latestTransactions.map((transaction) => {
              const order = orderMap.get(transaction.payment_order_id);
              const invoice = order
                ? invoiceMap.get(order.invoice_id)
                : undefined;
              const booking = invoice
                ? bookingMap.get(invoice.booking_id)
                : undefined;

              return {
                id: transaction.id,
                bookingReference:
                  booking?.booking_reference ?? "Unknown booking",
                customerName: booking
                  ? customerMap.get(booking.customer_id) ?? "Unknown"
                  : "Unknown",
                amount: Number(transaction.amount_paise) / 100,
                status: transaction.status,
                method: transaction.payment_method ?? "—",
                date: transaction.created_at,
              };
            });
          }
        }
      }
    }
  }

  const dataWarning = bookingError
    ? `Unable to load bookings: ${bookingError.message}`
    : transactionError
      ? `Unable to load payment totals: ${transactionError.message}`
      : "";

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-8">
      <div className="mx-auto max-w-7xl">

        <header className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-indigo-700">
              PayTrack
            </h1>
            {/* <p className="mt-2 text-slate-500">
              Smart Payment Reconciliation System
            </p> */}
          </div>
          <LogoutButton />
        </header>

        <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="text-2xl font-semibold">
            Welcome, {profile.full_name}!
          </h2>
          {/* <p className="mt-2 text-slate-500">
            Your business overview and payment management dashboard.
          </p> */}
          <span className="mt-4 inline-block rounded-full bg-green-100 px-4 py-2 text-sm text-green-700">
            Role: {profile.role}
          </span>
        </section>

        {dataWarning && (
          <div className="mt-6 rounded-lg bg-amber-50 p-4 text-amber-800">
            {dataWarning}
          </div>
        )}

        <div className="mt-8">
          <h2 className="text-xl font-bold text-slate-900">
            Business Overview
          </h2>
          {/* <p className="mt-1 text-sm text-slate-500">
            Live figures from your PayTrack records.
          </p> */}
        </div>

        <section className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Bookings</p>
            <p className="mt-2 text-3xl font-bold">{totalBookings}</p>
            <p className="mt-1 text-sm text-slate-500">
              All registered bookings
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Total Booking Value</p>
            <p className="mt-2 text-3xl font-bold">
              {formatINR(totalBookingValue)}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Value of all bookings
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Payments Received</p>
            <p className="mt-2 text-3xl font-bold text-green-700">
              {totalReceived === null
                ? "Unavailable"
                : formatINR(totalReceived)}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Captured transactions only
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">Outstanding Balance</p>
            <p className="mt-2 text-3xl font-bold text-amber-700">
              {formatINR(outstandingAmount)}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              Amount still due
            </p>
          </div>
        </section>

        <section className="mt-8">
          <h2 className="text-xl font-bold text-slate-900">
            Booking Payment Status
          </h2>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">Fully Paid</p>
              <p className="mt-2 text-3xl font-bold text-green-700">
                {paidBookings.length}
              </p>
            </div>

            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">Partially Paid</p>
              <p className="mt-2 text-3xl font-bold text-blue-700">
                {partialBookings.length}
              </p>
            </div>

            <div className="rounded-xl border bg-white p-5 shadow-sm">
              <p className="text-sm text-slate-500">Pending</p>
              <p className="mt-2 text-3xl font-bold text-amber-700">
                {pendingBookings.length}
              </p>
            </div>
          </div>
        </section>

        <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="text-xl font-bold">
            Recent Payment Activity
          </h2>

          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg bg-green-50 p-4">
              <p className="text-sm text-green-700">
                Successful Transactions
              </p>
              <p className="mt-1 text-2xl font-bold text-green-700">
                {successfulPayments.length}
              </p>
            </div>

            <div className="rounded-lg bg-red-50 p-4">
              <p className="text-sm text-red-700">
                Failed Transactions
              </p>
              <p className="mt-1 text-2xl font-bold text-red-700">
                {failedPayments.length}
              </p>
            </div>
          </div>

          {historyWarning && (
            <p className="mt-4 text-sm text-amber-700">
              Recent payment details could not be loaded: {historyWarning}
            </p>
          )}

          {recentPayments.length === 0 ? (
            <p className="mt-5 text-slate-500">
              No recent payment transactions found.
            </p>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[700px] text-left">
                <thead>
                  <tr className="border-b bg-slate-50">
                    <th className="p-3">Customer</th>
                    <th className="p-3">Booking</th>
                    <th className="p-3">Amount</th>
                    <th className="p-3">Method</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {recentPayments.map((payment) => (
                    <tr key={payment.id} className="border-b">
                      <td className="p-3">{payment.customerName}</td>
                      <td className="p-3">{payment.bookingReference}</td>
                      <td className="p-3 font-semibold">
                        {formatINR(payment.amount)}
                      </td>
                      <td className="p-3 capitalize">{payment.method}</td>
                      <td className="p-3">
                        <span
                          className={`rounded-full px-3 py-1 text-sm ${
                            payment.status === "captured"
                              ? "bg-green-100 text-green-700"
                              : payment.status === "failed"
                                ? "bg-red-100 text-red-700"
                                : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {payment.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="mt-5">
            <Link
              href="/payment-history"
              className="font-medium text-indigo-600 hover:underline"
            >
              View all payment history →
            </Link>
          </div>
        </section>

        <section className="mt-8">
          <h2 className="text-xl font-bold">Manage PayTrack</h2>

          <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <Link
              href="/customers"
              className="rounded-xl border bg-white p-5 font-semibold shadow-sm hover:border-indigo-400"
            >
              <span className="text-lg">Customers</span>
              <p className="mt-2 text-sm font-normal text-slate-500">
                View and register customers.
              </p>
            </Link>

            <Link
              href="/packages"
              className="rounded-xl border bg-white p-5 font-semibold shadow-sm hover:border-indigo-400"
            >
              <span className="text-lg">Package Management</span>
              <p className="mt-2 text-sm font-normal text-slate-500">
                Add and manage travel packages.
              </p>
            </Link>

            <Link
              href="/booking"
              className="rounded-xl border bg-white p-5 font-semibold shadow-sm hover:border-indigo-400"
            >
              <span className="text-lg">Bookings</span>
              <p className="mt-2 text-sm font-normal text-slate-500">
                Manage customer bookings.
              </p>
            </Link>

            <Link
              href="/payment-mode"
              className="rounded-xl border bg-white p-5 font-semibold shadow-sm hover:border-indigo-400"
            >
              <span className="text-lg">Payment Mode</span>
              <p className="mt-2 text-sm font-normal text-slate-500">
                Process demo instalment payments.
              </p>
            </Link>

            <Link
              href="/payment-history"
              className="rounded-xl border bg-white p-5 font-semibold shadow-sm hover:border-indigo-400"
            >
              <span className="text-lg">Payment History</span>
              <p className="mt-2 text-sm font-normal text-slate-500">
                View successful and failed transactions.
              </p>
            </Link>
          </div>
        </section>

        {/* <p className="mt-10 text-center text-xs text-slate-400">
          PayTrack — Smart Payment Reconciliation System
        </p> */}

      </div>
    </main>
  );
}
