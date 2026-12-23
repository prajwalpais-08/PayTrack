
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type Invoice = {
  id: string;
  booking_id: string;
  invoice_number: string;
  amount_paise: number;
  currency: string;
  status: string;
};

type Booking = {
  id: string;
  booking_reference: string;
  package_name: string;
  total_amount: number;
  paid_amount: number;
  booking_status: string;
  customer_id: string;
};

type Customer = {
  id: string;
  full_name: string;
};

type PaymentItem = {
  invoice: Invoice;
  booking: Booking;
  customerName: string;
};

type PaymentResult = {
  invoice_number: string;
  transaction_amount_paise: number;
  total_paid_paise: number;
  outstanding_paise: number;
  booking_status: string;
  payment_result: string;
};

export default function PaymentModePage() {
  const supabase = useMemo(() => createClient(), []);

  const [items, setItems] = useState<PaymentItem[]>([]);
  const [selectedInvoiceId, setSelectedInvoiceId] = useState("");
  const [amount, setAmount] = useState("");
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">(
    "success"
  );

  const loadData = useCallback(
    async (preserveMessage = false): Promise<boolean> => {
      setLoading(true);

      if (!preserveMessage) {
        setMessage("");
      }

      const { data: invoiceData, error: invoiceError } = await supabase
        .from("invoices")
        .select(
          "id, booking_id, invoice_number, amount_paise, currency, status"
        )
        .order("created_at", { ascending: false });

      if (invoiceError) {
        setMessage(invoiceError.message);
        setMessageType("error");
        setLoading(false);
        return false;
      }

      const invoices = (invoiceData ?? []) as Invoice[];

      if (invoices.length === 0) {
        setItems([]);
        setLoading(false);
        return true;
      }

      const bookingIds = [
        ...new Set(invoices.map((item) => item.booking_id)),
      ];

      const { data: bookingData, error: bookingError } = await supabase
        .from("bookings")
        .select(
          "id, booking_reference, package_name, total_amount, paid_amount, booking_status, customer_id"
        )
        .in("id", bookingIds);

      if (bookingError) {
        setMessage(bookingError.message);
        setMessageType("error");
        setLoading(false);
        return false;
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
        setMessage(customerError.message);
        setMessageType("error");
        setLoading(false);
        return false;
      }

      const customers = (customerData ?? []) as Customer[];

      const bookingMap = new Map(
        bookings.map((item) => [item.id, item])
      );

      const customerMap = new Map(
        customers.map((item) => [item.id, item.full_name])
      );

      const combined: PaymentItem[] = invoices.flatMap((invoice) => {
        const booking = bookingMap.get(invoice.booking_id);

        if (!booking) return [];

        return [
          {
            invoice,
            booking,
            customerName:
              customerMap.get(booking.customer_id) ?? "Unknown",
          },
        ];
      });

      setItems(combined);

      setSelectedInvoiceId((previous) =>
        combined.some((item) => item.invoice.id === previous)
          ? previous
          : combined[0]?.invoice.id ?? ""
      );

      setLoading(false);
      return true;
    },
    [supabase]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const selectedItem = items.find(
    (item) => item.invoice.id === selectedInvoiceId
  );

  const totalPaise = Number(
    selectedItem?.invoice.amount_paise ?? 0
  );

  const paidPaise = Math.round(
    Number(selectedItem?.booking.paid_amount ?? 0) * 100
  );

  const pendingPaise = Math.max(0, totalPaise - paidPaise);

  function formatRupees(paise: number) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(paise / 100);
  }

  async function processPayment(outcome: "success" | "failed") {
    setMessage("");

    if (!selectedItem) {
      setMessage("Please select an invoice.");
      setMessageType("error");
      return;
    }

    const amountText = amount.trim();

    if (!/^\d+(\.\d{1,2})?$/.test(amountText)) {
      setMessage("Enter a valid amount with up to two decimal places.");
      setMessageType("error");
      return;
    }

    const rupees = Number(amountText);
    const amountPaise = Math.round(rupees * 100);

    if (
      !Number.isFinite(rupees) ||
      amountPaise <= 0 ||
      amountPaise > pendingPaise
    ) {
      setMessage(
        "Enter a valid amount that does not exceed the outstanding balance."
      );
      setMessageType("error");
      return;
    }

    setProcessing(true);

    const { data, error } = await supabase.rpc(
      "process_demo_payment",
      {
        p_invoice_id: selectedItem.invoice.id,
        p_amount_paise: amountPaise,
        p_outcome: outcome,
      }
    );

    setProcessing(false);

    if (error) {
      setMessage(error.message);
      setMessageType("error");
      return;
    }

    const result = Array.isArray(data)
      ? (data[0] as PaymentResult | undefined)
      : (data as PaymentResult | null);

    if (!result) {
      setMessage(
        "Payment result was not returned. Please refresh and check the transaction."
      );
      setMessageType("error");
      return;
    }

    setAmount("");

    // Refresh the balances without clearing the payment message.
    const refreshed = await loadData(true);

    if (outcome === "success") {
      setMessage(
        `Demo payment successful! ${formatRupees(
          result.transaction_amount_paise
        )} recorded. Remaining balance: ${formatRupees(
          result.outstanding_paise
        )}.`
      );
      setMessageType("success");
    } else {
      setMessage(
        `Demo payment failed! ${formatRupees(
          result.transaction_amount_paise
        )} was not added to the paid balance.`
      );
      setMessageType("error");
    }

    if (!refreshed) {
      setMessage(
        (outcome === "success"
          ? "Payment was recorded successfully."
          : "Payment was recorded as failed.") +
          " However, the updated page could not be refreshed. Please reload."
      );
    }
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-8">
      <div className="mx-auto max-w-5xl">

        <Link
          href="/dashboard"
          className="text-indigo-600 hover:underline"
        >
          ← Back to Dashboard
        </Link>

        <div className="mt-8">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-3xl font-bold text-slate-900">
              Payment Mode
            </h1>
            {/* <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-medium text-amber-800">
              Demo Mode
            </span> */}
          </div>

          {/* <p className="mt-2 text-slate-500">
            Process simulated instalment payments against customer invoices.
          </p> */}
        </div>

        {message && (
          <div
            role="status"
            aria-live="polite"
            className={`mt-6 rounded-lg p-4 ${
              messageType === "error"
                ? "bg-red-50 text-red-700"
                : "bg-green-50 text-green-700"
            }`}
          >
            {message}
          </div>
        )}

        {loading ? (
          <p className="mt-8 text-slate-500">
            Loading invoices...
          </p>
        ) : items.length === 0 ? (
          <div className="mt-8 rounded-xl border bg-white p-8 text-center">
            <h2 className="text-xl font-semibold">
              No invoices found
            </h2>
            <p className="mt-2 text-slate-500">
              Create a booking first to generate an invoice.
            </p>
          </div>
        ) : (
          <>
            <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold">
                Select Customer Booking
              </h2>

              <label className="mb-2 mt-5 block font-medium">
                Customer — Booking — Invoice
              </label>

              <select
                value={selectedInvoiceId}
                onChange={(e) => {
                  setSelectedInvoiceId(e.target.value);
                  setAmount("");
                  setMessage("");
                }}
                className="w-full rounded-lg border bg-white p-3 text-black"
              >
                {items.map((item) => (
                  <option
                    key={item.invoice.id}
                    value={item.invoice.id}
                  >
                    {item.customerName} —{" "}
                    {item.booking.booking_reference} —{" "}
                    {item.invoice.invoice_number}
                  </option>
                ))}
              </select>

              {selectedItem && (
                <div className="mt-6 grid gap-4 sm:grid-cols-3">
                  <div className="rounded-lg bg-slate-50 p-4">
                    <p className="text-sm text-slate-500">
                      Invoice Total
                    </p>
                    <p className="mt-1 text-xl font-bold">
                      {formatRupees(totalPaise)}
                    </p>
                  </div>

                  <div className="rounded-lg bg-green-50 p-4">
                    <p className="text-sm text-green-700">
                      Amount Paid
                    </p>
                    <p className="mt-1 text-xl font-bold text-green-700">
                      {formatRupees(paidPaise)}
                    </p>
                  </div>

                  <div className="rounded-lg bg-amber-50 p-4">
                    <p className="text-sm text-amber-700">
                      Outstanding
                    </p>
                    <p className="mt-1 text-xl font-bold text-amber-700">
                      {formatRupees(pendingPaise)}
                    </p>
                  </div>
                </div>
              )}

              {selectedItem && (
                <div className="mt-5">
                  <p className="text-sm text-slate-500">
                    Booking: {selectedItem.booking.booking_reference}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Package: {selectedItem.booking.package_name}
                  </p>
                  <p className="mt-1 text-sm text-slate-500">
                    Invoice: {selectedItem.invoice.invoice_number}
                  </p>
                </div>
              )}
            </section>

            <section className="mt-6 rounded-xl border bg-white p-6 shadow-sm">
              <h2 className="text-xl font-semibold">
                Process  Payment
              </h2>

              {/* <p className="mt-2 text-sm text-slate-500">
                Enter an instalment amount in Indian rupees.
              </p> */}

              <label className="mb-2 mt-5 block font-medium">
                Payment Amount 
              </label>

              <input
                type="number"
                min="0.01"
                step="0.01"
                max={pendingPaise / 100}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                disabled={!selectedItem || pendingPaise <= 0}
                placeholder="Example: 25000"
                className="w-full rounded-lg border p-3 disabled:bg-slate-100"
              />

              {/* <p className="mt-2 text-sm text-slate-500">
                Maximum payment: {formatRupees(pendingPaise)}
              </p> */}

              <div className="mt-6 grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  disabled={
                    processing ||
                    loading ||
                    !selectedItem ||
                    pendingPaise <= 0 ||
                    !amount
                  }
                  onClick={() => void processPayment("success")}
                  className="rounded-lg bg-green-600 p-4 font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                >
                  {processing
                    ? "Processing..."
                    : "Simulate Successful Payment"}
                </button>

                <button
                  type="button"
                  disabled={
                    processing ||
                    loading ||
                    !selectedItem ||
                    pendingPaise <= 0 ||
                    !amount
                  }
                  onClick={() => void processPayment("failed")}
                  className="rounded-lg bg-red-600 p-4 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
                >
                  {processing
                    ? "Processing..."
                    : "Simulate Failed Payment"}
                </button>
              </div>

              {pendingPaise <= 0 && (
                <p className="mt-4 rounded-lg bg-green-50 p-3 text-green-700">
                  This invoice is fully paid. No further payment is due.
                </p>
              )}
            </section>
          </>
        )}

        {/* <p className="mt-6 text-center text-xs text-slate-500">
          Demo transactions only. No real money is transferred.
        </p> */}

      </div>
    </main>
  );
}
