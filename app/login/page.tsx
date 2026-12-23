
"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const supabase = createClient();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    const { data, error: loginError } =
      await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

    if (loginError || !data.user) {
      setError("Invalid email or password. Please try again.");
      setLoading(false);
      return;
    }

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role")
      .eq("id", data.user.id)
      .single();

    if (profileError || !profile) {
      await supabase.auth.signOut();
      setError("Your PayTrack profile could not be found. Please contact support.");
      setLoading(false);
      return;
    }

    setLoading(false);

    if (profile.role === "admin" || profile.role === "staff") {
      router.replace("/dashboard");
    } else if (profile.role === "customer") {
      router.replace("/customer-dashboard");
    } else {
      await supabase.auth.signOut();
      setError("Your account does not have an authorized PayTrack role.");
      return;
    }

    router.refresh();
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-100 px-4 py-10">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-lg">

        <div className="mb-8 text-center">
          <h1 className="text-3xl font-bold text-indigo-700">
            PayTrack
          </h1>
          <p className="mt-2 text-sm text-slate-500">
            Smart Payment Reconciliation System
          </p>
        </div>

        {/* <h2 className="text-xl font-semibold">
          Sign In
        </h2> */}

        {/* <p className="mb-6 mt-1 text-sm text-slate-500">
          Admins and customers can sign in here.
        </p> */}

        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="mb-2 block text-sm font-medium">
              Email address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter your email"
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-indigo-500"
            />
          </div>

          <div>
            <label className="mb-2 block text-sm font-medium">
              Password
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-indigo-500"
            />
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
            >
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-lg bg-indigo-600 py-3 font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="mt-7 border-t border-slate-200 pt-6 text-center">
          <p className="text-sm font-medium text-slate-700">
            Are you a customer?
          </p>

          <Link
            href="/signup"
            className="mt-3 inline-block w-full rounded-lg border border-indigo-600 px-4 py-3 font-semibold text-indigo-600 hover:bg-indigo-50"
          >
            Create Customer Account
          </Link>

          {/* <p className="mt-4 text-xs text-slate-400">
            New customers can register here. Existing customers can sign in above.
          </p> */}
        </div>

      </div>
    </main>
  );
}
