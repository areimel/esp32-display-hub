import { Editor } from "./editor/Editor";
import { Gallery } from "./Gallery";
import { useSession } from "./session";

export function ScreensPage() {
  const session = useSession();
  return session ? <Editor key={session.draft.id} session={session} /> : <Gallery />;
}
