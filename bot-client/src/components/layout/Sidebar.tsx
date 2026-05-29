import React, { useState } from "react";
import type { ChatThreadSummary } from "../../types/chat.types";
import type { User } from "../../types/auth.types";
import UserComponent from "../UserComponent";
import { FolderCog, Plus, Search } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";

function toTitle(content: string, maxLen = 38): string {
  const clean = content.replace(/\n/g, " ").trim();
  return clean.length > maxLen ? clean.slice(0, maxLen - 1) + "…" : clean;
}

const Sidebar: React.FC<{
  user: User | null;
  recentChats?: ChatThreadSummary[];
  activeThreadId?: string;
  viewMode: "recent" | "new";
  onNewChat?: () => void;
  onSelectChat?: (id: string) => void;
  onShowRecent?: () => void;
  onLogout?: () => void;
}> = ({
  user,
  recentChats,
  activeThreadId,
  viewMode,
  onNewChat,
  onSelectChat,
  onShowRecent,
  onLogout,
}) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const filtered = recentChats?.filter((chat) => {
    const haystack = `${chat.title} ${chat.preview}`.toLowerCase();
    return searchQuery ? haystack.includes(searchQuery.toLowerCase()) : true;
  });

  const isDocumentsActive = location.pathname.startsWith("/chat/admin/docs");

  return (
    <aside className="sidebar flex h-full w-65 flex-col border-r border-[#2B3990] bg-[#F5F4F0] font-sans">
      <div className="flex items-center justify-between px-3.5 pb-2.5 pt-3.5">
        <span className="text-[20px] font-bold tracking-[-0.02em] text-[#1A1A1A]">
          ZDH Consulting
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2 px-2.5 pb-1.5 pt-1">
        <button
          onClick={onShowRecent}
          className={`flex cursor-pointer items-center justify-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors duration-150 ${
            viewMode === "recent"
              ? "bg-[#ECEAE3] text-[#1A1A1A]"
              : "bg-transparent text-[#555] hover:bg-[#ECEAE3]"
          }`}
        >
          Recent chats
        </button>
        <button
          onClick={onNewChat}
          className={`flex cursor-pointer items-center justify-center gap-2 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors duration-150 ${
            viewMode === "new"
              ? "bg-[#1A1A1A] text-white"
              : "bg-transparent text-[#1CB24B] hover:bg-[#ECEAE3]"
          }`}
        >
          <div className="flex h-5.5 w-5.5 shrink-0 items-center justify-center rounded-full border-[1.5px] border-current">
            <Plus size={13} strokeWidth={2.5} color="currentColor" />
          </div>
          New chat
        </button>
      </div>

      {viewMode === "recent" ? (
        <>
          <div className="px-2.5 pb-2">
            {searchOpen ? (
              <div className="flex items-center gap-2 rounded-lg bg-[#ECEAE3] px-2.5 py-1.75">
                <Search size={14} color="#888" />
                <input
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onBlur={() => {
                    if (!searchQuery) setSearchOpen(false);
                  }}
                  placeholder="Search chats…"
                  className="flex-1 border-0 bg-transparent text-sm text-[#1A1A1A] outline-none"
                />
              </div>
            ) : (
              <button
                onClick={() => setSearchOpen(true)}
                className="flex w-full items-center gap-2 rounded-lg bg-transparent px-2.5 py-2 text-sm text-[#555] transition-colors duration-150 hover:bg-[#ECEAE3]"
              >
                <Search size={15} strokeWidth={2} />
                Search
              </button>
            )}
          </div>

          <div className="mx-2.5 mb-1.5 h-px bg-[#E0DDD5]" />

          <nav className="flex-1 overflow-y-auto px-1.5 py-0.5 scrollbar-none">
            {filtered && filtered.length > 0 ? (
              <ul className="m-0 list-none p-0">
                {filtered.map((chat) => {
                  const isActive = chat.threadId === activeThreadId;
                  return (
                    <li key={chat.threadId}>
                      <button
                        onClick={() => onSelectChat?.(chat.threadId)}
                        title={chat.preview || chat.title}
                        className={`block w-full rounded-lg px-2.5 py-2 text-left text-sm leading-[1.4] transition-colors duration-100 ${
                          isActive
                            ? "bg-[#ECEAE3] font-medium text-[#1A1A1A]"
                            : "bg-transparent font-normal text-[#3D3D3D] hover:bg-[#ECEAE3]"
                        }`}
                      >
                        <div className="truncate text-[13.5px] font-medium text-inherit">
                          {toTitle(chat.title)}
                        </div>
                        <div className="mt-0.5 truncate text-[12px] text-[#888]">
                          {toTitle(chat.preview, 48) || "No preview yet"}
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="px-3 py-6 text-center text-[13px] text-[#AAA]">
                {searchQuery ? "No results" : "No recent chats."}
              </div>
            )}
          </nav>
        </>
      ) : (
        <div className="flex flex-1 items-center justify-center px-4 py-8 text-center text-[13px] text-[#666]">
          <div className="max-w-44">
            <p className="mb-2 font-medium text-[#1A1A1A]">
              New chat is ready.
            </p>
            <p className="mb-4 leading-normal text-[#777]">
              Start a fresh conversation in the composer, or switch back to
              recent chats whenever you want.
            </p>
            <button
              onClick={onShowRecent}
              className="rounded-lg border border-[#D8D5CC] bg-white px-3.5 py-2 text-sm text-[#1A1A1A] transition-colors duration-100 hover:bg-[#ECEAE3]"
            >
              Back to recent chats
            </button>
          </div>
        </div>
      )}

      {user && (
        <div className="mt-auto border-t border-[#E0DDD5] px-2.5 pb-3 pt-2.5">
          {user.role === "admin" && (
            <button
              onClick={() => navigate("/chat/admin/docs")}
              className={`mb-2 flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-sm transition-colors duration-150 ${
                isDocumentsActive
                  ? "bg-[#1A1A1A] text-white"
                  : "bg-transparent text-[#555] hover:bg-[#ECEAE3]"
              }`}
            >
              <FolderCog size={15} strokeWidth={2} />
              Manage documents
            </button>
          )}
          <UserComponent user={user} onLogout={onLogout} />
        </div>
      )}
    </aside>
  );
};

export default Sidebar;
