import type { GhostWhisper } from "@/game/haunted";
import { Suspense, useEffect, useRef, useState } from "react";
import { queryOptions, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { MessageSquare, Send, X, Bell, BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { CHAT_MAX_LENGTH, canSendChat, chatBodySchema, isUnreadMessage, readersOfMessage, activeTypers } from "@/game/chat";
import { playEvent, unlockAudio } from "./audio";

const messagesQuery = (worldId: string) => queryOptions({
  queryKey: ["world-chat", worldId],
  queryFn: async () => {
    const { data, error } = await supabase.from("world_messages").select("id,user_id,sender_name,body,created_at").eq("world_id", worldId).order("created_at", { ascending: false }).order("id", { ascending: false }).limit(50);
    if (error) throw new Error("Could not load chat.");
    return (data ?? []).reverse();
  },
});
const readsQuery = (worldId: string) => queryOptions({
  queryKey: ["world-chat-reads", worldId],
  queryFn: async () => {
    const { data, error } = await supabase.from("world_chat_reads").select("user_id,read_at").eq("world_id", worldId);
    if (error) throw new Error("Could not load read receipts.");
    return data ?? [];
  },
});
type Props = { worldId: string; playerId: string; name: string; active?: boolean; onTyping: (typing: boolean) => void; whispers?: GhostWhisper[] };
export function GameChat(props: Props) {
  return <Suspense fallback={<div className="hud-panel absolute bottom-32 left-4 z-40 text-xs" role="status">Connecting chat…</div>}><ChatPanel {...props} /></Suspense>;
}
function ChatPanel({ worldId, playerId, name, active = true, onTyping, whispers = [] }: Props) {
  const client = useQueryClient();
  const { data } = useSuspenseQuery(messagesQuery(worldId));
  const { data: receipts } = useSuspenseQuery(readsQuery(worldId));
  const readAt = receipts.find(r => r.user_id === playerId)?.read_at;
  const { data: unread = 0, isError: unreadError } = useQuery({
    queryKey: ["world-chat-unread", worldId, playerId, readAt ?? null],
    queryFn: async () => {
      let query = supabase.from("world_messages").select("id", { count: "exact", head: true }).eq("world_id", worldId).neq("user_id", playerId);
      if (readAt) query = query.gt("created_at", readAt);
      const { count, error } = await query;
      if (error) throw error;
      return count ?? 0;
    },
  });
  const [open, setOpen] = useState(false), [body, setBody] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [chimes, setChimes] = useState(true), [typers, setTypers] = useState<string[]>([]), [focused, setFocused] = useState(true), [connected, setConnected] = useState(false);
  const channel = useRef<RealtimeChannel | null>(null);
  const lastSent = useRef(-Infinity), lastTyping = useRef(-Infinity), typing = useRef(false);
  const chimesRef = useRef(chimes); chimesRef.current = chimes;
  const end = useRef<HTMLDivElement>(null), lastRead = useRef("");
  const viewing = open && active && focused;
  const sendTyping = (value: boolean) => {
    const now = Date.now();
    if (value === typing.current && (!value || now - lastTyping.current < 1000)) return;
    typing.current = value; lastTyping.current = now;
    void channel.current?.track({ name: name.slice(0, 40), typing: value, expiresAt: now + 5000 });
  };
  useEffect(() => {
    const focus = () => setFocused(!document.hidden && document.hasFocus());
    focus(); window.addEventListener("focus", focus); window.addEventListener("blur", focus); document.addEventListener("visibilitychange", focus);
    const key = (e: KeyboardEvent) => {
      if (!active || (e.target instanceof HTMLElement && e.target.closest("input,textarea,form"))) return;
      if (e.code === "KeyT" && !e.repeat) { e.preventDefault(); unlockAudio(); setOpen(true); }
    };
    window.addEventListener("keydown", key);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("focus", focus); window.removeEventListener("blur", focus); document.removeEventListener("visibilitychange", focus); };
  }, [active]);
  useEffect(() => {
    if (!viewing) { onTyping(false); sendTyping(false); }
    else end.current?.scrollIntoView({ block: "nearest" });
  }, [viewing, data, onTyping]);
  const newest = data[data.length - 1];
  useEffect(() => {
    if (!viewing || !newest || lastRead.current === newest.id || (readAt && Date.parse(readAt) >= Date.parse(newest.created_at))) return;
    let cancelled = false;
    lastRead.current = newest.id;
    void supabase.rpc("mark_world_chat_read", { p_world_id: worldId, p_message_id: newest.id }).then(({ error: failure }) => {
      if (failure) { lastRead.current = ""; if (!cancelled) setError("Could not update read status. Reopen chat to retry."); }
      else { void client.invalidateQueries({ queryKey: ["world-chat-reads", worldId] }); void client.invalidateQueries({ queryKey: ["world-chat-unread", worldId] }); }
    });
    return () => { cancelled = true; };
  }, [viewing, newest?.id, readAt, client, worldId]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const seen = new Set<string>();
    const refresh = () => { if (timer) return; timer = setTimeout(() => { timer = undefined; void client.invalidateQueries({ queryKey: ["world-chat", worldId] }); void client.invalidateQueries({ queryKey: ["world-chat-unread", worldId] }); }, 150); };
    const updates = supabase.channel(`chat-updates-${worldId}-${crypto.randomUUID()}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "world_messages", filter: `world_id=eq.${worldId}` }, payload => {
        const row = payload.new;
        if (typeof row["id"] === "string" && row["user_id"] !== playerId && !seen.has(row["id"])) {
          seen.add(row["id"]); if (seen.size > 200) seen.clear();
          if (chimesRef.current) playEvent("chat:message");
        }
        refresh();
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "world_chat_reads", filter: `world_id=eq.${worldId}` }, () => void client.invalidateQueries({ queryKey: ["world-chat-reads", worldId] }))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "world_chat_reads", filter: `world_id=eq.${worldId}` }, () => void client.invalidateQueries({ queryKey: ["world-chat-reads", worldId] }))
      .subscribe(status => { setConnected(status === "SUBSCRIBED"); if (status === "SUBSCRIBED") { refresh(); void client.invalidateQueries({ queryKey: ["world-chat-reads", worldId] }); } });
    const presence = supabase.channel(`chat:${worldId}`, { config: { private: true, presence: { key: playerId } } });
    const updateTypers = () => {
      const entries = Object.entries(presence.presenceState<{ name: string; typing: boolean; expiresAt: number }>()).flatMap(([id, values]) => values.filter(v => typeof v.name === "string" && typeof v.expiresAt === "number").map(v => ({ id, name: v.name, typing: v.typing === true, expiresAt: v.expiresAt })));
      const next = activeTypers(entries, playerId, Date.now());
      setTypers(previous => previous.length === next.length && previous.every((value, i) => value === next[i]) ? previous : next);
    };
    presence.on("presence", { event: "sync" }, updateTypers).subscribe(status => { if (status === "SUBSCRIBED") void presence.track({ name: name.slice(0, 40), typing: false, expiresAt: 0 }); });
    channel.current = presence;
    const expiry = setInterval(updateTypers, 1000);
    return () => { if (timer) clearTimeout(timer); clearInterval(expiry); channel.current = null; void supabase.removeChannel(updates); void supabase.removeChannel(presence); onTyping(false); };
  }, [worldId, playerId, name, client, onTyping]);
  const close = () => { sendTyping(false); onTyping(false); setOpen(false); };
  return <div className={`${active ? "" : "hidden"} absolute bottom-32 left-4 z-40 w-[min(340px,calc(100vw-32px))]`} onMouseDown={e => e.stopPropagation()} onPointerDown={e => e.stopPropagation()}>
    {!open ? <Button size="sm" aria-label={unread ? `Chat, ${unread} unread messages` : "Chat"} aria-keyshortcuts="T" title="Press T to open chat while playing" className="bg-hud text-hud-ink border border-hud-track" onClick={() => { unlockAudio(); setOpen(true); }}><MessageSquare size={16} />Chat (T) {unread > 0 && <span className="rounded-full bg-primary px-2 text-primary-foreground" aria-live="polite">{unread} new</span>}</Button> : <section className="hud-panel !p-3" aria-label="World chat">
      <header className="mb-2 flex items-center justify-between gap-2"><h2 className="font-display text-sm">World chat</h2><div className="flex"><Button size="icon" variant="ghost" aria-label={chimes ? "Mute chat chimes" : "Enable chat chimes"} onClick={() => { unlockAudio(); setChimes(!chimes); }}>{chimes ? <Bell size={15} /> : <BellOff size={15} />}</Button><Button size="icon" variant="ghost" aria-label="Close chat" onClick={close}><X size={16} /></Button></div></header>
      {!connected && <p role="status" className="mb-2 text-xs">Reconnecting chat…</p>}
      {unreadError && <p role="status" className="mb-2 text-xs">Unread count unavailable. Your messages are still shown below.</p>}
      <div role="log" aria-label="Chat messages" aria-live="polite" className="max-h-[min(220px,30dvh)] space-y-2 overflow-y-auto text-sm select-text">
        {data.length === 0 && <p className="text-hud-ink/60">No messages yet.</p>}
        {data.map(m => <p key={m.id} className="break-words"><span className={m.user_id === playerId ? "text-primary font-semibold" : "text-hud-ink font-semibold"}>{m.sender_name}</span><span className="text-hud-ink/50"> · {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span><br />{m.body}<span className="mt-0.5 block text-[10px] text-hud-ink/60">{m.user_id === playerId ? (readersOfMessage(m, receipts) > 0 ? `Read by ${readersOfMessage(m, receipts)}` : "Unread") : isUnreadMessage(m, playerId, readAt) ? "New · unread" : "Read"}</span></p>)}
        {whispers.map(w => <p key={`ghost-${w.id}`} className="italic text-primary"><b>Ghost (Haunted Mode)</b><br />{w.text}</p>)}<div ref={end} />
      </div>
      <p role="status" aria-label="Typing indicator" className="mt-2 min-h-4 text-xs text-hud-ink/60">{typers.length > 0 ? `${typers.join(", ")} ${typers.length === 1 ? "is" : "are"} typing…` : ""}</p>
      <form className="mt-2 flex gap-2" onSubmit={async event => {
        event.preventDefault();
        if (busy || !canSendChat(body, lastSent.current, Date.now())) { setError("Wait a second, or write a message first."); return; }
        setBusy(true); setError(""); sendTyping(false);
        try {
          const { error: failure } = await supabase.from("world_messages").insert({ world_id: worldId, user_id: playerId, body: chatBodySchema.parse(body) });
          if (failure) throw new Error("Message not sent. Check your connection and world membership.");
          lastSent.current = Date.now(); setBody(""); await client.invalidateQueries({ queryKey: ["world-chat", worldId] });
        } catch (failure) { setError(failure instanceof Error ? failure.message : "Message not sent."); } finally { setBusy(false); }
      }}>
        <input autoFocus aria-label="Chat message" placeholder="Message your team…" maxLength={CHAT_MAX_LENGTH} value={body} className="h-10 w-full min-w-0 rounded border border-hud-track bg-hud text-hud-ink px-2 text-sm select-text" onFocus={() => onTyping(true)} onBlur={() => { onTyping(false); sendTyping(false); }} onChange={e => { setBody(e.target.value); sendTyping(!!e.target.value.trim()); }} onKeyDown={e => { e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); close(); } }} />
        <Button size="icon" type="submit" aria-label="Send message" disabled={busy || !body.trim()}><Send size={16} /></Button>
      </form>
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
    </section>}
  </div>;
}
