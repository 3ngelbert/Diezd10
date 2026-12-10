import type { IncomingMessage, ServerResponse } from 'node:http';
import { createGatewayApp } from '../server/gatewayApp';

const app = createGatewayApp();

export default function handler(req: IncomingMessage, res: ServerResponse) {
  return app(req as any, res as any);
}
