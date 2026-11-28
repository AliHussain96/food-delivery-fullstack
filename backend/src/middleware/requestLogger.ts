import pinoHttp from "pino-http";
import { randomUUID } from "node:crypto";

import logger from "../config/logger";

export const requestLogger = pinoHttp({
  logger,

  genReqId: (_req, res) => {
    const requestId = randomUUID();

    res.setHeader("X-Request-ID", requestId);

    return requestId;
  },

  customLogLevel: (_req, res, error) => {
    if (error || res.statusCode >= 500) {
      return "error";
    }

    if (res.statusCode >= 400) {
      return "warn";
    }

    return "info";
  },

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

    err(err) {
      return {
        type: err.type,
      };
    },
  },
});
