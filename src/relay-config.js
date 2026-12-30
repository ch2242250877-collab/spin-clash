// Use the local relay only during development. A public build pins its WSS endpoint.
const local=['127.0.0.1','localhost'].includes(globalThis.location?.hostname);
export const relayURL=local?'ws://127.0.0.1:8787/ws':'wss://spin-clash-relay.onrender.com/ws';
