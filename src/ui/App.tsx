import { useState } from "react";
import { newDoc } from "../core/arrange";
import type { Doc, Song } from "../core/types";
import { loadProfile, loadWork, saveProfile, saveWork } from "../storage";
import { Start } from "./Start";
import { Workspace } from "./Workspace";

export function App() {
  const [profile, setProfile] = useState(loadProfile);
  const [saved, setSaved] = useState(loadWork);
  const [open, setOpen] = useState<{ song: Song; doc: Doc; key: number } | null>(null);

  const start = (song: Song, doc = newDoc(song)) => setOpen({ song, doc, key: Date.now() });

  if (!open)
    return <Start onOpen={start} saved={saved && { title: saved.song.title, resume: () => start(saved.song, saved.doc) }} />;
  return (
    <Workspace
      key={open.key}
      song={open.song}
      initial={open.doc}
      profile={profile}
      onProfile={(p) => {
        setProfile(p);
        saveProfile(p);
      }}
      onSave={(doc) => saveWork({ song: open.song, doc })}
      onLeave={() => {
        setSaved(loadWork());
        setOpen(null);
      }}
    />
  );
}
