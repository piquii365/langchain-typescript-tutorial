import type { FastifyInstance } from "fastify";
import cookie from "@fastify/cookie";
import secureSession from "@fastify/secure-session";
import { env } from "../config/env.config.ts";
import { passport } from "./passport.ts";

export async function registerAuthPlugin(app: FastifyInstance) {
  await app.register(cookie);
  await app.register(secureSession, {
    key: Buffer.from(env.SESSION_SECRET, "hex"),
    cookie: {
      path: "/",
      httpOnly: true,
      sameSite: "lax",
      secure: env.NODE_ENV === "production",
    },
  });

  await app.register(passport.initialize());
  await app.register(passport.secureSession());
}
