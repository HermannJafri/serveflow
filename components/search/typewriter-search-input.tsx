"use client";

import { useEffect, useMemo, useState } from "react";
import { Input } from "antd";
import type { InputProps } from "antd";

const DEFAULT_PHRASES = [
  "Search bookings...",
  "Search customers...",
  "Search heroes...",
  "Search services...",
];

interface TypewriterSearchInputProps extends Omit<InputProps, "placeholder"> {
  phrases?: string[];
}

export function TypewriterSearchInput({
  phrases = DEFAULT_PHRASES,
  className,
  value,
  ...props
}: TypewriterSearchInputProps) {
  const normalizedPhrases = useMemo(
    () => phrases.filter((phrase) => phrase.trim().length > 0),
    [phrases],
  );
  const activePhrases =
    normalizedPhrases.length > 0 ? normalizedPhrases : DEFAULT_PHRASES;

  const [phraseIndex, setPhraseIndex] = useState(0);
  const [charIndex, setCharIndex] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);

  const currentValue =
    typeof value === "string" || typeof value === "number"
      ? String(value)
      : "";
  const isUserTyping = currentValue.length > 0;

  useEffect(() => {
    if (isUserTyping) return;

    const phrase = activePhrases[phraseIndex] ?? "";
    const finishedTyping = charIndex === phrase.length;
    const finishedDeleting = charIndex === 0;

    const timeout = window.setTimeout(() => {
      if (!isDeleting && !finishedTyping) {
        setCharIndex((current) => current + 1);
        return;
      }

      if (!isDeleting && finishedTyping) {
        setIsDeleting(true);
        return;
      }

      if (isDeleting && !finishedDeleting) {
        setCharIndex((current) => current - 1);
        return;
      }

      setIsDeleting(false);
      setPhraseIndex((current) => (current + 1) % activePhrases.length);
    }, !isDeleting && finishedTyping ? 1200 : isDeleting ? 55 : 85);

    return () => window.clearTimeout(timeout);
  }, [activePhrases, charIndex, isDeleting, isUserTyping, phraseIndex]);

  const animatedPlaceholder = isUserTyping
    ? ""
    : (activePhrases[phraseIndex] ?? "").slice(0, charIndex);

  return (
    <Input
      {...props}
      value={value}
      placeholder={animatedPlaceholder}
      className={["typewriter-search-input", className]
        .filter(Boolean)
        .join(" ")}
    />
  );
}
