import { createServer } from './app';

const port = Number(process.env.PORT ?? 2567);
const server = createServer();
await server.listen(port, '0.0.0.0');
console.log(`The World Between Tides is listening on http://localhost:${port}`);
