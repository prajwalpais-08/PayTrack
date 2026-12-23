
"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

type TravelPackage = {
  id: string;
  package_name: string;
  description: string | null;
  price: number;
  currency: string;
  is_active: boolean;
};

export default function PackagesPage() {
  const supabase = useMemo(() => createClient(), []);

  const [packages, setPackages] = useState<TravelPackage[]>([]);
  const [packageName, setPackageName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [noticeType, setNoticeType] = useState<"success" | "error">("success");

  const loadPackages = useCallback(async () => {
    setLoading(true);

    const { data, error } = await supabase
      .from("packages")
      .select("id, package_name, description, price, currency, is_active")
      .order("created_at", { ascending: false });

    if (error) {
      setNotice(error.message);
      setNoticeType("error");
    } else {
      setPackages((data ?? []) as TravelPackage[]);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    void loadPackages();
  }, [loadPackages]);

  function resetForm() {
    setPackageName("");
    setDescription("");
    setPrice("");
    setEditingId(null);
  }

  function startEditing(item: TravelPackage) {
    setEditingId(item.id);
    setPackageName(item.package_name);
    setDescription(item.description ?? "");
    setPrice(String(item.price));
    setNotice("");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setNotice("");

    const amount = Number(price);

    if (!packageName.trim() || !Number.isFinite(amount) || amount <= 0) {
      setNotice("Enter a package name and a valid price.");
      setNoticeType("error");
      return;
    }

    setSaving(true);

    const packageData = {
      package_name: packageName.trim(),
      description: description.trim() || null,
      price: amount,
      currency: "INR",
    };

    let error;

    if (editingId) {
      const result = await supabase
        .from("packages")
        .update(packageData)
        .eq("id", editingId);

      error = result.error;
    } else {
      const result = await supabase
        .from("packages")
        .insert({
          ...packageData,
          is_active: true,
        });

      error = result.error;
    }

    setSaving(false);

    if (error) {
      setNotice(error.message);
      setNoticeType("error");
      return;
    }

    setNotice(editingId ? "Package updated successfully." : "Package added successfully.");
    setNoticeType("success");

    resetForm();
    await loadPackages();
  }

  async function togglePackage(item: TravelPackage) {
    setNotice("");

    const { error } = await supabase
      .from("packages")
      .update({ is_active: !item.is_active })
      .eq("id", item.id);

    if (error) {
      setNotice(error.message);
      setNoticeType("error");
      return;
    }

    setNotice(
      item.is_active
        ? "Package deactivated successfully."
        : "Package activated successfully."
    );
    setNoticeType("success");

    await loadPackages();
  }

  function formatPrice(amount: number, currency: string) {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency,
      maximumFractionDigits: 2,
    }).format(Number(amount));
  }

  return (
    <main className="min-h-screen bg-slate-50 p-6 md:p-8">
      <div className="mx-auto max-w-6xl">

        <Link
          href="/dashboard"
          className="text-indigo-600 hover:underline"
        >
          ← Back to Dashboard
        </Link>

        <div className="mt-8">
          <h1 className="text-3xl font-bold text-slate-900">
            Package Management
          </h1>
          <p className="mt-2 text-slate-500">
            Add and manage travel packages and their prices.
          </p>
        </div>

        <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold">
            {editingId ? "Edit Package" : "Add New Package"}
          </h2>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="mb-2 block font-medium">
                Package Name
              </label>
              <input
                required
                value={packageName}
                onChange={(e) => setPackageName(e.target.value)}
                placeholder="Example: Bali Holiday"
                className="w-full rounded-lg border p-3"
              />
            </div>

            <div>
              <label className="mb-2 block font-medium">
                Description
              </label>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe the travel package"
                rows={3}
                className="w-full rounded-lg border p-3"
              />
            </div>

            <div>
              <label className="mb-2 block font-medium">
                Package Price (₹)
              </label>
              <input
                required
                type="number"
                min="0.01"
                step="0.01"
                value={price}
                onChange={(e) => setPrice(e.target.value)}
                placeholder="Example: 45000"
                className="w-full rounded-lg border p-3"
              />
            </div>

            <div className="flex flex-wrap gap-3">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : editingId
                    ? "Update Package"
                    : "Add Package"}
              </button>

              {editingId && (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-lg border px-6 py-3"
                >
                  Cancel
                </button>
              )}
            </div>
          </form>

          {notice && (
            <p
              className={`mt-4 rounded-lg p-3 ${
                noticeType === "error"
                  ? "bg-red-50 text-red-600"
                  : "bg-green-50 text-green-700"
              }`}
            >
              {notice}
            </p>
          )}
        </section>

        <section className="mt-8 rounded-xl border bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold">
            All Travel Packages
          </h2>

          {loading ? (
            <p className="mt-6 text-slate-500">Loading packages...</p>
          ) : packages.length === 0 ? (
            <p className="mt-6 text-slate-500">
              No packages found.
            </p>
          ) : (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[650px] text-left">
                <thead>
                  <tr className="border-b bg-slate-50">
                    <th className="p-3">Package</th>
                    <th className="p-3">Price</th>
                    <th className="p-3">Status</th>
                    <th className="p-3">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {packages.map((item) => (
                    <tr key={item.id} className="border-b">
                      <td className="p-3">
                        <p className="font-semibold">{item.package_name}</p>
                        <p className="mt-1 text-sm text-slate-500">
                          {item.description || "No description"}
                        </p>
                      </td>

                      <td className="p-3 font-medium">
                        {formatPrice(item.price, item.currency)}
                      </td>

                      <td className="p-3">
                        <span
                          className={`rounded-full px-3 py-1 text-sm ${
                            item.is_active
                              ? "bg-green-100 text-green-700"
                              : "bg-slate-100 text-slate-600"
                          }`}
                        >
                          {item.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td className="p-3">
                        <div className="flex flex-wrap gap-3">
                          <button
                            type="button"
                            onClick={() => startEditing(item)}
                            className="font-medium text-indigo-600 hover:underline"
                          >
                            Edit
                          </button>

                          <button
                            type="button"
                            onClick={() => togglePackage(item)}
                            className="font-medium text-slate-600 hover:underline"
                          >
                            {item.is_active ? "Deactivate" : "Activate"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

      </div>
    </main>
  );
}
