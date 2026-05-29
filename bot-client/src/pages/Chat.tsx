import React, { useState, useRef, useEffect } from "react";
import { useOutletContext } from "react-router-dom";
import ReactMarkdown from "react-markdown";
import type { ChatMessage, ChatThreadSummary } from "../types/chat.types";
import type { User } from "../types/auth.types";
import { streamRagChat, terminateRun } from "../api";

import {
  Plus,
  Mic,
  GraduationCap,
  Coffee,
  Send,
  Phone,
  HelpCircle,
} from "lucide-react";

// ── Helpers ──────────────────────────────────────────────────────────────────

function getGreeting(): string {
  const h = new Date().getHours();
  if (h < 12) return "Morning";
  if (h < 17) return "Afternoon";
  return "Evening";
}

const SUGGESTION_CHIPS = [
  { icon: <Phone size={14} />, label: "Contact Support" },
  { icon: <GraduationCap size={14} />, label: "Learn" },
  { icon: <HelpCircle size={14} />, label: "Troubleshoot" },
  { icon: <Coffee size={14} />, label: "Life stuff" },
];

function MessageBubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === "user";
  return (
    <div className={`mb-4.5 flex ${isUser ? "justify-end" : "justify-start"}`}>
      {!isUser && (
        <div className="mt-0.5 mr-2.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#CC785C]">
          <img src="/main-logo.svg" width="14" height="14" />
        </div>
      )}
      <div
        className={`max-w-[68%] whitespace-pre-wrap text-[15px] leading-[1.6] text-[#1A1A1A] ${
          isUser
            ? "rounded-[18px_18px_4px_18px] bg-[#ECEAE3] px-4 py-2.5"
            : "bg-transparent px-0 py-2.5"
        }`}
      >
        <ReactMarkdown
          components={{
            p: ({ children }) => <p className="mb-2 last:mb-0">{children}</p>,
            ul: ({ children }) => (
              <ul className="mb-2 list-disc pl-5 last:mb-0">{children}</ul>
            ),
            ol: ({ children }) => (
              <ol className="mb-2 list-decimal pl-5 last:mb-0">{children}</ol>
            ),
            a: ({ href, children }) => (
              <a
                href={href}
                target="_blank"
                rel="noreferrer"
                className="text-[#2B3990] underline"
              >
                {children}
              </a>
            ),
            code: ({ children }) => (
              <code className="rounded bg-[#ECEAE3] px-1 py-0.5 text-[13px]">
                {children}
              </code>
            ),
          }}
        >
          {msg.content}
        </ReactMarkdown>
      </div>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────

const Chat: React.FC = () => {
  const { user, threadId, messages, setMessages, refreshHistory } =
    useOutletContext<{
      user: User | null;
      threadId: string;
      messages: ChatMessage[];
      setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>;
      refreshHistory: () => Promise<ChatThreadSummary[] | void>;
    }>();

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const runIdRef = useRef<string | null>(null);
  const controllerRef = useRef<AbortController | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const threadIdRef = useRef(threadId);

  useEffect(() => {
    threadIdRef.current = threadId;
  }, [threadId]);

  const isEmptyChat = messages.length === 0;

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  // Auto-resize textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 180) + "px";
  }, [input]);

  const handleSend = async () => {
    const text = input.trim();
    if (!text || sending) return;
    const assistantMessageId = crypto.randomUUID();

    setMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: "user", content: text },
      {
        id: assistantMessageId,
        role: "assistant",
        content: "Thinking…",
      },
    ]);
    setInput("");
    setSending(true);

    let assistantContent = "";

    try {
      // create an abort controller for this request so the user can stop it
      const controller = new AbortController();
      controllerRef.current = controller;

      await streamRagChat({
        message: text,
        threadId: threadIdRef.current,
        signal: controller.signal,
        onEvent: (event) => {
          if (event.type === "run_id") {
            runIdRef.current = event.data;
            return;
          }
          if (event.type === "token") {
            assistantContent += event.data;
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantMessageId
                  ? { ...msg, content: assistantContent }
                  : msg,
              ),
            );
            return;
          }

          if (event.type === "approval_required") {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === assistantMessageId
                  ? {
                      ...msg,
                      content:
                        assistantContent +
                        "\n\nApproval is required before the answer can continue.",
                    }
                  : msg,
              ),
            );
            return;
          }

          if (event.type === "error") {
            throw new Error(event.data);
          }
        },
      });

      if (user) {
        await refreshHistory();
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : "Failed to stream response.";

      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === assistantMessageId
            ? {
                ...msg,
                content:
                  assistantContent ||
                  `Sorry, I could not complete the request. ${errorMessage}`,
              }
            : msg,
        ),
      );
    } finally {
      setSending(false);
      controllerRef.current = null;
      runIdRef.current = null;
    }
  };

  const handleStop = async () => {
    // abort local fetch
    try {
      controllerRef.current?.abort();
    } catch {
      /* ignore */
    }

    // also ask server to terminate the run if we have a runId
    try {
      if (runIdRef.current) {
        await terminateRun(runIdRef.current);
      }
    } catch {
      /* ignore */
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const firstName = user?.name?.split(" ")[0] ?? "there";

  return (
    <div className="relative flex h-full flex-col bg-[#F5F4F0] font-sans">
      <div className="flex flex-1 flex-col overflow-y-auto scrollbar-none">
        {isEmptyChat ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-0 pb-20">
            <div className="mb-10 flex items-center gap-4">
              <img src="/main-logo.svg" width="44" height="44" />
              <h1 className="m-0 text-[clamp(28px,4vw,42px)] font-medium tracking-[-0.02em] text-[#1A1A1A]">
                {getGreeting()}, {firstName}
              </h1>
            </div>
          </div>
        ) : (
          <div className="mx-auto w-full max-w-180 px-5 pb-10 pt-6">
            {messages.map((msg, i) => (
              <MessageBubble key={msg.id ?? i} msg={msg} />
            ))}
            {/* Assistant 'Thinking…' is shown inside the assistant message bubble; duplicate page-level loader removed. */}
            <div ref={bottomRef} />
          </div>
        )}
      </div>

      <div
        className={`box-border mx-auto w-full max-w-180 self-center px-5 ${
          isEmptyChat ? "pb-7" : "pb-5"
        }`}
      >
        <div
          className={`rounded-2xl bg-white px-4 pb-2.5 pt-3.5 shadow-[0_1px_4px_rgba(0,0,0,0.08)] ${
            isEmptyChat ? "mb-3.5" : "mb-0"
          }`}
        >
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="How can I help you today?"
            rows={1}
            className="mb-2.5 box-border w-full resize-none overflow-y-hidden border-0 bg-transparent text-[15px] leading-[1.55] text-[#1A1A1A] outline-none"
          />

          <div className="flex items-center justify-between">
            <button
              aria-label="Attach"
              className="flex cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent p-1.5 transition-colors duration-100 hover:bg-[#F0EEE8]"
            >
              <Plus size={18} color="#666" strokeWidth={2} />
            </button>

            <div className="flex items-center gap-1">
              <button
                aria-label="Microphone"
                className="flex cursor-pointer items-center justify-center rounded-lg border-0 bg-transparent p-1.5 transition-colors duration-100 hover:bg-[#F0EEE8]"
              >
                <Mic size={17} color="#666" strokeWidth={2} />
              </button>
              {sending ? (
                <button
                  onClick={handleStop}
                  aria-label="Stop"
                  className="flex cursor-pointer items-center justify-center rounded-lg border-0 bg-[#FF4D4D] p-1.75 text-white transition-colors duration-100 hover:bg-[#e04343]"
                >
                  Stop
                </button>
              ) : (
                input.trim() && (
                  <button
                    onClick={handleSend}
                    aria-label="Send"
                    className="flex cursor-pointer items-center justify-center rounded-lg border-0 bg-[#1A1A1A] p-1.75 transition-colors duration-100 hover:bg-[#333]"
                  >
                    <Send size={15} color="#FFF" strokeWidth={2} />
                  </button>
                )
              )}
            </div>
          </div>
        </div>

        {isEmptyChat && (
          <div className="flex flex-wrap justify-center gap-2">
            {SUGGESTION_CHIPS.map(({ icon, label }) => (
              <button
                key={label}
                onClick={() => setInput(label + ": ")}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#D8D5CC] bg-transparent px-3.5 py-1.75 text-[13.5px] text-[#3D3D3D] transition-[background-color,border-color] duration-100 hover:border-[#C5C2BA] hover:bg-[#ECEAE3]"
              >
                {icon}
                {label}
              </button>
            ))}
          </div>
        )}

        <p className="mt-2.5 text-center text-[11.5px] text-[#AAA]">
          AI can make mistakes. Please double-check responses.
        </p>
      </div>
    </div>
  );
};

export default Chat;
