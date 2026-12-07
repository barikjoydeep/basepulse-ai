
export type FetchedSource = {
  url: string;
  title: string;
  content: string;
  contentType: string;
  fetchedAt: string;
};

const MAX_RESPONSE_BYTES = 1_000_000;
const MAX_CONTENT_LENGTH = 20_000;
const REQUEST_TIMEOUT_MS = 15_000;

const ALLOWED_SOURCE_HOSTS = [
  "base.org",
  "www.base.org",
  "coinbase.com",
  "www.coinbase.com",
  "coindesk.com",
  "www.coindesk.com",
  "theblock.co",
  "www.theblock.co",
  "decrypt.co",
  "www.decrypt.co",
  "blockworks.co",
  "www.blockworks.co",
  "defillama.com",
  "www.defillama.com",
  "dune.com",
  "www.dune.com",
  "basescan.org",
  "www.basescan.org",
];

function isAllowedSourceUrl(value: string): boolean {
  try {
    const url = new URL(value);

    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      ALLOWED_SOURCE_HOSTS.includes(
        url.hostname.toLowerCase()
      ) &&
      !url.hostname.endsWith(".local") &&
      !url.hostname.endsWith(".localhost")
    );
  } catch {
    return false;
  }
}

function decodeHtmlEntities(value: string): string {
  const entities: Record<string, string> = {
    amp: "&",
    apos: "'",
    quot: '"',
    lt: "<",
    gt: ">",
    nbsp: " ",
    ndash: "–",
    mdash: "—",
    lsquo: "‘",
    rsquo: "’",
    ldquo: "“",
    rdquo: "”",
    copy: "©",
    reg: "®",
    trade: "™",
  };

  return value.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (match, entity: string) => {
      if (entity.startsWith("#x")) {
        const code = parseInt(entity.slice(2), 16);

        return Number.isFinite(code)
          ? String.fromCodePoint(code)
          : match;
      }

      if (entity.startsWith("#")) {
        const code = parseInt(entity.slice(1), 10);

        return Number.isFinite(code)
          ? String.fromCodePoint(code)
          : match;
      }

      return entities[entity.toLowerCase()] ?? match;
    }
  );
}

function extractHtmlContent(
  html: string
): { title: string; content: string } {
  const titleMatch = html.match(
    /<title[^>]*>([\s\S]*?)<\/title>/i
  );

  const title = titleMatch
    ? decodeHtmlEntities(
        titleMatch[1].replace(/<[^>]*>/g, " ")
      ).trim()
    : "Untitled source";

  const content = decodeHtmlEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(
        /<(script|style|noscript|svg|iframe|nav|footer|header)[^>]*>[\s\S]*?<\/\1>/gi,
        " "
      )
      .replace(/<(script|style|noscript)[^>]*\/>/gi, " ")
      .replace(/<[^>]*>/g, " ")
  )
    .replace(/\s+/g, " ")
    .trim();

  return {
    title: title || "Untitled source",
    content: content.slice(0, MAX_CONTENT_LENGTH),
  };
}

async function readLimitedResponse(
  response: Response
): Promise<string> {
  const contentLength = Number(
    response.headers.get("content-length") || 0
  );

  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_RESPONSE_BYTES
  ) {
    throw new Error("Source response is too large.");
  }

  if (!response.body) {
    throw new Error("Source response is empty.");
  }

  const contentType =
    response.headers.get("content-type") || "";

  const charsetMatch = contentType.match(
    /charset\s*=\s*["']?([^;"'\s]+)/i
  );

  const declaredCharset =
    charsetMatch?.[1]?.toLowerCase() || "utf-8";

  const supportedCharsets = [
    "utf-8",
    "utf8",
    "iso-8859-1",
    "windows-1252",
    "shift_jis",
    "gbk",
    "gb18030",
    "big5",
  ];

  const charset = supportedCharsets.includes(declaredCharset)
    ? declaredCharset
    : "utf-8";

  let decoder: TextDecoder;

  try {
    decoder = new TextDecoder(charset);
  } catch {
    decoder = new TextDecoder("utf-8");
  }

  const reader = response.body.getReader();

  let totalBytes = 0;
  const chunks: Uint8Array[] = [];

  try {
    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      totalBytes += value.byteLength;

      if (totalBytes > MAX_RESPONSE_BYTES) {
        await reader.cancel();
        throw new Error("Source response is too large.");
      }

      chunks.push(value);
    }

    const combined = new Uint8Array(totalBytes);
    let offset = 0;

    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }

    return decoder.decode(combined);
  } finally {
    reader.releaseLock();
  }
}

export async function fetchResearchSource(
  sourceUrl: string
): Promise<FetchedSource> {
  if (!isAllowedSourceUrl(sourceUrl)) {
    throw new Error(
      "This source domain is not currently allowed."
    );
  }

  const url = new URL(sourceUrl);
  url.hash = "";

  let response: Response;

  try {
    response = await fetch(url.toString(), {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      headers: {
        Accept: "text/html, text/plain",
        "User-Agent": "BasePulseAI/1.0",
      },
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  } catch (error) {
    if (
      error instanceof Error &&
      error.name === "TimeoutError"
    ) {
      throw new Error("Source request timed out.");
    }

    throw new Error("Unable to connect to the source.");
  }

  if (
    response.status >= 300 &&
    response.status < 400
  ) {
    throw new Error(
      "Source redirects are not supported."
    );
  }

  if (!response.ok) {
    throw new Error(
      `Source request failed with status ${response.status}.`
    );
  }

  const contentType =
    response.headers.get("content-type") || "";

  const normalizedContentType =
    contentType.toLowerCase();

  if (
    !normalizedContentType.includes("text/html") &&
    !normalizedContentType.includes("text/plain")
  ) {
    throw new Error(
      "Only HTML and plain text sources are supported."
    );
  }

  const rawContent = await readLimitedResponse(response);

  const extracted = normalizedContentType.includes(
    "text/html"
  )
    ? extractHtmlContent(rawContent)
    : {
        title: url.hostname,
        content: rawContent
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, MAX_CONTENT_LENGTH),
      };

  if (extracted.content.length < 100) {
    throw new Error(
      "The source does not contain enough readable text."
    );
  }

  return {
    url: url.toString(),
    title: extracted.title,
    content: extracted.content,
    contentType,
    fetchedAt: new Date().toISOString(),
  };
}
