/**
 * Extract the first human-readable validation or detail error message from an Axios/DRF error.
 */
export function extractApiError(err: unknown, fallback: string): string {
  const data = (
    err as {
      response?: {
        data?: unknown;
      };
    }
  )?.response?.data;

  const findMessage = (node: unknown): string | null => {
    if (typeof node === "string" && node.trim()) {
      return node;
    }
    if (Array.isArray(node)) {
      for (const item of node) {
        const msg = findMessage(item);
        if (msg) return msg;
      }
      return null;
    }
    if (node && typeof node === "object") {
      const record = node as Record<string, unknown>;
      if (typeof record.detail === "string" && record.detail.trim()) {
        return record.detail;
      }
      for (const val of Object.values(record)) {
        const msg = findMessage(val);
        if (msg) return msg;
      }
    }
    return null;
  };

  return findMessage(data) ?? fallback;
}
