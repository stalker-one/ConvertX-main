export function isHtmlPageRequest(request: {
  method: string;
  headers: Record<string, string | string[] | undefined>;
}): boolean {
  const rawAccept = request.headers.accept;
  const accept = Array.isArray(rawAccept) ? rawAccept.join(",") : (rawAccept ?? "");
  const acceptsHtml = accept.toLowerCase().includes("text/html");
  return (request.method === "GET" || request.method === "HEAD") && acceptsHtml;
}
