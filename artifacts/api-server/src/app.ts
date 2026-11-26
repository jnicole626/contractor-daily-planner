import express, { type Express } from "express";
import cors from "cors";
import { clerkMiddleware } from "@clerk/express";
import { publishableKeyFromHost } from "@clerk/shared/keys";
import pinoHttp from "pino-http";
import router from "./routes";
import {
  CLERK_PROXY_PATH,
  clerkProxyMiddleware,
  getClerkProxyHost,
} from "./middlewares/clerkProxyMiddleware";
import { getPrivateSession, privateLogin, privateLogout, protectPrivateWrites, usePrivateAuth } from "./middlewares/privateAuth";
import { logger } from "./lib/logger";
import { initializeEstimateMailer } from "./lib/mailer-bootstrap";

const app: Express = express();
initializeEstimateMailer();

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);

const clerkProxy = clerkProxyMiddleware();
app.use(CLERK_PROXY_PATH, (req, res, next) => {
  if (usePrivateAuth()) { next(); return; }
  clerkProxy(req, res, next);
});

const clerkCors = cors({ credentials: true, origin: true });
app.use((req, res, next) => {
  if (usePrivateAuth()) { next(); return; }
  clerkCors(req, res, next);
});
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use(protectPrivateWrites);
app.get("/api/session", getPrivateSession);
app.post("/api/session/login", privateLogin);
app.post("/api/session/logout", privateLogout);

const authenticateWithClerk = clerkMiddleware((req) => ({
    publishableKey: publishableKeyFromHost(
      getClerkProxyHost(req) ?? "",
      process.env.CLERK_PUBLISHABLE_KEY,
    ),
  }));
app.use((req, res, next) => {
  if (usePrivateAuth()) { next(); return; }
  return authenticateWithClerk(req, res, next);
});

app.use("/api", router);

export default app;
