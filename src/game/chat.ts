import { z } from "zod";

export const CHAT_MAX_LENGTH = 240;
export const CHAT_COOLDOWN_MS = 1000;
export const chatBodySchema = z.string().trim().min(1).max(CHAT_MAX_LENGTH);
export function canSendChat(body: string, lastSent: number, now: number) {
  return chatBodySchema.safeParse(body).success && now - lastSent >= CHAT_COOLDOWN_MS;
}
export type ChatMessage = { id: string; user_id: string; sender_name: string; body: string; created_at: string };
export type ChatRead = { user_id: string; read_at: string };
export function isUnreadMessage(message: ChatMessage, playerId: string, readAt?: string) {
  return message.user_id !== playerId && (!readAt || Date.parse(message.created_at) > Date.parse(readAt));
}
export function readersOfMessage(message: ChatMessage, receipts: ChatRead[]) {
  return receipts.filter(r => r.user_id !== message.user_id && Date.parse(r.read_at) >= Date.parse(message.created_at)).length;
}
export function activeTypers(entries: { id: string; name: string; typing: boolean; expiresAt: number }[], playerId: string, now: number) {
  const players = new Map<string, string>();
  for (const p of entries) {
    if (p.id !== playerId && p.typing && p.expiresAt > now) players.set(p.id, p.name.slice(0, 40));
  }
  return [...players.values()];
}
