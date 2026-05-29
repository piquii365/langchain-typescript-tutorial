import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { loginUser } from "../api";

const Login: React.FC = () => {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      await loginUser({ email, password });
      navigate("/chat", { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="flex min-h-screen items-center justify-center px-4"
      style={{
        background:
          "radial-gradient(circle_at_top, #f8f4ef, #ece6dd 40%, #e3ddd4 100%)",
      }}
    >
      <div className="w-full max-w-md rounded-[28px] border border-[#d9d2c6] bg-white/90 p-8 shadow-[0_20px_60px_rgba(26,26,26,0.12)] backdrop-blur">
        <p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-[#9b5c42]">
          ZDH Consulting
        </p>
        <h1 className="mb-2 text-3xl font-semibold tracking-[-0.03em] text-[#1A1A1A]">
          Sign in
        </h1>
        <p className="mb-6 text-sm leading-6 text-[#666]">
          Use your email and password to open your chat workspace.
        </p>

        <form className="space-y-4" onSubmit={handleSubmit}>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#333]">Email</span>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-2xl border border-[#d8d2c6] bg-[#f8f6f2] px-4 py-3 text-[#1A1A1A] outline-none transition focus:border-[#9b5c42]"
              placeholder="you@company.com"
            />
          </label>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-[#333]">Password</span>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-2xl border border-[#d8d2c6] bg-[#f8f6f2] px-4 py-3 text-[#1A1A1A] outline-none transition focus:border-[#9b5c42]"
              placeholder="••••••••"
            />
          </label>

          {error && (
            <p className="rounded-2xl border border-[#e2b8ad] bg-[#fdf2ef] px-4 py-3 text-sm text-[#9d4a39]">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center rounded-2xl bg-[#1A1A1A] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#2b2b2b] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p className="mt-6 text-sm text-[#666]">
          Need an account?{" "}
          <Link
            to="/auth/register"
            className="font-medium text-[#9b5c42] underline decoration-[#d9b69f] underline-offset-4"
          >
            Register here
          </Link>
        </p>
      </div>
    </div>
  );
};

export default Login;
