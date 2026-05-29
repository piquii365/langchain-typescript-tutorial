export type AuthUserRecord = {
  id: string;
  email: string;
  passwordHash: string;
  name: string;
  companyName?: string;
  companyRole?: string;
  phoneNumber?: string;
  role: "user" | "admin";
  createdAt: string;
};

export type PublicUser = Omit<AuthUserRecord, "passwordHash">;

export type RegisterUserInput = {
  name: string;
  email: string;
  password: string;
  companyName?: string;
  companyRole?: string;
  phoneNumber?: string;
};

export type LoginUserInput = {
  email: string;
  password: string;
};
