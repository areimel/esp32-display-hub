import type { Reply } from "../electron/ipc/channels.ts";

/** A bridge call's value; a failure arrives as a readable message and is thrown. */
export async function unwrap<T>(reply: Promise<Reply>): Promise<T> {
  const answer = await reply;
  if (!answer.ok) throw new Error(answer.message);
  return answer.value as T;
}
