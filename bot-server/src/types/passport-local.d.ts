declare module "passport-local" {
  type Done = (error: unknown, user?: unknown, info?: unknown) => void;

  export class Strategy {
    constructor(
      options: {
        usernameField?: string;
        passwordField?: string;
      },
      verify: (username: string, password: string, done: Done) => void,
    );
  }
}
