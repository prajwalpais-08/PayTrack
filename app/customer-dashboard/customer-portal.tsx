
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type TravelPackage = {
  id: string;
  package_name: string;
  description: string | null;
  price: number;
  currency: string;
};

type Booking = {
  id: string;
  booking_reference: string;
  package_name: string;
  travel_date: string;
  total_amount: number;
  paid_amount: number;
  booking_status: string;
};

type Invoice = {
  id: string;
  booking_id: string;
  invoice_number: string;
  amount_paise: number;
  status: string;
};

type PaymentOrder = {
  id: string;
  invoice_id: string;
};

type Transaction = {
  id: string;
  payment_order_id: string;
  razorpay_payment_id: string | null;
  amount_paise: number;
  status: string;
  payment_method: string | null;
  created_at: string;
};

type PaymentHistoryItem = {
  id: string;
  invoiceId: string;
  transactionId: string;
  invoiceNumber: string;
  amount: number;
  status: string;
  method: string;
  date: string;
};

type PaymentResult = {
  created_booking_reference?: string;
  created_invoice_number?: string;
  transaction_amount_paise: number;
  total_paid_paise: number;
  outstanding_paise: number;
  booking_status: string;
  payment_result: string;
};

export default function CustomerPortal({
  customerId,
  customerName,
  email,
}: {
  customerId: string;
  customerName: string;
  email: string | null;
}) {
  const supabase = useMemo(() => createClient(), []);

  const [packages, setPackages] = useState<TravelPackage[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<PaymentHistoryItem[]>([]);

  const [packageId, setPackageId] = useState("");
  const [travelDate, setTravelDate] = useState("");

  const [selectedInvoiceId, setSelectedInvoiceId] = useState("");
  const [paymentAmount, setPaymentAmount] = useState("");

  const [loading, setLoading] = useState(true);
  const [savingBooking, setSavingBooking] = useState(false);
  const [processingPayment, setProcessingPayment] = useState(false);

  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "error">(
    "success"
  );

  const [paymentMessage, setPaymentMessage] = useState("");
  const [paymentMessageType, setPaymentMessageType] = useState<
    "success" | "error"
  >("success");

  const selectedPackage = packages.find(
    (item) => item.id === packageId
  );

  const selectedInvoice = invoices.find(
    (item) => item.id === selectedInvoiceId
  );

  const selectedBooking = bookings.find(
    (item) => item.id === selectedInvoice?.booking_id
  );

  function formatINR(amount: number) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: "INR",
      maximumFractionDigits: 2,
    }).format(amount);
  }

  function getInvoicePaidPaise(invoiceId: string) {
    return payments
      .filter(
        (item) =>
          item.invoiceId === invoiceId &&
          item.status === "captured"
      )
      .reduce(
        (total, item) => total + Math.round(item.amount * 100),
        0
      );
  }

  const loadData = useCallback(
    async (preserveMessages = false) => {
      setLoading(true);

      if (!preserveMessages) {
        setMessage("");
        setPaymentMessage("");
      }

      // 1. Load active packages created by the admin.
      const { data: packageData, error: packageError } =
        await supabase
          .from("packages")
          .select("id, package_name, description, price, currency")
          .eq("is_active", true)
          .order("package_name");

      if (packageError) {
        setMessage(packageError.message);
        setMessageType("error");
        setLoading(false);
        return;
      }

      setPackages((packageData ?? []) as TravelPackage[]);

      // 2. Load only this customer's bookings.
      const { data: bookingData, error: bookingError } =
        await supabase
          .from("bookings")
          .select(
            "id, booking_reference, package_name, travel_date, total_amount, paid_amount, booking_status"
          )
          .eq("customer_id", customerId)
          .order("created_at", { ascending: false });

      if (bookingError) {
        setMessage(bookingError.message);
        setMessageType("error");
        setLoading(false);
        return;
      }

      const bookingRows = (bookingData ?? []) as Booking[];
      setBookings(bookingRows);

      const bookingIds = bookingRows.map((item) => item.id);

      if (bookingIds.length === 0) {
        setInvoices([]);
        setPayments([]);
        setSelectedInvoiceId("");
        setLoading(false);
        return;
      }

      // 3. Load invoices for these bookings.
      const { data: invoiceData, error: invoiceError } =
        await supabase
          .from("invoices")
          .select("id, booking_id, invoice_number, amount_paise, status")
          .in("booking_id", bookingIds)
          .order("created_at", { ascending: false });

      if (invoiceError) {
        setMessage(invoiceError.message);
        setMessageType("error");
        setLoading(false);
        return;
      }

      const invoiceRows = (invoiceData ?? []) as Invoice[];
      setInvoices(invoiceRows);

      setSelectedInvoiceId((previous) =>
        invoiceRows.some((item) => item.id === previous)
          ? previous
          : invoiceRows[0]?.id ?? ""
      );

      const invoiceIds = invoiceRows.map((item) => item.id);

      if (invoiceIds.length === 0) {
        setPayments([]);
        setLoading(false);
        return;
      }

      // 4. Load payment orders for these invoices.
      const { data: orderData, error: orderError } =
        await supabase
          .from("payment_orders")
          .select("id, invoice_id")
          .in("invoice_id", invoiceIds);

      if (orderError) {
        setMessage(orderError.message);
        setMessageType("error");
        setLoading(false);
        return;
      }

      const orders = (orderData ?? []) as PaymentOrder[];
      const orderIds = orders.map((item) => item.id);

      if (orderIds.length === 0) {
        setPayments([]);
        setLoading(false);
        return;
      }

      // 5. Load transactions for these payment orders.
      const { data: transactionData, error: transactionError } =
        await supabase
          .from("payment_transactions")
          .select(
            "id, payment_order_id, razorpay_payment_id, amount_paise, status, payment_method, created_at"
          )
          .in("payment_order_id", orderIds)
          .order("created_at", { ascending: false });

      if (transactionError) {
        setMessage(transactionError.message);
        setMessageType("error");
        setLoading(false);
        return;
      }

      const invoiceMap = new Map(
        invoiceRows.map((item) => [item.id, item.invoice_number])
      );

      const orderMap = new Map(
        orders.map((item) => [item.id, item.invoice_id])
      );

      const history: PaymentHistoryItem[] = (
        (transactionData ?? []) as Transaction[]
      ).map((item) => {
        const invoiceId = orderMap.get(item.payment_order_id);

        return {
          id: item.id,
          invoiceId: invoiceId ?? "",
          transactionId: item.razorpay_payment_id ?? "—",
          invoiceNumber: invoiceId
            ? invoiceMap.get(invoiceId) ?? "—"
            : "—",
          amount: Number(item.amount_paise) / 100,
          status: item.status,
          method: item.payment_method ?? "—",
          date: item.created_at,
        };
      });

      setPayments(history);
      setLoading(false);
    },
    [supabase, customerId]
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  // Create a booking using the secure database function.
  async function handleBooking(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");

    if (!packageId || !travelDate) {
      setMessage("Please select a package and travel date.");
      setMessageType("error");
      return;
    }

    setSavingBooking(true);

    const { data, error } = await supabase.rpc(
      "create_customer_booking",
      {
        p_package_id: packageId,
        p_travel_date: travelDate,
      }
    );

    setSavingBooking(false);

    if (error) {
      setMessage(error.message);
      setMessageType("error");
      return;
    }

    const result = Array.isArray(data) ? data[0] : data;

    if (!result) {
      setMessage("Booking was not created. Please try again.");
      setMessageType("error");
      return;
    }

    setPackageId("");
    setTravelDate("");

    await loadData(true);

    setMessage(
      `Booking created! Reference: ${result.created_booking_reference}. Invoice: ${result.created_invoice_number}.`
    );
    setMessageType("success");
  }

  // Process a customer-owned invoice using the secure database function.
  async function processCustomerPayment(
    outcome: "success" | "failed"
  ) {
    setPaymentMessage("");

    if (!selectedInvoice) {
      setPaymentMessage("Please select an invoice.");
      setPaymentMessageType("error");
      return;
    }

    const amountText = paymentAmount.trim();

    if (!/^\d+(\.\d{1,2})?$/.test(amountText)) {
      setPaymentMessage(
        "Enter a valid amount with up to two decimal places."
      );
      setPaymentMessageType("error");
      return;
    }

    const rupees = Number(amountText);
    const amountPaise = Math.round(rupees * 100);

    const alreadyPaid = getInvoicePaidPaise(selectedInvoice.id);
    const outstanding = Math.max(
      0,
      Number(selectedInvoice.amount_paise) - alreadyPaid
    );

    if (
      !Number.isFinite(rupees) ||
      amountPaise <= 0 ||
      amountPaise > outstanding
    ) {
      setPaymentMessage(
        "Enter an amount greater than zero and no greater than the outstanding balance."
      );
      setPaymentMessageType("error");
      return;
    }

    setProcessingPayment(true);

    const { data, error } = await supabase.rpc(
      "process_customer_demo_payment",
      {
        p_invoice_id: selectedInvoice.id,
        p_amount_paise: amountPaise,
        p_outcome: outcome,
      }
    );

    setProcessingPayment(false);

    if (error) {
      setPaymentMessage(error.message);
      setPaymentMessageType("error");
      return;
    }

    const result = Array.isArray(data)
      ? (data[0] as PaymentResult | undefined)
      : (data as PaymentResult | null);

    if (!result) {
      setPaymentMessage(
        "No payment result was returned. Refresh and check your payment history."
      );
      setPaymentMessageType("error");
      return;
    }

    setPaymentAmount("");

    // Refresh records but keep the result message visible.
    await loadData(true);

    if (outcome === "success") {
      setPaymentMessage(
        `Demo payment successful! ${formatINR(
          result.transaction_amount_paise / 100
        )} received. Remaining balance: ${formatINR(
          result.outstanding_paise / 100
        )}.`
      );
      setPaymentMessageType("success");
    } else {
      setPaymentMessage(
        `Demo payment failed! ${formatINR(
          result.transaction_amount_paise / 100
        )} was not added to your paid balance.`
      );
      setPaymentMessageType("error");
    }
  }

  const totalValue = bookings.reduce(
    (sum, item) => sum + Number(item.total_amount || 0),
    0
  );

  const totalPaid = bookings.reduce(
    (sum, item) => sum + Number(item.paid_amount || 0),
    0
  );

  const totalOutstanding = bookings.reduce(
    (sum, item) =>
      sum +
      Math.max(
        0,
        Number(item.total_amount || 0) -
          Number(item.paid_amount || 0)
      ),
    0
  );

  const selectedInvoicePaid = selectedInvoice
    ? getInvoicePaidPaise(selectedInvoice.id)
    : 0;

  const selectedInvoiceOutstanding = selectedInvoice
    ? Math.max(
        0,
        Number(selectedInvoice.amount_paise) - selectedInvoicePaid
      )
    : 0;

  return (
    <>
      {/* CUSTOMER PACKAGE BOOKING */}
      <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold">
          Book Your Travel Package
        </h2>

        {/* <p className="mt-2 text-sm text-slate-500">
          Select a destination and package offered by PayTrack.
        </p> */}

        {message && (
          <p
            role="status"
            aria-live="polite"
            className={`mt-5 rounded-lg p-3 ${
              messageType === "error"
                ? "bg-red-50 text-red-700"
                : "bg-green-50 text-green-700"
            }`}
          >
            {message}
          </p>
        )}

        <form onSubmit={handleBooking} className="mt-6 space-y-5">
          <div>
            <label className="mb-2 block font-medium">
              Select Destination / Package
            </label>

            <select
              required
              value={packageId}
              onChange={(e) => setPackageId(e.target.value)}
              disabled={savingBooking || loading}
              className="w-full rounded-lg border bg-white p-3 text-black"
            >
              <option value="">Choose your travel package</option>

              {packages.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.package_name}
                </option>
              ))}
            </select>

            {packages.length === 0 && !loading && (
              <p className="mt-2 text-sm text-amber-700">
                No active packages are currently available.
              </p>
            )}
          </div>

          {selectedPackage && (
            <div className="rounded-lg bg-indigo-50 p-4">
              <p className="font-semibold">
                {selectedPackage.package_name}
              </p>
              <p className="mt-1 text-sm text-slate-600">
                {selectedPackage.description}
              </p>
              <p className="mt-3 text-sm text-slate-600">
                Package price
              </p>
              <p className="mt-1 text-2xl font-bold text-indigo-700">
                {formatINR(Number(selectedPackage.price))}
              </p>
            </div>
          )}

          <div>
            <label className="mb-2 block font-medium">
              Travel Date
            </label>
            <input
              required
              type="date"
              min={new Date().toLocaleDateString("en-CA")}
              value={travelDate}
              onChange={(e) => setTravelDate(e.target.value)}
              className="w-full rounded-lg border p-3"
            />
          </div>

          <button
            type="submit"
            disabled={
              savingBooking ||
              loading ||
              packages.length === 0
            }
            className="w-full rounded-lg bg-indigo-600 p-4 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {savingBooking ? "Creating Booking..." : "Book This Package"}
          </button>
        </form>

        {/* <p className="mt-4 text-xs text-slate-500">
          PayTrack retrieves package prices securely and generates
          your booking reference and invoice automatically.
        </p> */}
      </section>

      {/* CUSTOMER SUMMARY */}
      <section className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">My Bookings</p>
          <p className="mt-2 text-2xl font-bold">{bookings.length}</p>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Total Booking Value</p>
          <p className="mt-2 text-2xl font-bold">
            {formatINR(totalValue)}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Payments Received</p>
          <p className="mt-2 text-2xl font-bold text-green-700">
            {formatINR(totalPaid)}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5 shadow-sm">
          <p className="text-sm text-slate-500">Outstanding Balance</p>
          <p className="mt-2 text-2xl font-bold text-amber-700">
            {formatINR(totalOutstanding)}
          </p>
        </div>
      </section>

      {/* CUSTOMER BOOKINGS */}
      <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold">My Bookings</h2>

        {loading ? (
          <p className="mt-4 text-slate-500">Loading bookings...</p>
        ) : bookings.length === 0 ? (
          <p className="mt-4 text-slate-500">
            You haven't made any bookings yet.
          </p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[700px] text-left">
              <thead>
                <tr className="border-b bg-slate-50">
                  <th className="p-3">Reference</th>
                  <th className="p-3">Package</th>
                  <th className="p-3">Travel Date</th>
                  <th className="p-3">Total</th>
                  <th className="p-3">Paid</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((item) => (
                  <tr key={item.id} className="border-b">
                    <td className="p-3 font-medium">
                      {item.booking_reference}
                    </td>
                    <td className="p-3">{item.package_name}</td>
                    <td className="p-3">{item.travel_date}</td>
                    <td className="p-3">
                      {formatINR(Number(item.total_amount))}
                    </td>
                    <td className="p-3 text-green-700">
                      {formatINR(Number(item.paid_amount))}
                    </td>
                    <td className="p-3 capitalize">
                      {item.booking_status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* CUSTOMER INVOICES */}
      <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold">My Invoices</h2>

        {invoices.length === 0 ? (
          <p className="mt-4 text-slate-500">No invoices available yet.</p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[550px] text-left">
              <thead>
                <tr className="border-b bg-slate-50">
                  <th className="p-3">Invoice</th>
                  <th className="p-3">Booking</th>
                  <th className="p-3">Amount</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((item) => (
                  <tr key={item.id} className="border-b">
                    <td className="p-3 font-medium">
                      {item.invoice_number}
                    </td>
                    <td className="p-3">
                      {bookings.find((b) => b.id === item.booking_id)
                        ?.booking_reference ?? "—"}
                    </td>
                    <td className="p-3">
                      {formatINR(Number(item.amount_paise) / 100)}
                    </td>
                    <td className="p-3 capitalize">{item.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* CUSTOMER PAYMENT PROCESSING */}
      <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <h2 className="text-xl font-semibold">Make a Payment</h2>
          {/* <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-800">
            Demo Mode
          </span> */}
        </div>

        {/* <p className="mt-2 text-sm text-slate-500">
          Select your invoice and pay the full amount or an instalment.
        </p> */}

        {paymentMessage && (
          <p
            role="status"
            aria-live="polite"
            className={`mt-5 rounded-lg p-3 ${
              paymentMessageType === "error"
                ? "bg-red-50 text-red-700"
                : "bg-green-50 text-green-700"
            }`}
          >
            {paymentMessage}
          </p>
        )}

        {invoices.length === 0 ? (
          <p className="mt-5 text-slate-500">
            You need a booking and invoice before making a payment.
          </p>
        ) : (
          <>
            <div className="mt-5">
              <label className="mb-2 block font-medium">
                Select Your Invoice
              </label>
              <select
                value={selectedInvoiceId}
                onChange={(e) => {
                  setSelectedInvoiceId(e.target.value);
                  setPaymentAmount("");
                  setPaymentMessage("");
                }}
                className="w-full rounded-lg border bg-white p-3 text-black"
              >
                {invoices.map((item) => {
                  const booking = bookings.find(
                    (b) => b.id === item.booking_id
                  );

                  return (
                    <option key={item.id} value={item.id}>
                      {item.invoice_number} — {booking?.booking_reference ?? "Booking"}
                    </option>
                  );
                })}
              </select>
            </div>

            {selectedInvoice && (
              <div className="mt-5 grid gap-4 sm:grid-cols-3">
                <div className="rounded-lg bg-slate-50 p-4">
                  <p className="text-sm text-slate-500">Invoice Total</p>
                  <p className="mt-1 text-xl font-bold">
                    {formatINR(Number(selectedInvoice.amount_paise) / 100)}
                  </p>
                </div>
                <div className="rounded-lg bg-green-50 p-4">
                  <p className="text-sm text-green-700">Paid</p>
                  <p className="mt-1 text-xl font-bold text-green-700">
                    {formatINR(selectedInvoicePaid / 100)}
                  </p>
                </div>
                <div className="rounded-lg bg-amber-50 p-4">
                  <p className="text-sm text-amber-700">Outstanding</p>
                  <p className="mt-1 text-xl font-bold text-amber-700">
                    {formatINR(selectedInvoiceOutstanding / 100)}
                  </p>
                </div>
              </div>
            )}

            <div className="mt-5">
              <label className="mb-2 block font-medium">
                Payment Amount (₹)
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                max={selectedInvoiceOutstanding / 100}
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                disabled={
                  processingPayment ||
                  !selectedInvoice ||
                  selectedInvoiceOutstanding <= 0
                }
                placeholder="Example: 25000"
                className="w-full rounded-lg border p-3 disabled:bg-slate-100"
              />
              <p className="mt-2 text-sm text-slate-500">
                Maximum amount: {formatINR(selectedInvoiceOutstanding / 100)}
              </p>
            </div>

            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                disabled={
                  processingPayment ||
                  loading ||
                  !selectedInvoice ||
                  selectedInvoiceOutstanding <= 0 ||
                  !paymentAmount
                }
                onClick={() => void processCustomerPayment("success")}
                className="rounded-lg bg-green-600 p-4 font-semibold text-white hover:bg-green-700 disabled:opacity-50"
              >
                {processingPayment
                  ? "Processing..."
                  : "Simulate Successful Payment"}
              </button>

              <button
                type="button"
                disabled={
                  processingPayment ||
                  loading ||
                  !selectedInvoice ||
                  selectedInvoiceOutstanding <= 0 ||
                  !paymentAmount
                }
                onClick={() => void processCustomerPayment("failed")}
                className="rounded-lg bg-red-600 p-4 font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {processingPayment
                  ? "Processing..."
                  : "Simulate Failed Payment"}
              </button>
            </div>

            {selectedInvoiceOutstanding <= 0 && selectedInvoice && (
              <p className="mt-4 rounded-lg bg-green-50 p-3 text-green-700">
                This invoice is fully paid. No further payment is due.
              </p>
            )}
          </>
        )}

        {/* <p className="mt-5 text-xs text-slate-500">
          Demo payment only. No real money is transferred.
        </p> */}
      </section>

      {/* CUSTOMER PAYMENT HISTORY */}
      <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold">My Payment History</h2>

        {payments.length === 0 ? (
          <p className="mt-4 text-slate-500">
            No payment transactions yet.
          </p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[650px] text-left">
              <thead>
                <tr className="border-b bg-slate-50">
                  <th className="p-3">Invoice</th>
                  <th className="p-3">Transaction ID</th>
                  <th className="p-3">Amount</th>
                  <th className="p-3">Method</th>
                  <th className="p-3">Status</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((item) => (
                  <tr key={item.id} className="border-b">
                    <td className="p-3">{item.invoiceNumber}</td>
                    <td className="max-w-[180px] break-all p-3 text-xs">
                      {item.transactionId}
                    </td>
                    <td className="p-3 font-medium">
                      {formatINR(item.amount)}
                    </td>
                    <td className="p-3 capitalize">{item.method}</td>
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

      <p className="mt-8 text-center text-xs text-slate-400">
        PayTrack Customer Portal — Demo transactions only.
      </p>
    </>
  );
}
