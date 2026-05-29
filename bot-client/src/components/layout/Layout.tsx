import React, { useCallback, useEffect, useState } from "react";
import Sidebar from "./Sidebar";
import { Outlet, useNavigate } from "react-router-dom";
import type { ChatMessage, ChatThreadSummary } from "../../types/chat.types";
import type { User } from "../../types/auth.types";
import {
  getChatHistory,
  getChatThread,
  getCurrentUser,
  logoutUser,
} from "../../api";

const Layout: React.FC = () => {
  const navigate = useNavigate();
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [recentChats, setRecentChats] = useState<ChatThreadSummary[]>([]);
  const [activeThreadId, setActiveThreadId] = useState<string>(
    crypto.randomUUID(),
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [viewMode, setViewMode] = useState<"recent" | "new">("recent");

  const refreshHistory = useCallback(async () => {
    if (!currentUser) {
      setRecentChats([]);
      return [];
    }

    const response = await getChatHistory();
    setRecentChats(response.threads);
    return response.threads;
  }, [currentUser]);

  const openThread = useCallback(async (threadId: string) => {
    setActiveThreadId(threadId);
    setViewMode("recent");
    const response = await getChatThread(threadId);
    setMessages(response.messages);
  }, []);

  const startNewChat = useCallback(() => {
    setActiveThreadId(crypto.randomUUID());
    setMessages([]);
    setViewMode("new");
  }, []);

  const handleLogout = useCallback(async () => {
    await logoutUser();
    setCurrentUser(null);
    setRecentChats([]);
    setMessages([]);
    navigate("/auth/login", { replace: true });
  }, [navigate]);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const me = await getCurrentUser();

        if (cancelled) {
          return;
        }

        setCurrentUser(me.user);
        if (me.user) {
          const threads = await getChatHistory();
          if (cancelled) {
            return;
          }

          setRecentChats(threads.threads);
          if (threads.threads.length > 0) {
            await openThread(threads.threads[0].threadId);
            return;
          }
        }

        setRecentChats([]);
        setViewMode("new");
        setMessages([]);
      } catch {
        if (!cancelled) {
          setCurrentUser(null);
          setRecentChats([]);
          setMessages([]);
          setViewMode("new");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [openThread]);

  return (
    <div className="flex h-screen overflow-hidden">
      <Sidebar
        user={currentUser}
        recentChats={recentChats}
        activeThreadId={activeThreadId}
        viewMode={viewMode}
        onNewChat={startNewChat}
        onSelectChat={openThread}
        onShowRecent={() => setViewMode("recent")}
        onLogout={handleLogout}
      />
      <main className="flex-1 overflow-auto">
        <Outlet
          context={{
            user: currentUser,
            threadId: activeThreadId,
            messages,
            setMessages,
            refreshHistory,
          }}
        />
      </main>
    </div>
  );
};

export default Layout;
