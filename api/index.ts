import Server from './server';

const server = new Server();
server.connect().then(() => {
  server.start().catch(error => {
    // eslint-disable-next-line no-console
    console.error('Failed to start server', error);
  });
}).catch(error => {
  // eslint-disable-next-line no-console
  console.error('Failed to connect to database', error);
});