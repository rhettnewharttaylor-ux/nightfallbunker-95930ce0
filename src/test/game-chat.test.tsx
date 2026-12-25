import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GameChat } from "@/components/game/GameChat";

const fake = vi.hoisted(() => ({ channels: [] as any[], messages: [] as any[], reads: [] as any[], rpc: vi.fn(), play: vi.fn(), track: vi.fn(), insert: vi.fn() }));
vi.mock("@/components/game/audio", () => ({ playEvent: fake.play, unlockAudio: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {
  from: (table: string) => {
    let countOnly = false;
    const query: any = { select: (_: string, options?: { head: boolean }) => { countOnly = !!options?.head; return query; }, eq: () => query, neq: () => query, gt: () => query, order: () => query, limit: () => query,
      insert: fake.insert,
      then: (resolve: any) => Promise.resolve(table === "world_chat_reads" ? { data: fake.reads } : countOnly ? { count: fake.messages.filter(m => m.user_id !== "self" && !fake.reads.length).length } : { data: [...fake.messages].reverse() }).then(resolve) };
    return query;
  },
  rpc: fake.rpc,
  channel: (name: string) => {
    const channel: any = { name, handlers: [] as any[], state: {}, on: (_: string, filter: any, callback: any) => { channel.handlers.push({ filter, callback }); return channel; }, subscribe: (callback: any) => { callback("SUBSCRIBED"); return channel; }, track: fake.track, presenceState: () => channel.state };
    fake.channels.push(channel); return channel;
  }, removeChannel: vi.fn(),
} }));

beforeEach(() => {
  fake.channels = []; fake.messages = []; fake.reads = []; vi.clearAllMocks();
  fake.rpc.mockImplementation(() => { fake.reads = [{ user_id: "self", read_at: "2026-12-25T22:00:00Z" }]; return Promise.resolve({ error: null }); });
  fake.insert.mockResolvedValue({ error: null });
  vi.spyOn(document, "hasFocus").mockReturnValue(true);
  Element.prototype.scrollIntoView = vi.fn();
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });
function mount() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  render(<QueryClientProvider client={client}><GameChat worldId="world" playerId="self" name="Alex" onTyping={vi.fn()} /></QueryClientProvider>);
  return client;
}
describe("chat notifications", () => {
  it("listens while closed, chimes for incoming messages, and marks them read only when opened", async () => {
    mount();
    await screen.findByRole("button", { name: /^Chat$/ });
    const updates = fake.channels.find(c => c.name.startsWith("chat-updates"));
    const message = { id: "message", user_id: "other", sender_name: "Riley", body: "Meet at the bunker", created_at: "2026-12-25T22:00:00Z" };
    fake.messages = [message];
    act(() => updates.handlers.find((h: any) => h.filter.table === "world_messages").callback({ new: message }));
    await screen.findByRole("button", { name: /^Chat, 1 unread messages$/ });
    expect(fake.play).toHaveBeenCalledWith("chat:message");
    expect(fake.rpc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /^Chat, 1 unread messages$/ }));
    await screen.findByText("Meet at the bunker", { exact: false });
    await waitFor(() => expect(fake.rpc).toHaveBeenCalledWith("mark_world_chat_read", { p_world_id: "world", p_message_id: "message" }));
    await screen.findByText("Read", { exact: true });
    fireEvent.click(screen.getByRole("button", { name: "Close chat" }));
    await screen.findByRole("button", { name: /^Chat$/ });
  });
  it("shows teammate typing and allows sending and muting chimes", async () => {
    mount(); fireEvent.click(await screen.findByRole("button", { name: /^Chat$/ }));
    const presence = fake.channels.find(c => c.name === "chat:world");
    presence.state = { other: [{ name: "Riley", typing: true, expiresAt: Date.now() + 5000 }] };
    act(() => presence.handlers[0].callback());
    await screen.findByText("Riley is typing…");
    fireEvent.change(screen.getByRole("textbox", { name: "Chat message" }), { target: { value: "Hello team" } });
    expect(fake.track).toHaveBeenCalledWith(expect.objectContaining({ typing: true }));
    fireEvent.click(screen.getByRole("button", { name: "Send message" }));
    await waitFor(() => expect(fake.insert).toHaveBeenCalledWith({ world_id: "world", user_id: "self", body: "Hello team" }));
    await waitFor(() => expect(screen.getByRole("textbox", { name: "Chat message" })).toHaveValue(""));
    fireEvent.click(screen.getByRole("button", { name: "Mute chat chimes" }));
    expect(screen.getByRole("button", { name: "Enable chat chimes" })).toBeVisible();
    const updates = fake.channels.find(c => c.name.startsWith("chat-updates"));
    act(() => updates.handlers.find((h: any) => h.filter.table === "world_messages").callback({ new: { id: "muted", user_id: "other" } }));
    expect(fake.play).not.toHaveBeenCalled();
  });
});