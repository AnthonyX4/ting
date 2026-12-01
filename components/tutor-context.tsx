"use client";

import { createContext, useContext, useState, type ReactNode } from "react";

/**
 * Which word the tutor is about. The review card sets it when you reveal an
 * answer; the tutor panel (in the layout, outside the page) reads it.
 * React context is the standard way to share state between components that
 * aren't parent and child.
 */

export type TutorTarget = { wordId: number; hanzi: string; pinyin: string; english: string } | null;

const TutorContext = createContext<{ target: TutorTarget; setTarget: (target: TutorTarget) => void }>({
  target: null,
  setTarget: () => {},
});

export function TutorProvider({ children }: { children: ReactNode }) {
  const [target, setTarget] = useState<TutorTarget>(null);
  return <TutorContext.Provider value={{ target, setTarget }}>{children}</TutorContext.Provider>;
}

export function useTutor() {
  return useContext(TutorContext);
}
