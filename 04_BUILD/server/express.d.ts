declare module "express" {
  export interface Request {
    body: unknown;
    headers: Readonly<Record<string, string | string[] | undefined>>;
    method: string;
    path: string;
  }

  export interface Response {
    readonly headersSent: boolean;
    status(code: number): Response;
    json(body: unknown): Response;
    setHeader(name: string, value: string): Response;
  }

  export type NextFunction = () => void;
  export type RequestHandler = (req: Request, res: Response, next: NextFunction) => void;
  export type ErrorRequestHandler = (
    err: unknown,
    req: Request,
    res: Response,
    next: NextFunction
  ) => void;

  export interface ServerHandle {
    address(): { port: number } | null;
    close(callback?: () => void): void;
  }

  export interface Application {
    use(handler: RequestHandler): Application;
    use(handler: ErrorRequestHandler): Application;
    get(path: string, handler: RequestHandler): Application;
    post(path: string, handler: RequestHandler): Application;
    listen(port: number, callback?: () => void): ServerHandle;
  }

  export interface JsonOptions {
    readonly limit?: string;
  }

  export interface ExpressFactory {
    (): Application;
    json(options?: JsonOptions): RequestHandler;
  }

  const express: ExpressFactory;
  export default express;
}
