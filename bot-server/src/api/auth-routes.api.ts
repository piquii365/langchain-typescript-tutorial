import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { userRepository } from "../auth/user.repository.ts";
import type { PublicUser, RegisterUserInput } from "../auth/auth.types.ts";

function getSessionUser(request: FastifyRequest): PublicUser | null {
  const user = (request as FastifyRequest & { user?: PublicUser }).user;
  return user ?? null;
}

function requireSessionUser(
  request: FastifyRequest,
  reply: FastifyReply,
): PublicUser | null {
  const user = getSessionUser(request);
  if (!user) {
    reply.code(401).send({ error: "Unauthorized" });
    return null;
  }

  return user;
}

export async function registerAuthRoutes(app: FastifyInstance) {
  app.post("/auth/login", async (request, reply) => {
    const body = request.body as { email?: string; password?: string };

    if (!body.email || !body.password) {
      return reply
        .code(400)
        .send({ error: "Email and password are required." });
    }

    const user = await userRepository.verifyPassword(body.email, body.password);
    if (!user) {
      return reply.code(401).send({ error: "Invalid email or password." });
    }

    await request.logIn(user);

    return {
      user,
    };
  });

  app.post("/auth/register", async (request, reply) => {
    const body = request.body as RegisterUserInput;
    if (!body.email || !body.password || !body.name) {
      return reply
        .code(400)
        .send({ error: "Name, email, and password are required." });
    }

    const user = await userRepository.create(body);
    await request.logIn(user);

    return {
      user,
    };
  });

  app.get("/auth/me", async (request, reply) => {
    const user = requireSessionUser(request, reply);
    if (!user) {
      return;
    }

    return { user };
  });

  app.post("/auth/logout", async (request) => {
    request.session.delete();
    return { success: true };
  });
}

export { getSessionUser, requireSessionUser };
