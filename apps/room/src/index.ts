import { createServer } from './app';

const port = Number(process.env.PORT ?? 2570);
await createServer().listen(port, '0.0.0.0');
console.log(`Echoes room server on http://localhost:${port}`);
