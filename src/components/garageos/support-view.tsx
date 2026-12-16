"use client";

// پشتیبانی تعمیرگاه: گفت‌وگو با مشتریان + ارتباط با مدیر کل سیستم

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Headset, MessagesSquare, Send, Loader2, Phone, Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EmptyState } from "@/components/garageos/shared";
import {
  sendGarageSupportMessage,
  sendGarageThreadReply,
} from "@/app/actions";
import type { GarageData, SupportThreadDTO } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";

/** حباب پیام‌های یک گفت‌وگو */
function ChatBubbles({
  messages,
  mineLabel,
  theirLabel,
}: {
  messages: { id: string; sender: string; body: string; createdAt: string }[];
  mineLabel: string;
  theirLabel: string;
}) {
  const endRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length]);

  return (
    <div className="custom-scrollbar max-h-96 space-y-3 overflow-y-auto rounded-lg border bg-stone-50/60 p-4">
      {messages.length === 0 && (
        <p className="py-6 text-center text-sm text-stone-400">هنوز پیامی رد و بدل نشده است.</p>
      )}
      {messages.map((m) => {
        const mine = m.sender === "garage";
        return (
          <div key={m.id} className={`flex ${mine ? "justify-start" : "justify-end"}`}>
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-6 ${
                mine
                  ? "rounded-br-sm bg-red-600 text-white"
                  : "rounded-bl-sm border bg-white text-stone-800"
              }`}
            >
              <p className={`mb-1 text-[10px] ${mine ? "text-red-100" : "text-stone-400"}`}>
                {mine ? mineLabel : theirLabel} —{" "}
                {new Date(m.createdAt).toLocaleString("fa-IR", {
                  day: "numeric",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
              <p className="whitespace-pre-wrap">{m.body}</p>
            </div>
          </div>
        );
      })}
      <div ref={endRef} />
    </div>
  );
}

export function GarageSupportView({ data }: { data: GarageData }) {
  const router = useRouter();
  const { toast } = useToast();
  const [reply, setReply] = useState("");
  const [ticketBody, setTicketBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(data.supportThreads[0]?.id ?? null);

  // تازه‌سازی خودکار هر ۶ ثانیه — پیام‌های مشتری نزدیک به لحظه‌ای دیده می‌شوند
  useEffect(() => {
    const t = setInterval(() => router.refresh(), 6000);
    return () => clearInterval(t);
  }, [router]);

  const activeThread: SupportThreadDTO | null = useMemo(
    () => data.supportThreads.find((t) => t.id === activeThreadId) ?? data.supportThreads[0] ?? null,
    [data.supportThreads, activeThreadId]
  );

  // اگر آخرین پیام هر رشته از طرف طرف مقابل است یعنی پاسخ‌داده‌نشده/خوانده‌نشده
  const unreadThreads = data.supportThreads.filter(
    (t) => t.messages.length > 0 && t.messages[t.messages.length - 1].sender === "portal"
  ).length;
  const adminUnread =
    data.platformTickets.length > 0 &&
    data.platformTickets[data.platformTickets.length - 1].sender === "garage";

  async function sendReply() {
    if (!activeThread || !reply.trim()) return;
    setBusy(true);
    const result = await sendGarageThreadReply({ threadId: activeThread.id, body: reply });
    setBusy(false);
    if (result.ok) {
      setReply("");
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  async function sendTicket() {
    if (!ticketBody.trim()) return;
    setBusy(true);
    const result = await sendGarageSupportMessage({ body: ticketBody });
    setBusy(false);
    if (result.ok) {
      setTicketBody("");
      toast({ title: "انجام شد", description: result.message });
      router.refresh();
    } else {
      toast({ title: "خطا", description: result.message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-stone-800">پشتیبانی</h1>
        <p className="mt-1 text-sm text-stone-500">
          گفت‌وگو با مشتریانِ شما از پورتال + ارتباط مستقیم با مدیر سیستم
        </p>
      </div>

      {/* گفت‌وگو با مشتریان */}
      <div className="rounded-xl border bg-card shadow-sm">
        <div className="flex items-center gap-3 border-b px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-700">
            <MessagesSquare className="h-4 w-4" />
          </div>
          <div className="flex-1">
            <h2 className="font-bold text-stone-800">گفت‌وگو با مشتریان</h2>
            <p className="text-xs text-stone-500">مشتریان از بخش پشتیبانی پورتال اینجا پیام می‌دهند</p>
          </div>
          {unreadThreads > 0 && (
            <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-800">
              {unreadThreads.toLocaleString("fa-IR")} گفت‌وگوی بی‌پاسخ
            </span>
          )}
        </div>
        {data.supportThreads.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="هنوز گفت‌وگویی با مشتری ندارید"
              description="وقتی مشتری از پورتال پیام بدهد، اینجا نمایش داده می‌شود."
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-0 md:grid-cols-[260px_1fr]">
            {/* فهرست رشته‌ها */}
            <div className="border-b md:border-b-0 md:border-l">
              <div className="custom-scrollbar max-h-96 overflow-y-auto p-2">
                {data.supportThreads.map((t) => {
                  const last = t.messages[t.messages.length - 1];
                  const unread = last && last.sender === "portal";
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setActiveThreadId(t.id)}
                      className={`mb-1 w-full rounded-lg px-3 py-2.5 text-right transition ${
                        activeThread?.id === t.id
                          ? "bg-red-50 ring-1 ring-red-200"
                          : "hover:bg-stone-50"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-semibold text-stone-800">{t.portalName}</p>
                        {unread && <span className="h-2 w-2 shrink-0 rounded-full bg-red-600" />}
                      </div>
                      <p className="truncate text-xs text-stone-400">
                        {last ? last.body : "—"}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
            {/* گفت‌وگوی فعال */}
            <div className="space-y-3 p-4">
              {activeThread ? (
                <>
                  <div className="flex items-center justify-between text-xs text-stone-500">
                    <span>
                      گفت‌وگو با <span className="font-semibold text-stone-700">{activeThread.portalName}</span>
                    </span>
                    <span dir="ltr" className="tabular-nums">{activeThread.portalPhone}</span>
                  </div>
                  <ChatBubbles
                    messages={activeThread.messages}
                    mineLabel="تعمیرگاه شما"
                    theirLabel={activeThread.portalName}
                  />
                  <div className="space-y-2">
                    <Textarea
                      rows={2}
                      value={reply}
                      onChange={(e) => setReply(e.target.value)}
                      placeholder="پاسخ خود را بنویسید..."
                    />
                    <Button
                      size="sm"
                      className="bg-red-600 hover:bg-red-700"
                      onClick={sendReply}
                      disabled={busy || !reply.trim()}
                    >
                      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                      ارسال پاسخ
                    </Button>
                  </div>
                </>
              ) : (
                <EmptyState title="یک گفت‌وگو را انتخاب کنید" />
              )}
            </div>
          </div>
        )}
      </div>

      {/* پشتیبانی مدیر سیستم */}
      <div className="rounded-xl border bg-card shadow-sm">
        <div className="flex items-center gap-3 border-b px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-50 text-red-700">
            <Headset className="h-4 w-4" />
          </div>
          <div className="flex-1">
            <h2 className="font-bold text-stone-800">پشتیبانی سیستم (مدیر MyGarage)</h2>
            <p className="text-xs text-stone-500">مشکل یا پیشنهادی درباره خود سیستم دارید، اینجا بنویسید</p>
          </div>
          {adminUnread && (
            <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-800">
              پاسخ جدید مدیر سیستم
            </span>
          )}
        </div>
        <div className="space-y-4 p-5">
          {/* اطلاعات تماس و متن دلخواه مدیر سیستم */}
          {(data.platformSupport.phone || data.platformSupport.text) && (
            <div className="rounded-lg border border-red-100 bg-red-50/60 p-4">
              <div className="flex items-center gap-2 text-sm font-semibold text-red-900">
                <Info className="h-4 w-4" />
                اطلاعیه پشتیبانی سیستم
              </div>
              {data.platformSupport.phone && (
                <p className="mt-2 flex items-center gap-2 text-sm text-red-900">
                  <Phone className="h-3.5 w-3.5" />
                  شماره تماس: <span dir="ltr" className="font-bold tabular-nums">{data.platformSupport.phone}</span>
                </p>
              )}
              {data.platformSupport.text && (
                <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-red-900">
                  {data.platformSupport.text}
                </p>
              )}
            </div>
          )}
          <ChatBubbles
            messages={data.platformTickets.map((t) => ({
              id: t.id,
              sender: t.sender,
              body: t.body,
              createdAt: t.createdAt,
            }))}
            mineLabel="تعمیرگاه شما"
            theirLabel="مدیر سیستم"
          />
          <div className="space-y-2">
            <Textarea
              rows={2}
              value={ticketBody}
              onChange={(e) => setTicketBody(e.target.value)}
              placeholder="مشکل یا سؤال خود را برای مدیر سیستم بنویسید..."
            />
            <Button
              size="sm"
              className="bg-red-600 hover:bg-red-700"
              onClick={sendTicket}
              disabled={busy || !ticketBody.trim()}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              ارسال به مدیر سیستم
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
