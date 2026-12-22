import type { Instrumentation } from "next";

import { logger } from "@/lib/logger";

/** Logs errors that no route or page handled. */
export const onRequestError: Instrumentation.onRequestError = (error, request, context) => {
  // request.path is left out because invitation and password reset links carry their token in it.
  logger.error("request.unhandled_error", error, {
    method: request.method,
    route: context.routePath,
    routeType: context.routeType,
  });
};
