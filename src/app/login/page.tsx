"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [fullName, setFullName] = useState("Saumya Bansal");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      const supabase = createClient();

      if (mode === "signin") {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) {
          setError(signInError.message);
          return;
        }
        router.push("/");
        router.refresh();
      } else {
        const { error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName },
          },
        });
        if (signUpError) {
          setError(signUpError.message);
          return;
        }
        setNotice(
          "Account created. If email confirmation is enabled in Supabase, please confirm your email before signing in."
        );
        setMode("signin");
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to Supabase authentication."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F8FAFC] px-4">
      <div className="w-full max-w-md rounded-lg border border-[#E2E8F0] bg-white p-6 shadow-sm">
        <div className="mb-6">
          <div className="inline-block rounded bg-[#1E3A5F] px-2.5 py-1 text-xs font-semibold text-white">
            Growvia AI
          </div>
          <h1 className="mt-3 text-xl font-semibold text-[#1E293B]">
            {mode === "signin"
              ? "Sign in to your workspace"
              : "Create owner account"}
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Private AI Freelancing Management &amp; Automation System
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-2 text-sm text-[#DC2626]">
            {error}
          </div>
        )}
        {notice && (
          <div className="mb-4 rounded-md border border-[#BBF7D0] bg-[#F0FDF4] px-3 py-2 text-sm text-[#16A34A]">
            {notice}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && (
            <div>
              <label className="mb-1 block text-sm font-medium text-[#1E293B]">
                Full Name
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm text-[#1E293B] focus:border-[#3B82F6] focus:outline-none"
              />
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-[#1E293B]">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm text-[#1E293B] focus:border-[#3B82F6] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-[#1E293B]">
              Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-md border border-[#E2E8F0] px-3 py-2 text-sm text-[#1E293B] focus:border-[#3B82F6] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-md bg-[#3B82F6] px-4 py-2 text-sm font-medium text-white hover:bg-[#2563EB] disabled:opacity-60"
          >
            {loading
              ? "Please wait..."
              : mode === "signin"
                ? "Sign In"
                : "Create Account"}
          </button>
        </form>

        <div className="mt-4 border-t border-[#E2E8F0] pt-4 text-center text-sm text-[#64748B]">
          {mode === "signin" ? (
            <button
              type="button"
              onClick={() => setMode("signup")}
              className="font-medium text-[#3B82F6] hover:underline"
            >
              First time? Create owner account
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setMode("signin")}
              className="font-medium text-[#3B82F6] hover:underline"
            >
              Already have an account? Sign in
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

