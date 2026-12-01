import { Notice } from "@/components/marketplace/notice";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/workspace/ui";
import { listCustomerConversations, requireCustomer } from "@/server/customer/queries";
import { when } from "@/components/customer/booking-parts";

export const dynamic = "force-dynamic";
export const metadata = { title: "Messages" };
export default async function Page() {
  const user = await requireCustomer();
  const rows = await listCustomerConversations(user.id).catch(() => null);
  if (!rows) return <Notice title="We could not load messages">Please try again in a moment.</Notice>;
  return (
    <div className="space-y-6"><PageHeader title="Messages" sub="Conversations stay inside DECA, so your phone number is never shared. Reading and replying arrive in the next stage." />
      {rows.length === 0 ? <Notice title="No conversations yet">A conversation starts when you send a request to a professional.</Notice> : <ul className="divide-y divide-line rounded-card bg-surface px-5 shadow-soft">{rows.map((c) => <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0"><p className="font-extrabold">{c.professionalName}</p>{(c.preview ?? c.topic) && <p className="truncate text-sm text-ink-muted">{c.preview ?? c.topic}</p>}</div><div className="flex items-center gap-3 text-sm text-ink-muted">{c.unread > 0 && <Badge tone="warning">{c.unread} unread</Badge>}{when(c.last_message_at)}</div></li>)}</ul>}
    </div>
  );
}
