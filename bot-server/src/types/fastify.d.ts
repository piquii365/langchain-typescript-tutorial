import type { PublicUser } from "../auth/auth.types.ts";

declare module "fastify" {
  interface PassportUser extends PublicUser {}
}
