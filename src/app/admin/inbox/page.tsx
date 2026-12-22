import { CircleX, Mail, MessageCircle, RotateCw, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { StaffPage } from "@/components/admin/StaffPage";
import { templateLabel } from "@/domain/admin";
import { formatThaiDate, formatThaiTime } from "@/domain/time";
import { getFailedJobs, getInbox, type FailedJob, type InboxMessage } from "@/server/admin";

export const metadata: Metadata = { title: "กล่องข้อความจำลอง" };

const CHANNEL = {
  EMAIL: { label: "อีเมล", icon: Mail },
  LINE: { label: "LINE", icon: MessageCircle },
} as const;

function ChannelTag({ channel }: { channel: "EMAIL" | "LINE" }) {
  const { label, icon: Icon } = CHANNEL[channel];
  return (
    <span className="bg-brand-tint text-brand rounded-pill inline-flex items-center gap-1 px-3 py-1 text-xs leading-5 font-medium">
      <Icon aria-hidden="true" size={16} />
      {label}
    </span>
  );
}

function FailedList({ jobs, count }: { jobs: FailedJob[]; count: number }) {
  return (
    <section id="failed" aria-labelledby="failed-heading" className="scroll-mt-4 space-y-3">
      <h2 id="failed-heading" className="flex items-center gap-2 text-lg font-semibold">
        <TriangleAlert aria-hidden="true" size={20} className="text-danger shrink-0" />
        งานแจ้งเตือนที่ล้มเหลว
        <span data-testid="failed-count" className="text-ink-muted text-base font-normal">
          ({count})
        </span>
      </h2>
      {jobs.length === 0 ? (
        <p
          data-testid="failed-empty"
          className="bg-surface border-hairline rounded-card border p-4"
        >
          ไม่มีงานแจ้งเตือนที่ล้มเหลว
        </p>
      ) : (
        <ul className="space-y-2">
          {jobs.map((j) => (
            <li
              key={j.id}
              data-testid="failed-job"
              className="bg-surface border-hairline rounded-card space-y-1 border p-3"
            >
              <p className="flex flex-wrap items-center gap-2">
                <span className="bg-danger-tint text-danger rounded-pill inline-flex items-center gap-1 px-3 py-1 text-xs leading-5 font-medium">
                  <CircleX aria-hidden="true" size={16} />
                  ล้มเหลว
                </span>
                <ChannelTag channel={j.channel} />
                <span className="font-semibold">{templateLabel(j.template)}</span>
              </p>
              <p>
                <Link href={`/admin/bookings/${j.bookingId}`} className="underline">
                  {j.contactName} · {j.serviceName}
                </Link>
              </p>
              <p className="text-ink-muted text-sm">
                ผู้รับ {j.recipient} · <RotateCw aria-hidden="true" size={14} className="inline" />{" "}
                ลองแล้ว {j.attempts} ครั้ง · {formatThaiDate(j.sendAt)} {formatThaiTime(j.sendAt)}
              </p>
              <p className="text-danger text-sm break-words">สาเหตุ: {j.lastError ?? "ไม่ระบุ"}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function MessageList({ messages }: { messages: InboxMessage[] }) {
  if (messages.length === 0) {
    return (
      <p data-testid="inbox-empty" className="bg-surface border-hairline rounded-card border p-4">
        ยังไม่มีข้อความ ข้อความจะขึ้นที่นี่เมื่อมีการจองหรือเปลี่ยนนัด
      </p>
    );
  }
  return (
    <ul className="space-y-3">
      {messages.map((m) => (
        <li
          key={m.id}
          data-testid="inbox-message"
          className="bg-surface border-hairline rounded-card space-y-2 border p-4"
        >
          <p className="flex flex-wrap items-center gap-2">
            <ChannelTag channel={m.channel} />
            <span className="font-semibold">{templateLabel(m.template)}</span>
            <span className="text-ink-muted ml-auto text-sm">
              {formatThaiDate(m.createdAt)} {formatThaiTime(m.createdAt)}
            </span>
          </p>
          <p className="text-ink-muted text-sm">ถึง {m.to}</p>
          {m.subject ? <p className="font-medium">{m.subject}</p> : null}
          <p className="break-words whitespace-pre-wrap">{m.text}</p>
          <p>
            <Link href={`/admin/bookings/${m.bookingId}`} className="text-sm underline">
              นัดของ {m.contactName} · {m.serviceName}
            </Link>
          </p>
        </li>
      ))}
    </ul>
  );
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

export default async function InboxPage({ searchParams }: PageProps<"/admin/inbox">) {
  const q = await searchParams;
  const raw = first(q["channel"]);
  const channel = raw === "EMAIL" || raw === "LINE" ? raw : undefined;
  return (
    <StaffPage active="inbox">
      {async ({ deps, ctx }) => {
        const [inbox, failed] = await Promise.all([
          getInbox(deps, ctx, channel ? { channel } : {}),
          getFailedJobs(deps, ctx),
        ]);
        return (
          <main className="mx-auto w-full max-w-3xl space-y-6 px-5 py-6">
            <div className="space-y-1">
              <h1 className="font-display text-2xl font-semibold">กล่องข้อความจำลอง</h1>
              <p className="text-ink-muted">
                ข้อความที่ระบบ “ส่ง” ในโหมดจำลอง ไม่ได้ส่งออกไปจริง ผู้รับถูกซ่อนบางส่วน
              </p>
            </div>
            {failed.ok ? <FailedList jobs={failed.jobs} count={failed.count} /> : null}
            <section aria-labelledby="messages-heading" className="space-y-3">
              <h2 id="messages-heading" className="text-lg font-semibold">
                ข้อความที่ส่งแล้ว
              </h2>
              <div role="group" aria-label="กรองตามช่องทาง" className="flex flex-wrap gap-2">
                {[
                  { key: undefined, label: "ทั้งหมด", href: "/admin/inbox" },
                  { key: "EMAIL", label: "อีเมล", href: "/admin/inbox?channel=EMAIL" },
                  { key: "LINE", label: "LINE", href: "/admin/inbox?channel=LINE" },
                ].map((f) => (
                  <Link
                    key={f.label}
                    href={f.href}
                    aria-current={channel === f.key ? "page" : undefined}
                    className={`min-h-hit-min rounded-button inline-flex items-center border px-4 font-medium ${
                      channel === f.key
                        ? "bg-brand text-on-brand border-brand"
                        : "bg-surface border-hairline text-ink"
                    }`}
                  >
                    {f.label}
                  </Link>
                ))}
              </div>
              {inbox.ok ? <MessageList messages={inbox.messages} /> : null}
            </section>
          </main>
        );
      }}
    </StaffPage>
  );
}
