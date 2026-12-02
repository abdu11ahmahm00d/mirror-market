import express, {
  type ErrorRequestHandler,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
  type ServerHandle,
} from "express";
import { PORT } from "./config";
import { analyze } from "./pipeline";
import { AnalyzeRequestSchema, AnalyzeResponseSchema, type ErrorCode } from "./schemas";

function securityHeaders(_req: Request, res: Response, next: NextFunction): void {
  res.setHeader("Content-Security-Policy", "default-src 'self'");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
  res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  next();
}

function isDeployedOrigin(origin: string): boolean {
  let url: URL;
  try {
    url = new URL(origin);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.origin !== origin) return false;
  if (url.port !== "" || url.username !== "" || url.password !== "") return false;
  const host = url.hostname;
  if (!/^[a-z0-9-]+\.vercel\.app$/.test(host)) return false;
  return !host.startsWith("-") && !host.endsWith("-");
}

function createSameOriginGuard(port: number): RequestHandler {
  const origins: ReadonlySet<string> = new Set([
    `http://localhost:${port}`,
    `http://127.0.0.1:${port}`,
  ]);
  return (req, res, next) => {
    const header = req.headers.origin;
    if (header === undefined) {
      next();
      return;
    }
    const origin = Array.isArray(header) ? header[0] : header;
    if (origin !== undefined && (origins.has(origin) || isDeployedOrigin(origin))) {
      next();
      return;
    }
    res.status(403).json({
      error: { code: "UNSUPPORTED_ORIGIN", message: "Cross-origin requests are not allowed" },
    });
  };
}

function errorResponse(res: Response, status: number, code: ErrorCode, message: string): void {
  res.status(status).json({ error: { code, message } });
}

async function handleAnalyze(req: Request, res: Response): Promise<void> {
  const parsed = AnalyzeRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid request",
        details: parsed.error.issues.map((issue) => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      },
    });
    return;
  }
  try {
    const result = await analyze(parsed.data);
    AnalyzeResponseSchema.parse(result);
    res.status(200).json(result);
  } catch {
    errorResponse(res, 500, "INTERNAL_ERROR", "Analysis failed");
  }
}

function notFound(_req: Request, res: Response): void {
  errorResponse(res, 404, "NOT_FOUND", "Endpoint not found");
}

function errorStatus(err: unknown): number {
  if (typeof err !== "object" || err === null || !("status" in err)) return 500;
  const status = (err as { status?: unknown }).status;
  return typeof status === "number" && status >= 400 && status < 600 ? status : 500;
}

function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (res.headersSent) return;
  const status: number = errorStatus(err);
  if (status === 413) errorResponse(res, 413, "PAYLOAD_TOO_LARGE", "Request body too large");
  else if (status === 400) errorResponse(res, 400, "VALIDATION_ERROR", "Malformed JSON body");
  else errorResponse(res, 500, "INTERNAL_ERROR", "Internal server error");
}

export function createApp(port: number): ReturnType<typeof express> {
  const app = express();
  app.use(securityHeaders);
  app.use(createSameOriginGuard(port));
  app.use(express.json({ limit: "256kb" }));
  app.post("/api/analyze", (req, res) => {
    void handleAnalyze(req, res);
  });
  app.use(notFound);
  app.use(errorHandler as ErrorRequestHandler);
  return app;
}

export function startServer(port: number = PORT): ServerHandle {
  return createApp(port).listen(port);
}
