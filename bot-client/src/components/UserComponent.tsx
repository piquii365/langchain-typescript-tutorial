import React from "react";
import type { User } from "../types/auth.types";
import { LogOutIcon, ChevronUp } from "lucide-react";

const UserComponent: React.FC<{
  user: User;
  onLogout?: () => void;
}> = ({ user, onLogout }) => {
  const initials = (user.name ?? user.email)
    .split(" ")
    .map((w) => w[0])
    .join("")
    .toUpperCase()
    .slice(0, 2);
  return (
    <div className="flex cursor-default select-none items-center gap-2.5 rounded-[10px] px-2 py-1.5">
      <div
        aria-hidden
        className="flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-full bg-[#1A1A1A] text-[13px] font-bold tracking-[0.02em] text-white"
      >
        {initials}
      </div>

      <div className="min-w-0 flex-1">
        <p className="truncate text-[13.5px] font-semibold leading-[1.3] text-[#1A1A1A]">
          {user.name ?? user.email}
        </p>
        <p className="text-[12px] leading-[1.3] text-[#888]">{user.role}</p>
      </div>

      <div className="flex shrink-0 gap-0.5">
        <button
          aria-label="More options"
          className="flex cursor-pointer items-center justify-center rounded-[7px] border border-[#D8D5CC] bg-transparent p-1.25 text-[#555] transition-colors duration-100 hover:bg-[#ECEAE3]"
        >
          <ChevronUp size={15} color="#555" strokeWidth={2} />
        </button>
        <button
          aria-label="Logout"
          className="flex cursor-pointer items-center justify-center rounded-[7px] border border-[#D8D5CC] bg-transparent p-1.25 text-[#555] transition-colors duration-100 hover:bg-[#ECEAE3]"
          onClick={onLogout}
        >
          <LogOutIcon size={15} color="#555" strokeWidth={2} />
        </button>
      </div>
    </div>
  );
};

export default UserComponent;
