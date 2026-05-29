export type Role = "user" | "admin";

export type User = {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  companyName?: string | null;
  companyRole?: string | null;
  phoneNumber?: string | null;
  avatarUrl?: string | null;
};

export type AdminConversation = {
  id: string;
  user_id: string | null;
  title: string | null;
};

export type LoginPayload = {
  email: string;
  password: string;
};

export type RegisterPayload = {
  name: string;
  email: string;
  password: string;
  companyName?: string;
  companyRole?: string;
  phoneNumber?: string;
};
