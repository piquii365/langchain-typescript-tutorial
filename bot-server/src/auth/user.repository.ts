import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { getRedisClient } from "../lib/redis.client.ts";
import type {
  AuthUserRecord,
  PublicUser,
  RegisterUserInput,
} from "./auth.types.ts";

const USER_KEY_PREFIX = "auth:user:id:";
const USER_EMAIL_KEY_PREFIX = "auth:user:email:";

function toPublicUser(user: AuthUserRecord): PublicUser {
  const { passwordHash, ...publicUser } = user;
  return publicUser;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export class UserRepository {
  async create(input: RegisterUserInput): Promise<PublicUser> {
    const client = await getRedisClient();
    const email = normalizeEmail(input.email);
    const existingId = await client.get(`${USER_EMAIL_KEY_PREFIX}${email}`);

    if (existingId) {
      throw new Error("An account with this email already exists.");
    }

    const user: AuthUserRecord = {
      id: randomUUID(),
      email,
      passwordHash: await bcrypt.hash(input.password, 12),
      name: input.name.trim(),
      ...(input.companyName ? { companyName: input.companyName.trim() } : {}),
      ...(input.companyRole ? { companyRole: input.companyRole.trim() } : {}),
      ...(input.phoneNumber ? { phoneNumber: input.phoneNumber.trim() } : {}),
      role: "user",
      createdAt: new Date().toISOString(),
    };

    await client.set(`${USER_EMAIL_KEY_PREFIX}${email}`, user.id);
    await client.set(`${USER_KEY_PREFIX}${user.id}`, JSON.stringify(user));

    return toPublicUser(user);
  }

  async findById(userId: string): Promise<PublicUser | null> {
    const client = await getRedisClient();
    const raw = await client.get(`${USER_KEY_PREFIX}${userId}`);

    if (!raw) {
      return null;
    }

    return toPublicUser(JSON.parse(raw) as AuthUserRecord);
  }

  async findByEmail(email: string): Promise<PublicUser | null> {
    const client = await getRedisClient();
    const normalizedEmail = normalizeEmail(email);
    const userId = await client.get(
      `${USER_EMAIL_KEY_PREFIX}${normalizedEmail}`,
    );

    if (!userId) {
      return null;
    }

    return this.findById(userId);
  }

  async verifyPassword(
    email: string,
    password: string,
  ): Promise<PublicUser | null> {
    const client = await getRedisClient();
    const normalizedEmail = normalizeEmail(email);
    const userId = await client.get(
      `${USER_EMAIL_KEY_PREFIX}${normalizedEmail}`,
    );

    if (!userId) {
      return null;
    }

    const raw = await client.get(`${USER_KEY_PREFIX}${userId}`);
    if (!raw) {
      return null;
    }

    const user = JSON.parse(raw) as AuthUserRecord;
    const matches = await bcrypt.compare(password, user.passwordHash);

    return matches ? toPublicUser(user) : null;
  }
}

export const userRepository = new UserRepository();
