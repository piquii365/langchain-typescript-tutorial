import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { registerUser } from "../api";

const Register: React.FC = () => {
  const navigate = useNavigate();
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    companyName: "",
    companyRole: "",
    phoneNumber: "",
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const updateField =
    (field: keyof typeof form) =>
    (event: React.ChangeEvent<HTMLInputElement>) => {
      setForm((current) => ({ ...current, [field]: event.target.value }));
    };

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      await registerUser({
        name: form.name,
        email: form.email,
        password: form.password,
        companyName: form.companyName || undefined,
        companyRole: form.companyRole || undefined,
        phoneNumber: form.phoneNumber || undefined,
      });
      navigate("/chat", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[radial-gradient(circle_at_top,#f8f4ef,#ece6dd_40%,#e3ddd4_100%)] px-4 py-10">
      <div className="w-full max-w-2xl rounded-[28px] border border-[#d9d2c6] bg-white/90 p-8 shadow-[0_20px_60px_rgba(26,26,26,0.12)] backdrop-blur">
        <p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-[#9b5c42]">
          ZDH Consulting
        </p>
        <h1 className="mb-2 text-3xl font-semibold tracking-[-0.03em] text-[#1A1A1A]">
          Create your account
        </h1>
        <p className="mb-6 text-sm leading-6 text-[#666]">
          Register with email and password. Company details and phone are
          optional.
        </p>

        <form className="grid gap-4 md:grid-cols-2" onSubmit={handleSubmit}>
          <label className="block space-y-1.5 md:col-span-1">
            <span className="text-sm font-medium text-[#333]">Name</span>
            <input
              type="text"
              required
              value={form.name}
              onChange={updateField("name")}
              className="w-full rounded-2xl border border-[#d8d2c6] bg-[#f8f6f2] px-4 py-3 text-[#1A1A1A] outline-none transition focus:border-[#9b5c42]"
              placeholder="Your full name"
            />
          </label>

          <label className="block space-y-1.5 md:col-span-1">
            <span className="text-sm font-medium text-[#333]">Email</span>
            <input
              type="email"
              required
              value={form.email}
              onChange={updateField("email")}
              className="w-full rounded-2xl border border-[#d8d2c6] bg-[#f8f6f2] px-4 py-3 text-[#1A1A1A] outline-none transition focus:border-[#9b5c42]"
              placeholder="you@company.com"
            />
          </label>

          <label className="block space-y-1.5 md:col-span-2">
            <span className="text-sm font-medium text-[#333]">Password</span>
            <input
              type="password"
              required
              value={form.password}
              onChange={updateField("password")}
              className="w-full rounded-2xl border border-[#d8d2c6] bg-[#f8f6f2] px-4 py-3 text-[#1A1A1A] outline-none transition focus:border-[#9b5c42]"
              placeholder="At least 8 characters"
            />
          </label>

          <label className="block space-y-1.5 md:col-span-1">
            <span className="text-sm font-medium text-[#333]">Company</span>
            <input
              type="text"
              value={form.companyName}
              onChange={updateField("companyName")}
              className="w-full rounded-2xl border border-[#d8d2c6] bg-[#f8f6f2] px-4 py-3 text-[#1A1A1A] outline-none transition focus:border-[#9b5c42]"
              placeholder="Optional company name"
            />
          </label>

          <label className="block space-y-1.5 md:col-span-1">
            <span className="text-sm font-medium text-[#333]">Role</span>
            <input
              type="text"
              value={form.companyRole}
              onChange={updateField("companyRole")}
              className="w-full rounded-2xl border border-[#d8d2c6] bg-[#f8f6f2] px-4 py-3 text-[#1A1A1A] outline-none transition focus:border-[#9b5c42]"
              placeholder="Optional role or title"
            />
          </label>

          <label className="block space-y-1.5 md:col-span-2">
            <span className="text-sm font-medium text-[#333]">Phone</span>
            <input
              type="tel"
              value={form.phoneNumber}
              onChange={updateField("phoneNumber")}
              className="w-full rounded-2xl border border-[#d8d2c6] bg-[#f8f6f2] px-4 py-3 text-[#1A1A1A] outline-none transition focus:border-[#9b5c42]"
              placeholder="Optional phone number"
            />
          </label>

          {error && (
            <p className="rounded-2xl border border-[#e2b8ad] bg-[#fdf2ef] px-4 py-3 text-sm text-[#9d4a39] md:col-span-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center rounded-2xl bg-[#1A1A1A] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#2b2b2b] disabled:cursor-not-allowed disabled:opacity-60 md:col-span-2"
          >
            {submitting ? "Creating account..." : "Create account"}
          </button>
        </form>

        <p className="mt-6 text-sm text-[#666]">
          Already registered?{" "}
          <Link
            to="/auth/login"
            className="font-medium text-[#9b5c42] underline decoration-[#d9b69f] underline-offset-4"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Register;
