
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Transaction = {
  id: string;
  payment_order_id: string;
  razorpay_payment_id: string | null;
  amount_paise: number;
  status: string;
  payment_method: string | null;
  captured_at: string | null;
  created_at: string;
};

type PaymentOrder = {
  id: string;
  invoice_id: string;
  status: string;
};

type Invoice = {
  id: string;
  booking_id: string;
  invoice_number: string;
};

type Booking = {
  id: string;
  customer_id: string;
  booking_reference: string;
  package_name: string;
};

type Customer = {
  id: string;
  full_name: string;
};

type HistoryItem = {
  id: string;
  transactionId: string;
  amountPaise: number;
  status: string;
  paymentMethod: string;
  date: string;
  customerName: string;
  bookingReference: string;
  packageName: string;
  invoiceNumber: string;
  orderStatus: string;
};

export default function PaymentHistoryPage() {
  const supabase = useMemo(() => createClient(), []);

  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [filter, setFilter] = useState("all");
  const [loading, setLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState("");

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setErrorMessage("");

    const { data: transactionData, error: transactionError } =
      await supabase
        .from("payment_transactions")
        .select(
          "id, payment_order_id, razorpay_payment_id, amount_paise, status, payment_method, captured_at, created_at"
        )
        .order("created_at", { ascending: false });

    if (transactionError) {
      setErrorMessage(transactionError.message);
      setLoading(false);
      return;
    }

    const transactions = (transactionData ?? []) as Transaction[];

    if (transactions.length === 0) {
      setHistory([]);
      setLoading(false);
      return;
    }

    const orderIds = [
      ...new Set(transactions.map((item) => item.payment_order_id)),
    ];

    const { data: orderData, error: orderError } = await supabase
      .from("payment_orders")
      .select("id, invoice_id, status")
      .in("id", orderIds);

    if (orderError) {
      setErrorMessage(orderError.message);
      setLoading(false);
      return;
    }

    const orders = (orderData ?? []) as PaymentOrder[];

    const invoiceIds = [...new Set(orders.map((item) => item.invoice_id))];

    const { data: invoiceData, error: invoiceError } = await supabase
      .from("invoices")
      .select("id, booking_id, invoice_number")
      .in("id", invoiceIds);

    if (invoiceError) {
      setErrorMessage(invoiceError.message);
      setLoading(false);
      return;
    }

    const invoices = (invoiceData ?? []) as Invoice[];

    const bookingIds = [...new Set(invoices.map((item) => item.booking_id))];

    const { data: bookingData, error: bookingError } =
      await supabase
        .from("bookings")
        .select("id, customer_id, booking_reference, package_name")
        .in("id", bookingIds);

    if (bookingError) {
      setErrorMessage(bookingError.message);
      setLoading(false);
      return;
    }

    const bookings = (bookingData ?? []) as Booking[];

    const customerIds = [
      ...new Set(bookings.map((item) => item.customer_id)),
    ];

    const { data: customerData, error: customerError } =
      customerIds.length > 0
        ? await supabase
            .from("customers")
            .select("id, full_name")
            .in("id", customerIds)
        : { data: [], error: null };

    if (customerError) {
      setErrorMessage(customerError.message);
      setLoading(false);
      return;
    }

    const ordersMap = new Map(orders.map((item) => [item.id, item]));
    const invoicesMap = new Map(invoices.map((item) => [item.id, item]));
    const bookingsMap = new Map(bookings.map((item) => [item.id, item]));

    const customers = (customerData ?? []) as Customer[];

    const customersMap = new Map(
      customers.map((item) => [item.id, item])
    );

    const result: HistoryItem[] = transactions.map((transaction) => {
      const order = ordersMap.get(transaction.payment_order_id);
      const invoice = order
        ? invoicesMap.get(order.invoice_id)
        : undefined;
      const booking = invoice
        ? bookingsMap.get(invoice.booking_id)
        : undefined;
      const customer = booking
        ? customersMap.get(booking.customer_id)
        : undefined;

      return {
        id: transaction.id,
        transactionId: transaction.razorpay_payment_id ?? "Not assigned",
        amountPaise: Number(transaction.amount_paise),
        status: transaction.status,
        paymentMethod: transaction.payment_method ?? "Not specified",
        date: transaction.created_at,
        customerName: customer?.full_name ?? "Unknown",
        bookingReference: booking?.booking_reference ?? "—",
        packageName: booking?.package_name ?? "—",
        invoiceNumber: invoice?.invoice_number ?? "—",
        orderStatus: order?.status ?? "Unknown",
      };
    });

    setHistory(result);
    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const formatRupees = (paise: number) =>
    new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(paise / 100);

  const formatDate = (date: string) =>
    new Date(date).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });

  const successfulTransactions = history.filter(
    (item) => item.status === "captured"
  );

  const failedTransactions = history.filter(
    (item) => item.status === "failed"
  );

  const totalReceived = successfulTransactions.reduce(
    (sum, item) => sum + item.amountPaise,
    0
  );

  const filteredHistory = history.filter((item) => {
    if (filter === "all") return true;
    return item.status === filter;
  });

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-8">
      <div className="mx-auto max-w-7xl">

        <Link
          href="/dashboard"
          className="text-indigo-600 hover:underline"
        >
          ← Back to Dashboard
        </Link>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">
              Payment History
            </h1>
            {/* <p className="mt-2 text-slate-500">
              View all successful and failed payment transactions.
            </p> */}
          </div>

          <button
            type="button"
            onClick={() => void loadHistory()}
            disabled={loading}
            className="rounded-lg border bg-white px-5 py-3 font-medium hover:bg-slate-50 disabled:opacity-50"
          >
            Refresh
          </button>
        </div>

        {errorMessage && (
          <div className="mt-6 rounded-lg bg-red-50 p-4 text-red-700">
            Unable to load payment history: {errorMessage}
          </div>
        )}

        <section className="mt-8 grid gap-4 sm:grid-cols-3">
          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Total Transactions
            </p>
            <p className="mt-2 text-2xl font-bold">
              {history.length}
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Successful Payments
            </p>
            <p className="mt-2 text-2xl font-bold text-green-700">
              {successfulTransactions.length}
            </p>
            <p className="mt-1 text-sm text-slate-500">
              {formatRupees(totalReceived)} received
            </p>
          </div>

          <div className="rounded-xl border bg-white p-5 shadow-sm">
            <p className="text-sm text-slate-500">
              Failed Payments
            </p>
            <p className="mt-2 text-2xl font-bold text-red-600">
              {failedTransactions.length}
            </p>
          </div>
        </section>

        <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h2 className="text-xl font-semibold">
              All Transactions
            </h2>

            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="rounded-lg border bg-white p-3"
            >
              <option value="all">All Transactions</option>
              <option value="captured">Successful Only</option>
              <option value="failed">Failed Only</option>
            </select>
          </div>

          {loading ? (
            <p className="mt-6 text-slate-500">
              Loading payment history...
            </p>
          ) : filteredHistory.length === 0 ? (
            <p className="mt-6 text-slate-500">
              No transactions found for this filter.
            </p>
          ) : (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full min-w-[1100px] text-left">
                <thead>
                  <tr className="border-b bg-slate-50">
                    <th className="p-3">Customer / Booking</th>
                    <th className="p-3">Invoice</th>
                    <th className="p-3">Transaction ID</th>
                    <th className="p-3">Amount</th>
                    <th className="p-3">Method</th>
                    <th className="p-3">Date</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredHistory.map((item) => (
                    <tr key={item.id} className="border-b">
                      <td className="p-3">
                        <p className="font-semibold">
                          {item.customerName}
                        </p>
                        <p className="mt-1 text-sm text-slate-500">
                          {item.bookingReference}
                        </p>
                        <p className="text-sm text-slate-500">
                          {item.packageName}
                        </p>
                      </td>

                      <td className="p-3 text-sm">
                        {item.invoiceNumber}
                      </td>

                      <td className="max-w-[220px] break-all p-3 text-xs text-slate-500">
                        {item.transactionId}
                      </td>

                      <td className="p-3 font-semibold">
                        {formatRupees(item.amountPaise)}
                      </td>

                      <td className="p-3 capitalize">
                        {item.paymentMethod}
                      </td>

                      <td className="p-3 text-sm">
                        {formatDate(item.date)}
                      </td>

                      <td className="p-3">
                        <span
                          className={`rounded-full px-3 py-1 text-sm ${
                            item.status === "captured"
                              ? "bg-green-100 text-green-700"
                              : item.status === "failed"
                                ? "bg-red-100 text-red-700"
                                : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {item.status === "captured"
                            ? "Successful"
                            : item.status === "failed"
                              ? "Failed"
                              : item.status}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* <p className="mt-6 text-center text-xs text-slate-500">
          Demo payment records. No real money is transferred.
        </p> */}
      </div>
    </main>
  );
}
