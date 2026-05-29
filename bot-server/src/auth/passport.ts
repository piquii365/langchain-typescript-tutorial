import { Authenticator } from "@fastify/passport";
import { Strategy as LocalStrategy } from "passport-local";
import type { PublicUser } from "./auth.types.ts";
import { userRepository } from "./user.repository.ts";

export const passport = new Authenticator({
  key: "user-session",
  userProperty: "user",
});

passport.use(
  "local",
  new LocalStrategy(
    {
      usernameField: "email",
      passwordField: "password",
    },
    async (email, password, done) => {
      try {
        const user = await userRepository.verifyPassword(email, password);
        if (!user) {
          done(null, false, {
            message: "Invalid email or password.",
          });
          return;
        }

        done(null, user as PublicUser);
      } catch (error) {
        done(error as Error);
      }
    },
  ),
);

passport.registerUserSerializer(async (user: PublicUser) => user.id);
passport.registerUserDeserializer(async (userId: string) => {
  const user = await userRepository.findById(userId);
  return user ?? null;
});
