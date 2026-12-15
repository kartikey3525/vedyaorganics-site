// Hostinger's Node.js launcher loads its configured entry file with CommonJS.
// Import the app's TypeScript bootstrap through Node's ESM loader instead.
import('./apps/web/server.ts').catch((error) => {
	console.error('[hostinger-entry] failed to start the application', error);
	process.exitCode = 1;
});
