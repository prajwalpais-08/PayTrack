
"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

type Customer = {
  id: string;
  full_name: string;
  email: string;
};

type Package = {
  id: string;
  package_name: string;
  price: number;
  currency: string;
};

export default function BookingForm({
  customers,
  packages,
}: {
  customers: Customer[];
  packages: Package[];
}) {
  const router = useRouter();
  const supabase = createClient();

  const [customerId, setCustomerId] = useState("");
  const [packageId, setPackageId] = useState("");
  const [travelDate, setTravelDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  const selectedPackage = packages.find(
    (item) => item.id === packageId
  );

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setMessage("");

    if (!customerId || !packageId || !travelDate) {
      setMessage("Please complete all required fields.");
      return;
    }

    if (!selectedPackage) {
      setMessage("Please select a valid package.");
      return;
    }

    setLoading(true);

    const { error } = await supabase.from("bookings").insert({
  customer_id: customerId,
  package_id: selectedPackage.id,
  package_name: selectedPackage.package_name,
  travel_date: travelDate,
  total_amount: selectedPackage.price,
  paid_amount: 0,
  booking_status: "pending",

    });

    setLoading(false);

    if (error) {
      setMessage(error.message);
      return;
    }

    router.push("/booking");
    router.refresh();
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="mt-8 space-y-6 rounded-xl border bg-white p-8 shadow-sm"
    >
      <div>
        <label className="mb-2 block font-medium">
          Select Customer
        </label>
        <select
          required
          value={customerId}
          onChange={(e) => setCustomerId(e.target.value)}
          className="w-full rounded-lg border bg-white p-3 text-black"
        >
          <option value="">Choose a customer</option>
          {customers.map((customer) => (
            <option key={customer.id} value={customer.id}>
              {customer.full_name} ({customer.email})
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="mb-2 block font-medium">
          Select Travel Package
        </label>
        <select
          required
          value={packageId}
          onChange={(e) => setPackageId(e.target.value)}
          className="w-full rounded-lg border bg-white p-3 text-black"
        >
          <option value="">Choose a package</option>
          {packages.map((item) => (
            <option key={item.id} value={item.id}>
              {item.package_name}
            </option>
          ))}
        </select>

        {packages.length === 0 && (
          <p className="mt-2 text-sm text-amber-700">
            No active packages found.
          </p>
        )}
      </div>

      {selectedPackage && (
        <div className="rounded-lg bg-indigo-50 p-4">
          <p className="text-sm text-slate-600">
            Selected package price
          </p>
          <p className="mt-1 text-2xl font-bold text-indigo-700">
            {new Intl.NumberFormat("en-IN", {
              style: "currency",
              currency: selectedPackage.currency,
              maximumFractionDigits: 2,
            }).format(selectedPackage.price)}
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
          value={travelDate}
          onChange={(e) => setTravelDate(e.target.value)}
          className="w-full rounded-lg border p-3"
        />
      </div>

      {message && (
        <p className="rounded-lg bg-red-50 p-3 text-red-600">
          {message}
        </p>
      )}

      <button
        type="submit"
        disabled={
          loading ||
          customers.length === 0 ||
          packages.length === 0
        }
        className="w-full rounded-lg bg-indigo-600 p-4 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
      >
        {loading ? "Creating Booking..." : "Create Booking"}
      </button>
    </form>
  );
}
