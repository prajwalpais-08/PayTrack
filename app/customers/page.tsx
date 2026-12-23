
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import Link from "next/link";

export default async function CustomersPage() {
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", user.id)
    .single();

  if (!profile || !["admin", "staff"].includes(profile.role)) {
    redirect("/login");
  }

  const { data: customers, error } = await supabase
    .from("customers")
    .select("*")
    .order("created_at", { ascending: false });

  if (error) throw new Error(error.message);

  return (
    <main className="min-h-screen bg-slate-50 p-8">
      <div className="mx-auto max-w-6xl">

        <Link href="/dashboard" className="text-indigo-600">
          ← Back to Dashboard
        </Link>

        <div className="mt-8 flex items-center justify-between">
          <h1 className="text-3xl font-bold">Customers</h1>

          <Link
            href="/customers/new"
            className="rounded-lg bg-indigo-600 px-5 py-3 text-white"
          >
            + Add Customer
          </Link>
        </div>

        <div className="mt-8 overflow-x-auto rounded-xl border bg-white">
          <table className="w-full text-left">
            <thead className="bg-slate-100">
              <tr>
                <th className="p-4">Customer</th>
                <th className="p-4">Email</th>
                <th className="p-4">Phone</th>
                <th className="p-4">Registered</th>
              </tr>
            </thead>

            <tbody>
              {customers?.map((customer) => (
                <tr key={customer.id} className="border-t">
                  <td className="p-4">{customer.full_name}</td>
                  <td className="p-4">{customer.email || "-"}</td>
                  <td className="p-4">{customer.phone || "-"}</td>
                  <td className="p-4">
                    {new Date(customer.created_at).toLocaleDateString("en-IN")}
                  </td>
                </tr>
              ))}

              {(!customers || customers.length === 0) && (
                <tr>
                  <td colSpan={4} className="p-8 text-center">
                    No customers yet. Add your first customer!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </main>
  );
}
