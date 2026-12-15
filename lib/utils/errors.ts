export function getApiErrorMessage(error: unknown, fallback: string): string {
  const data = (error as { response?: { data?: { message?: string; errors?: Record<string, string[]> } } })
    ?.response?.data;

  if (!data) return fallback;

  // Collect all field-level validation messages and join them
  if (data.errors && typeof data.errors === "object") {
    const allMessages = Object.entries(data.errors)
      .flatMap(([, msgs]) => msgs)
      .filter(Boolean);

    if (allMessages.length > 0) {
      return allMessages.join(' · ');
    }
  }

  return data.message ?? fallback;
}
